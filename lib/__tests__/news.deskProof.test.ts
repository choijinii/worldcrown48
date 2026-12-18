/**
 * PROOF-FIX-1 — 편집기의 노랑(확인 필요 · D-126) 칸과 [다시 발행] 거절 안내(D-133)의 순수 판단.
 *   · 기사 기록이 노랑 칸(proofItems · proofBlocked)을 읽는다 — 옛 기사 · 틀린 모양은 버린다
 *   · 남은 노랑 = state "open" 만
 *   · [발행] 문은 노랑이 남으면 막힘(규칙 newsPublishPassed 와 같은 조건)
 *   · [다시 발행]은 빨강이나 노랑이 남으면 꺼지고, 고친 판이 기다리는데 막혔으면 이유 줄을 보인다
 */
import { describe, expect, it } from "vitest";
import { openProofItems, publishGate, republishState, translationStopped } from "../news/deskState";
import { toArticleRecord, type ArticleProofItem } from "../news/articleRecord";
import type { ArticleCheckWarning, LocalizedBlocks } from "../news/articleDoc";

const item = (over: Partial<ArticleProofItem> = {}): ArticleProofItem => ({
  id: "ko|title|유튜브  크리에이터|유튜브 크리에이터",
  lang: "ko",
  field: "title",
  original: "유튜브  크리에이터",
  suggestion: "유튜브 크리에이터",
  reason: "이중 띄어쓰기 오류.",
  state: "open",
  ...over,
});
const raw = (over: Record<string, unknown> = {}) => ({ status: "published", template: "column", origin: "cron_press", ...over });

describe("toArticleRecord — 노랑 칸", () => {
  it("proofItems · proofBlocked 를 읽는다", () => {
    const r = toArticleRecord("s", raw({ proofItems: [item(), item({ id: "x", state: "kept" })], proofBlocked: true }));
    expect(r.proofItems.map((i) => [i.id, i.state])).toEqual([[item().id, "open"], ["x", "kept"]]);
    expect(r.proofBlocked).toBe(true);
  });
  it("옛 기사(칸 없음) — 빈 목록 · proofBlocked 없음", () => {
    const r = toArticleRecord("s", raw());
    expect(r.proofItems).toEqual([]);
    expect(r.proofBlocked).toBeUndefined();
  });
  it("모양이 틀린 줄은 버린다", () => {
    const r = toArticleRecord("s", raw({ proofItems: [null, "x", { id: "a" }, { ...item(), state: "?" }, { ...item(), lang: "fr" }, item({ id: "ok" })] }));
    expect(r.proofItems.map((i) => i.id)).toEqual(["ok"]);
  });
});

describe("openProofItems — 남은 노랑", () => {
  it("open 만 · 순서 그대로", () => {
    const list = [item({ id: "a" }), item({ id: "b", state: "fixed" }), item({ id: "c", state: "kept" }), item({ id: "d", lang: "es" })];
    expect(openProofItems({ proofItems: list }).map((i) => i.id)).toEqual(["a", "d"]);
  });
  it("없으면 빈 목록", () => expect(openProofItems({ proofItems: [] })).toEqual([]));
});

describe("publishGate — NEWS-10(D-168) 노랑은 막지 않는다", () => {
  const T = { ko: "제목", en: "Title", es: "Título" };
  const B: LocalizedBlocks = { ko: [{ type: "lead", text: "a" }], en: [{ type: "lead", text: "b" }], es: [{ type: "lead", text: "c" }] };
  const text = { title: T, subhead: T, body: B };
  const base = { status: "draft" as const, text, checkedText: text, checkBlocked: false, dirty: false };
  it("proofBlocked true → 그래도 ready(노랑은 발행을 막지 않는다)", () => expect(publishGate({ ...base, proofBlocked: true })).toBe("ready"));
  it("빨강(checkBlocked) → blocked", () => expect(publishGate({ ...base, checkBlocked: true })).toBe("blocked"));
  it("proofBlocked false → ready", () => expect(publishGate({ ...base, proofBlocked: false })).toBe("ready"));
  it("검사 중이 먼저다 — 저장한 글을 아직 다시 검사하지 않았으면 checking", () =>
    expect(publishGate({ ...base, checkedText: undefined, proofBlocked: true })).toBe("checking"));
});

describe("republishState — [다시 발행] 끄기와 거절 이유 줄", () => {
  const W: ArticleCheckWarning = { rule: "forbidden_word", lang: "ko", field: "title", match: "전쟁" };
  const clean = { checkWarnings: [], clearedWarnings: [], proofItems: [] };
  it("고친 판이 기다리고 경고가 없으면 켜짐 · 이유 줄 없음", () =>
    expect(republishState({ record: clean, pending: true, serverBlocked: false })).toEqual({ disabled: false, showReason: false }));
  it("NEWS-10 — 노랑이 남아도 켜짐 · 이유 줄 없음", () =>
    expect(republishState({ record: { ...clean, proofItems: [item()] }, pending: true, serverBlocked: false })).toEqual({ disabled: false, showReason: false }));
  it("처리한 노랑(fixed · kept)만 있으면 켜짐", () =>
    expect(
      republishState({ record: { ...clean, proofItems: [item({ state: "kept" }), item({ id: "b", state: "fixed" })] }, pending: true, serverBlocked: false }),
    ).toEqual({ disabled: false, showReason: false }));
  it("빨강이 남으면 꺼짐 · 이유 줄 보임", () =>
    expect(republishState({ record: { ...clean, checkWarnings: [W] }, pending: true, serverBlocked: false })).toEqual({ disabled: true, showReason: true }));
  it("풀린 빨강은 세지 않는다", () =>
    expect(republishState({ record: { ...clean, checkWarnings: [W], clearedWarnings: [{ ...W, by: "op", at: 1 }] }, pending: true, serverBlocked: false })).toEqual({ disabled: false, showReason: false }));
  it("고친 판이 없으면 꺼짐 — 막힌 것이 아니라 내보낼 것이 없어서라 이유 줄은 없다", () =>
    expect(republishState({ record: { ...clean, proofItems: [item()] }, pending: false, serverBlocked: false })).toEqual({ disabled: true, showReason: false }));
  it("화면은 통과로 봤는데 서버가 거절(blocked) — 단추는 그대로, 이유 줄을 보인다", () =>
    expect(republishState({ record: clean, pending: true, serverBlocked: true })).toEqual({ disabled: false, showReason: true }));
});

describe("translationStopped — NEWS-10 번역본에서 빨강이 나와 발행을 멈췄는가", () => {
  const W = (lang: "ko" | "en" | "es"): ArticleCheckWarning => ({ rule: "lang_mismatch", lang, field: "article", match: "812" });
  it("영어 · 스페인어 판의 풀지 않은 빨강이 있으면 true", () => {
    expect(translationStopped({ checkWarnings: [W("en")], clearedWarnings: [] })).toBe(true);
    expect(translationStopped({ checkWarnings: [W("es")], clearedWarnings: [] })).toBe(true);
  });
  it("한국어 판 빨강뿐 · 푼 빨강 · 빨강 없음이면 false", () => {
    expect(translationStopped({ checkWarnings: [W("ko")], clearedWarnings: [] })).toBe(false);
    expect(translationStopped({ checkWarnings: [W("en")], clearedWarnings: [{ ...W("en"), by: "u", at: 1 }] })).toBe(false);
    expect(translationStopped({ checkWarnings: [], clearedWarnings: [] })).toBe(false);
  });
});
