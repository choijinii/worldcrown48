/**
 * NEWS-1 · 4층 TIOZ 편집 방침 저장 검사 (결정 H) — 30줄 · 줄마다 200자 · 이유 필수 · 넘으면 저장 거절.
 */
import { describe, expect, it } from "vitest";
import { datePolicyLines, normalizePolicySave, NEWS_POLICY_DOC } from "../core/newsPolicyCore";

const line = (i: number, extra: Record<string, unknown> = {}) => ({ text: `줄 ${i}`, reason: `이유 ${i}`, ...extra });

describe("normalizePolicySave", () => {
  it("자리 = config/newsPolicy", () => {
    expect(NEWS_POLICY_DOC).toBe("config/newsPolicy");
  });

  it("30줄은 받는다 · 날짜 없는 줄은 오늘(KST) · 있는 줄은 그대로", () => {
    const lines = Array.from({ length: 30 }, (_, i) => line(i));
    lines[0] = line(0, { addedAt: "2026-11-01" });
    const r = normalizePolicySave({ lines }, "2026-11-27");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.lines).toHaveLength(30);
    expect(r.lines[0].addedAt).toBe("2026-11-01");
    expect(r.lines[1]).toEqual({ text: "줄 1", reason: "이유 1", addedAt: "2026-11-27" });
  });

  it("31번째 줄은 거절", () => {
    const r = normalizePolicySave({ lines: Array.from({ length: 31 }, (_, i) => line(i)) }, "2026-11-27");
    expect(r).toEqual({ ok: false, code: "too-many-lines" });
  });

  it("201자 줄은 거절 · 200자는 받는다", () => {
    expect(normalizePolicySave({ lines: [{ text: "가".repeat(201), reason: "r" }] }, "2026-11-27")).toEqual({ ok: false, code: "line-too-long" });
    expect(normalizePolicySave({ lines: [{ text: "가".repeat(200), reason: "r" }] }, "2026-11-27").ok).toBe(true);
  });

  it("이유가 없거나 빈 줄 · 글이 빈 줄은 거절", () => {
    expect(normalizePolicySave({ lines: [{ text: "x" }] }, "2026-11-27")).toEqual({ ok: false, code: "reason-required" });
    expect(normalizePolicySave({ lines: [{ text: "x", reason: "  " }] }, "2026-11-27")).toEqual({ ok: false, code: "reason-required" });
    expect(normalizePolicySave({ lines: [{ text: " ", reason: "r" }] }, "2026-11-27")).toEqual({ ok: false, code: "text-required" });
  });

  it("kinds — 다섯 종류 안에서만 · 빈 목록은 칸을 뺀다(= 전체)", () => {
    const ok = normalizePolicySave({ lines: [line(1, { kinds: ["weekly", "open"] }), line(2, { kinds: [] })] }, "2026-11-27");
    expect(ok.ok && ok.lines.map((l) => l.kinds)).toEqual([["weekly", "open"], undefined]);
    expect(normalizePolicySave({ lines: [line(1, { kinds: ["sports"] })] }, "2026-11-27")).toEqual({ ok: false, code: "bad-kind" });
  });

  it("모양이 틀리면 거절 · 앞뒤 빈칸은 다듬는다", () => {
    expect(normalizePolicySave({}, "2026-11-27")).toEqual({ ok: false, code: "bad-shape" });
    expect(normalizePolicySave({ lines: [42] }, "2026-11-27")).toEqual({ ok: false, code: "bad-shape" });
    const r = normalizePolicySave({ lines: [{ text: "  줄  ", reason: " 이유 " }] }, "2026-11-27");
    expect(r.ok && r.lines[0]).toEqual({ text: "줄", reason: "이유", addedAt: "2026-11-27" });
  });

  it("빈 목록(모두 지움)은 받는다", () => {
    expect(normalizePolicySave({ lines: [] }, "2026-11-27")).toEqual({ ok: true, lines: [] });
  });
});

/** WEEKLY-1(대표 결정 2026-12-28) — 규칙 글이나 이유 글을 고친 줄의 날짜 = 저장한 날. 화면이 보낸 날짜는 쓰지 않는다. */
describe("datePolicyLines", () => {
  const TODAY = "2026-12-28";
  const saved = [
    { text: "첫 규칙", reason: "첫 이유", addedAt: "2026-12-01" },
    { text: "둘째 규칙", reason: "둘째 이유", addedAt: "2026-12-12" },
    { text: "셋째 규칙", reason: "셋째 이유", addedAt: "2026-12-20" },
  ];
  const days = (next: typeof saved) => datePolicyLines(next, saved, TODAY).map((l) => l.addedAt);
  it("그대로면 날짜 그대로 · 화면이 다른 날짜를 보내도 저장된 날짜", () => {
    expect(days(saved)).toEqual(["2026-12-01", "2026-12-12", "2026-12-20"]);
    expect(days(saved.map((l) => ({ ...l, addedAt: "2020-01-01" })))).toEqual(["2026-12-01", "2026-12-12", "2026-12-20"]);
  });
  it("규칙 글을 고친 줄 · 이유 글을 고친 줄만 오늘", () => {
    expect(days([saved[0], { ...saved[1], text: "둘째 규칙을 고침" }, { ...saved[2], reason: "이유를 고침" }])).toEqual(["2026-12-01", TODAY, TODAY]);
  });
  it("종류 · 켬/끔만 바꾼 줄은 그대로", () => {
    const next = [{ ...saved[0], kinds: ["weekly" as const] }, { ...saved[1], enabled: false }, saved[2]];
    expect(datePolicyLines(next, saved, TODAY)).toEqual([{ ...saved[0], kinds: ["weekly"] }, { ...saved[1], enabled: false }, saved[2]]);
  });
  it("앞 줄을 빼 자리가 당겨져도 · 순서를 바꿔도 제 날짜", () => {
    expect(days([saved[1], saved[2]])).toEqual(["2026-12-12", "2026-12-20"]);
    expect(days([saved[2], saved[0]])).toEqual(["2026-12-20", "2026-12-01"]);
  });
  it("새 줄은 오늘 · 같은 글을 한 줄 더하면 하나만 옛 날짜", () => {
    expect(days([...saved, { text: "새 규칙", reason: "새 이유", addedAt: "2020-01-01" }])[3]).toBe(TODAY);
    expect(days([saved[0], { ...saved[0], addedAt: TODAY }])).toEqual(["2026-12-01", TODAY]);
  });
});
