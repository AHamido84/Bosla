/**
 * Matching a booking to earlier rows of the same person on the monday.com board, and turning
 * such a row into a comment. Pure functions, no I/O (the API calls are in lib/server/monday.ts).
 */

/**
 * Full international digits of a phone number, or null when it is not clearly one number.
 * Board rows are typed by hand: "0545471551", "+966 55 601 1700", "96653 263 7709".
 */
export function phoneKey(raw: string | null | undefined): string | null {
  let digits = (raw ?? "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "")
    .replace(/^00/, "");
  if (digits.startsWith("9660")) digits = `966${digits.slice(4)}`;
  else if (/^0\d{9}$/.test(digits)) digits = `966${digits.slice(1)}`;
  else if (/^5\d{8}$/.test(digits)) digits = `966${digits}`;
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : null;
}

export const emailKey = (raw: string | null | undefined): string | null => raw?.trim().toLowerCase() || null;

export interface Contact {
  email?: string | null;
  phone?: string | null;
}

/** Same email or same phone. Names are never enough: a match leads to a deletion. */
export function isSameClient(a: Contact, b: Contact): boolean {
  const email = emailKey(a.email);
  const phone = phoneKey(a.phone);
  return (email !== null && email === emailKey(b.email)) || (phone !== null && phone === phoneKey(b.phone));
}

interface Post {
  text_body: string | null;
  created_at: string | null;
  creator: { name: string } | null;
}

export interface LeadRow {
  id: string;
  name: string;
  created_at: string | null;
  assets: { id: string }[] | null;
  subitems: { id: string }[] | null;
  updates: (Post & { assets: { id: string }[] | null; replies: Post[] | null })[] | null;
  column_values: { id: string; text: string | null; column: { title: string } }[];
}

/** Comments fetched per row. A row that reaches it may have more, so it is not deleted. */
export const MAX_ROW_UPDATES = 100;

/** False when the row holds something a text comment can't carry (files, subitems). */
export function fitsInComment(row: LeadRow): boolean {
  const updates = row.updates ?? [];
  return !row.assets?.length && !row.subitems?.length && updates.length < MAX_ROW_UPDATES && !updates.some((u) => u.assets?.length);
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\r?\n/g, "<br>");

/** HTML comment with everything filled in on the row: the notes first, then other columns, then its comments. */
export function leadRowToComment(row: LeadRow, notesColumn: string | null): string {
  const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");
  const filled = row.column_values.filter((c) => c.text?.trim());
  const notes = filled.find((c) => c.id === notesColumn);
  const parts = [`<b>بيانات العميل من صفه السابق في «جديد»</b> (${day(row.created_at)})`];
  if (notes) parts.push(`<b>الملاحظات:</b><br>${escapeHtml(notes.text!.trim())}`);
  parts.push(
    [`الاسم في الصف: ${escapeHtml(row.name)}`]
      .concat(filled.filter((c) => c !== notes).map((c) => `${escapeHtml(c.column.title)}: ${escapeHtml(c.text!.trim())}`))
      .join("<br>"),
  );
  const posts = [...(row.updates ?? [])].reverse().flatMap((u) => [u as Post, ...(u.replies ?? [])]);
  if (posts.length) {
    parts.push(
      `<b>التعليقات السابقة:</b><br>${posts
        .map((p) => `${escapeHtml(p.creator?.name ?? "")} (${day(p.created_at)}): ${escapeHtml(p.text_body ?? "")}`)
        .join("<br>")}`,
    );
  }
  return parts.join("<br><br>");
}
