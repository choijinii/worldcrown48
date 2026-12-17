/**
 * NEWS-7 ③ — 편집기는 발행된 기사의 글 고친 판(고친 글 · 그 글의 검사)을 지면 기사 위에 얹어 본다.
 */
import { describe, expect, it } from "vitest";
import { withTextRevision } from "@/lib/news/deskRevision";
import { toArticleRecord } from "@/lib/news/articleRecord";

const L = (ko: string) => ({ ko, en: `${ko} en`, es: `${ko} es` });
const lead = (t: string) => ({ ko: [{ type: "lead", text: t }], en: [{ type: "lead", text: t }], es: [{ type: "lead", text: t }] });
const rec = (status = "published") =>
  toArticleRecord("s", { slug: "s", status, template: "result", title: L("옛 제목"), subhead: L(""), body: lead("옛 리드"), checkWarnings: [], checkBlocked: false, proofItems: [], proofBlocked: false });

describe("withTextRevision", () => {
  it("글 고친 판이 없으면 그대로(사진 고친 판만 있어도)", () => {
    const r = rec();
    expect(withTextRevision(r, null)).toEqual({ record: r, textPending: false });
    expect(withTextRevision(r, { photo: null })).toEqual({ record: r, textPending: false });
  });
  it("발행된 기사가 아니면 고친 판을 보지 않는다", () => {
    const r = rec("draft");
    expect(withTextRevision(r, { title: L("새 제목") }).textPending).toBe(false);
  });
  it("고친 글 · 그 글의 검사 칸을 얹는다 — 없는 칸은 지면 값", () => {
    const w = { rule: "forbidden_word", lang: "ko", field: "title", match: "전쟁" };
    const { record, textPending } = withTextRevision(rec(), { title: L("전쟁 제목"), subhead: L(""), body: lead("옛 리드"), checkWarnings: [w], checkBlocked: true });
    expect(textPending).toBe(true);
    expect(record.title).toEqual(L("전쟁 제목"));
    expect(record.checkWarnings).toEqual([w]);
    expect(record.checkBlocked).toBe(true);
    expect(record.proofBlocked).toBe(false); // 고친 판에 아직 없음 → 지면 값
    expect(record.status).toBe("published");
  });
});
