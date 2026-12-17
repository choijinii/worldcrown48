/**
 * NEWS-8 PR 2 ③ — 저장 기록: [저장]마다 저장 직전 글을 남긴다 · 기사마다 최근 20번 · 글이 바뀐 때만.
 */
import { describe, expect, it } from "vitest";
import { TEXT_HISTORY_MAX, formatHistoryStamp, historyEntryFrom, historyOverflow, textOf, textChanged } from "../news/textHistory";

const text = (t: string) => ({
  title: { ko: t, en: "", es: "" },
  subhead: { ko: "", en: "", es: "" },
  body: { ko: [{ type: "lead" as const, text: `${t} 리드` }], en: [], es: [] },
});

describe("textChanged — 제목 · 부제 · 본문 세 언어 중 하나라도 바뀌었나", () => {
  it("같으면 false · 다르면 true · 검사 칸만 바뀌면 false", () => {
    expect(textChanged({ ...text("A"), checkBlocked: false }, { ...text("A"), checkBlocked: true })).toBe(false);
    expect(textChanged(text("A"), text("B"))).toBe(true);
    const a = text("A");
    expect(textChanged(a, { ...a, body: { ...a.body, es: [{ type: "lead", text: "x" }] } })).toBe(true);
  });
  it("글 칸이 없는 문서도 견딘다", () => {
    expect(textChanged({}, {})).toBe(false);
    expect(textChanged({}, text("A"))).toBe(true);
  });
});

describe("textOf — 기록에 남기는 것은 글만", () => {
  it("사진 · 출처 · 근거 · 검사 칸은 남기지 않는다", () => {
    const t = textOf({ ...text("A"), photo: { url: "x" }, sources: [1], evidence: {}, checkWarnings: [] });
    expect(Object.keys(t).sort()).toEqual(["body", "subhead", "title"]);
  });
});

describe("historyOverflow — 최근 20번만", () => {
  it("최신이 앞인 목록에서 20번째 뒤를 지울 것으로 돌려준다", () => {
    expect(TEXT_HISTORY_MAX).toBe(20);
    const ids = Array.from({ length: 21 }, (_, i) => `h${i}`);
    expect(historyOverflow(ids)).toEqual(["h20"]);
    expect(historyOverflow(ids.slice(0, 20))).toEqual([]);
  });
});

describe("formatHistoryStamp — 2026-12-15 10:31 KST 모양", () => {
  it("한국 시각으로", () => {
    expect(formatHistoryStamp(Date.UTC(2026, 11, 15, 1, 31))).toBe("2026-12-15 10:31 KST");
    expect(formatHistoryStamp(Date.UTC(2026, 11, 14, 15, 5))).toBe("2026-12-15 00:05 KST");
  });
});

describe("historyEntryFrom — 되돌린 글이 편집기에 그대로 들어갈 모양", () => {
  it("세 언어 모두 채우고 모양이 틀린 칸은 비운다", () => {
    const e = historyEntryFrom("h1", { savedAtMs: 5, title: { ko: "A" }, subhead: null, body: { ko: [{ type: "lead", text: "x" }], en: "bad" } });
    expect(e).toEqual({
      id: "h1",
      savedAtMs: 5,
      title: { ko: "A", en: "", es: "" },
      subhead: { ko: "", en: "", es: "" },
      body: { ko: [{ type: "lead", text: "x" }], en: [], es: [] },
    });
  });
});
