import "server-only";
import { monday } from "@/config/monday";
import { fitsInComment, isSameClient, leadRowToComment, MAX_ROW_UPDATES, type Contact, type LeadRow } from "@/lib/lead-match";
import { getEnv, type ServerEnv } from "./env";
import type { BookingWebhookPayload } from "./webhook";

/**
 * Creates one item per booking on the monday.com board (MONDAY_API_TOKEN + MONDAY_BOARD_ID),
 * then moves the client's earlier rows in the "new leads" group into comments on that item.
 * Runs after the response is sent; never throws — a monday outage must not fail a booking
 * that is already on the calendar. Errors are logged without personal data.
 */
export async function syncLeadToMonday(b: BookingWebhookPayload): Promise<void> {
  const env = getEnv();
  if (!env.mondayToken || !env.mondayBoardId) return;

  const c = b.client;
  const cols = monday.columns;
  const start = new Date(b.start);
  const iso = start.toISOString(); // monday date columns store UTC
  const values: Record<string, unknown> = {};

  if (cols.person) values[cols.person] = [c.fullName, c.jobTitle].filter(Boolean).join(" — ");
  if (cols.email && c.email) values[cols.email] = { email: c.email, text: c.email };
  if (cols.phone && c.phone) values[cols.phone] = c.phone;
  if (cols.sector && c.sector) values[cols.sector] = { label: c.sector };
  if (cols.source) values[cols.source] = { label: monday.sourceLabel };
  if (cols.language) values[cols.language] = { label: monday.languageLabel };
  if (cols.meetingAt) values[cols.meetingAt] = { date: iso.slice(0, 10), time: iso.slice(11, 19) };
  if (cols.status) values[cols.status] = { label: monday.statusLabel };
  if (cols.notes) {
    const riyadh = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", {
      timeZone: b.timeZone,
      dateStyle: "full",
      timeStyle: "short",
    }).format(start);
    const lines = [
      `${b.sessionTitle} — ${riyadh} (توقيت الرياض)`,
      c.employees && `عدد الموظفين ضمن النطاق: ${c.employees}`,
      c.solution && `الحل المهتم به: ${c.solution}`,
      c.path && `المسار المهتم به: ${c.path}`,
      c.notes && `ملاحظات العميل: ${c.notes}`,
      b.meetLink && `رابط Google Meet: ${b.meetLink}`,
      c.timeZone && `المنطقة الزمنية للعميل: ${c.timeZone}`,
      `معرّف الحجز: ${b.bookingId}`,
    ].filter(Boolean);
    values[cols.notes] = { text: lines.join("\n") };
  }

  const itemName = c.organization || c.fullName;
  const query = `mutation ($board: ID!, $group: String, $name: String!, $values: JSON!) {
    create_item(board_id: $board, group_id: $group, item_name: $name, column_values: $values, create_labels_if_missing: true) { id }
  }`;

  let bookingItemId: string;
  try {
    const data = await mondayApi<{ create_item: { id: string } | null }>(env, query, {
      board: env.mondayBoardId,
      group: env.mondayGroupId ?? monday.groupId,
      name: itemName,
      values: JSON.stringify(values),
    });
    if (!data.create_item?.id) throw new Error("no item id returned");
    bookingItemId = data.create_item.id;
  } catch (err) {
    console.error("[monday] create_item failed:", (err as Error).message);
    return;
  }

  try {
    await mergeNewLeads(env, bookingItemId, { email: c.email, phone: c.phone });
  } catch (err) {
    console.error("[monday] merging earlier leads failed:", (err as Error).message);
  }
}

/** One GraphQL call. Throws on HTTP, GraphQL and monday errors. */
async function mondayApi<T>(env: ServerEnv, query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(env.mondayApiUrl, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: env.mondayToken! },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as {
    data?: T;
    errors?: { message: string }[];
    error_message?: string;
  };
  if (!res.ok || json.errors?.length || json.error_message || !json.data) {
    const msg = json.errors?.map((e) => e.message).join("; ") ?? json.error_message ?? res.statusText;
    throw new Error(`(${res.status}) ${msg}`);
  }
  return json.data;
}

/**
 * The client may already have rows in the "new leads" group (contact form, or added by hand).
 * Copies each one into a comment on the booking item, then deletes it. A row is deleted only
 * after its comment is saved, and never if it has files or subitems a comment can't hold.
 * monday keeps deleted items in its recycle bin for 30 days.
 */
async function mergeNewLeads(env: ServerEnv, bookingItemId: string, client: Contact): Promise<void> {
  const group = monday.newLeadsGroupId;
  const { email, phone, notes } = monday.columns;
  if (!group || group === (env.mondayGroupId ?? monday.groupId)) return;

  type Page = { cursor: string | null; items: { id: string; column_values: { id: string; text: string | null }[] }[] };
  const fields = `cursor items { id column_values(ids: $cols) { id text } }`;
  const cols = [email, phone].filter((id) => id !== null);
  const matches: string[] = [];
  const first = await mondayApi<{ boards: { groups: { items_page: Page }[] }[] }>(
    env,
    `query ($board: [ID!], $group: [String], $cols: [String!]) {
      boards(ids: $board) { groups(ids: $group) { items_page(limit: 500) { ${fields} } } }
    }`,
    { board: [env.mondayBoardId], group: [group], cols },
  );
  let page: Page | undefined = first.boards[0]?.groups[0]?.items_page;
  while (page) {
    for (const item of page.items) {
      const text = (id: string | null) => item.column_values.find((v) => v.id === id)?.text;
      if (item.id !== bookingItemId && isSameClient(client, { email: text(email), phone: text(phone) })) matches.push(item.id);
    }
    if (!page.cursor) break;
    const next: { next_items_page: Page } = await mondayApi(
      env,
      `query ($cursor: String!, $cols: [String!]) { next_items_page(cursor: $cursor, limit: 500) { ${fields} } }`,
      { cursor: page.cursor, cols },
    );
    page = next.next_items_page;
  }
  if (!matches.length) return;

  const { items } = await mondayApi<{ items: LeadRow[] }>(
    env,
    `query ($ids: [ID!]) {
      items(ids: $ids, limit: 100) {
        id name created_at assets { id } subitems { id }
        updates(limit: ${MAX_ROW_UPDATES}) {
          text_body created_at creator { name } assets { id }
          replies { text_body created_at creator { name } }
        }
        column_values { id text column { title } }
      }
    }`,
    { ids: matches },
  );
  for (const row of items) {
    try {
      const saved = await mondayApi<{ create_update: { id: string } | null }>(
        env,
        `mutation ($item: ID!, $body: String!) { create_update(item_id: $item, body: $body) { id } }`,
        { item: bookingItemId, body: leadRowToComment(row, notes) },
      );
      if (!saved.create_update?.id) throw new Error("comment was not saved");
      if (!fitsInComment(row)) {
        console.warn(`[monday] lead ${row.id} copied but kept: it has files, subitems or too many comments`);
        continue;
      }
      await mondayApi(env, `mutation ($item: ID!) { delete_item(item_id: $item) { id } }`, { item: row.id });
    } catch (err) {
      console.error(`[monday] lead ${row.id} not merged:`, (err as Error).message);
    }
  }
}
