/**
 * monday.com lead sync — which board columns receive which booking fields.
 *
 * Board: "Outreach CRM — Central Team" (https://lgnd-co.monday.com/boards/5108026540)
 * The board ID and API token come from env (MONDAY_BOARD_ID, MONDAY_API_TOKEN); only the
 * column mapping lives here. Set any column to null to skip it.
 * Column IDs: open the board → column menu → "Column settings" → copy ID, or ask monday's API.
 */
export const monday = {
  /** Group new leads land in («ردود وحجوزات»). Override with MONDAY_GROUP_ID. */
  groupId: "group_mm96fs4",
  /**
   * «جديد — لم يتم التواصل». When someone books, their rows here (same email or phone) become
   * comments on the booking item and are deleted. null = leave them alone.
   */
  newLeadsGroupId: "group_mm9ef3ce" as string | null,
  columns: {
    /** text — "Full name — Job title" */
    person: "text_mm961w74" as string | null,
    /** email */
    email: "email_mm96wbf5" as string | null,
    /** text — E.164 phone */
    phone: "text_mm969rgh" as string | null,
    /** status — sector label (created on the board if missing) */
    sector: "color_mma9h5m3" as string | null,
    /** status — lead source */
    source: "color_mma9j1z3" as string | null,
    /** status — language of the site the lead came from */
    language: "color_mma99rnt" as string | null,
    /** date (with time) — meeting start */
    meetingAt: "date_mm96mrk8" as string | null,
    /** long text — everything else */
    notes: "long_text_mm96yvmy" as string | null,
    /** status — optional initial status label, e.g. "Working on it" (null = leave empty) */
    status: null as string | null,
  },
  /** Label values written into the status columns above. */
  sourceLabel: "موقع الحجز",
  languageLabel: "العربية",
  statusLabel: "Working on it",
} as const;
