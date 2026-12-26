import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fitsInComment, isSameClient, leadRowToComment, phoneKey, type LeadRow } from "../lib/lead-match";

const row: LeadRow = {
  id: "1",
  name: "سارة <b>",
  created_at: "2026-12-24T17:59:23Z",
  assets: [],
  subitems: [],
  updates: [
    { text_body: "second", created_at: "2026-12-25T10:00:00Z", creator: { name: "B" }, assets: [], replies: [{ text_body: "reply", created_at: "2026-12-25T11:00:00Z", creator: { name: "C" } }] },
    { text_body: "first", created_at: "2026-12-24T18:00:00Z", creator: null, assets: [], replies: [] },
  ],
  column_values: [
    { id: "src", text: "الموقع — أفراد", column: { title: "المصدر" } },
    { id: "city", text: "", column: { title: "City" } },
    { id: "notes", text: "سطر\nثاني & <script>", column: { title: "ملاحظات" } },
  ],
};

describe("matching a booking to earlier leads", () => {
  it("normalises the phone formats found on the board", () => {
    for (const p of ["0545471551", "545471551", "+966 54 547 1551", "96654 547 1551", "00966545471551", "+966 0545471551", "٠٥٤٥٤٧١٥٥١"])
      assert.equal(phoneKey(p), "966545471551", p);
    assert.equal(phoneKey("+20 100 123 4567"), "201001234567");
    for (const p of ["", null, "-", "12345"]) assert.equal(phoneKey(p), null);
  });

  it("matches on email or phone, never on empty values", () => {
    assert.ok(isSameClient({ email: "A@x.com " }, { email: "a@X.com" }));
    assert.ok(isSameClient({ email: "a@x.com", phone: "+966545471551" }, { email: "", phone: "0545471551" }));
    assert.ok(!isSameClient({ email: "", phone: "" }, { email: "", phone: "" }));
    assert.ok(!isSameClient({ email: "a@x.com", phone: "+966545471551" }, { email: "b@x.com", phone: "+201545471551" }));
  });

  it("copies notes, columns and comments, escaped and oldest first", () => {
    const html = leadRowToComment(row, "notes");
    assert.ok(html.includes("سطر<br>ثاني &amp; &lt;script&gt;"));
    assert.ok(html.includes("المصدر: الموقع — أفراد") && html.includes("سارة &lt;b&gt;") && !html.includes("City"));
    assert.ok(html.indexOf("first") < html.indexOf("second") && html.indexOf("second") < html.indexOf("reply"));
  });

  it("flags rows a comment can't fully hold", () => {
    assert.ok(fitsInComment(row));
    assert.ok(!fitsInComment({ ...row, assets: [{ id: "9" }] }));
    assert.ok(!fitsInComment({ ...row, subitems: [{ id: "9" }] }));
  });
});
