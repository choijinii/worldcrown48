/**
 * PRESS-1 PR 2-2 — 뉴스데스크 화면의 순수 판단: [발행] 문 · 거름 단추 · 카드 날짜 · 다시 쓰기 · 남은 경고 · 옛 기사 읽기.
 */
import { describe, expect, it } from "vitest";
import { publishGate, filterQueue, QUEUE_FILTERS, queueSectionLabelKey,formatQueueStamp, rewriteState, openWarnings, togglePolicyKind, acceptSaveResult, errorToastText } from "../news/deskState";
import { toArticleRecord, type ArticleRecord } from "../news/articleRecord";
import type { ArticleCheckWarning, LocalizedBlocks } from "../news/articleDoc";

const T = { ko: "제목", en: "Title", es: "Título" };
const S = { ko: "부제", en: "Sub", es: "Sub" };
const B: LocalizedBlocks = { ko: [{ type: "lead", text: "a" }], en: [{ type: "lead", text: "b" }], es: [{ type: "lead", text: "c" }] };
const text = { title: T, subhead: S, body: B };

describe("publishGate", () => {
  const base = { status: "draft" as const, text, checkedText: text, checkBlocked: false, dirty: false };
  it("ready when the saved text equals checkedText and nothing blocks", () => {
    expect(publishGate(base)).toBe("ready");
  });
  it("ignores key order (Firestore maps come back in any order)", () => {
    const reordered = { body: B, subhead: { es: "Sub", en: "Sub", ko: "부제" }, title: T };
    expect(publishGate({ ...base, checkedText: reordered })).toBe("ready");
  });
  it("checking while the server has not rechecked the saved text", () => {
    expect(publishGate({ ...base, checkedText: { ...text, title: { ...T, ko: "옛 제목" } } })).toBe("checking");
    expect(publishGate({ ...base, checkedText: undefined })).toBe("checking");
  });
  it("dirty beats checking — local edits after save keep [발행] off", () => {
    expect(publishGate({ ...base, dirty: true, checkedText: undefined })).toBe("dirty");
    expect(publishGate({ ...base, dirty: true })).toBe("dirty");
  });
  it("blocked when checked and warnings remain", () => {
    expect(publishGate({ ...base, checkBlocked: true })).toBe("blocked");
  });
  it("published articles are never a publish gate", () => {
    expect(publishGate({ ...base, status: "published", dirty: true })).toBe("published");
  });
});

const rec = (over: Partial<ArticleRecord>): ArticleRecord =>
  ({ ...toArticleRecord("s", { status: "draft", template: "open", origin: "cron_open" }), ...over }) as ArticleRecord;

describe("filterQueue", () => {
  const list = [
    rec({ slug: "p", template: "column", origin: "cron_press" }),
    rec({ slug: "o", template: "open", origin: "cron_open" as ArticleRecord["origin"] }),
    rec({ slug: "r", template: "result" }),
    rec({ slug: "w", template: "weekly" }),
    rec({ slug: "c", template: "column", origin: "manual" as ArticleRecord["origin"] }),
  ];
  it("all keeps everything", () => expect(filterQueue(list, "all").map((r) => r.slug)).toEqual(["p", "o", "r", "w", "c"]));
  it("world = origin cron_press only (a manual column is not press)", () =>
    expect(filterQueue(list, "world").map((r) => r.slug)).toEqual(["p"]));
  it("open · chart · weekly 는 분류(sectionOf)로 거른다", () => {
    expect(filterQueue(list, "open").map((r) => r.slug)).toEqual(["o"]);
    expect(filterQueue(list, "chart").map((r) => r.slug)).toEqual(["r"]);
    expect(filterQueue(list, "weekly").map((r) => r.slug)).toEqual(["w"]);
  });
  it("이슈 = 장기 1위 + 1위 독주 · 사설 · 기획", () => {
    const more = [
      rec({ slug: "s", template: "streak" }),
      rec({ slug: "u", template: "runaway" }),
      rec({ slug: "e", template: "editorial" }),
      rec({ slug: "f", template: "feature" }),
    ];
    expect(filterQueue(more, "issue").map((r) => r.slug)).toEqual(["s", "u"]);
    expect(filterQueue(more, "editorial").map((r) => r.slug)).toEqual(["e"]);
    expect(filterQueue(more, "feature").map((r) => r.slug)).toEqual(["f"]);
  });
  it("거름 단추 = 전체 + 분류 7개(NEWS-4 결정 A)", () => {
    expect(QUEUE_FILTERS).toEqual(["all", "open", "chart", "weekly", "issue", "editorial", "feature", "world"]);
  });
  it("queueSectionLabelKey — 카드의 종류 글자는 대기함 이름 · 분류가 없으면 null", () => {
    expect(queueSectionLabelKey(rec({ template: "result" }))).toBe("newsdesk.section.chart");
    expect(queueSectionLabelKey(rec({ template: "column", origin: "cron_press" }))).toBe("newsdesk.section.world");
    expect(queueSectionLabelKey(rec({ template: "column", origin: "manual_ai" as ArticleRecord["origin"] }))).toBeNull();
  });
});

describe("formatQueueStamp", () => {
  it("formats in KST as MM.DD HH:mm", () => {
    // 2026-11-27 03:44 UTC = 11.27 12:44 KST
    expect(formatQueueStamp(Date.UTC(2026, 10, 27, 3, 44))).toBe("11.27 12:44");
  });
  it("crosses the date line into KST", () => {
    expect(formatQueueStamp(Date.UTC(2026, 11, 31, 21, 40))).toBe("01.01 06:40");
  });
  it("empty for a missing time", () => expect(formatQueueStamp(null)).toBe(""));
});

describe("rewriteState", () => {
  it("shows the count and stays enabled under the limit", () => {
    expect(rewriteState({ rewriteCount: 1, limited: false })).toEqual({ n: 1, disabled: false });
  });
  it("disabled at 2/2", () => expect(rewriteState({ rewriteCount: 2, limited: false }).disabled).toBe(true));
  it("disabled when the month is limited", () => expect(rewriteState({ rewriteCount: 0, limited: true }).disabled).toBe(true));
});

describe("openWarnings", () => {
  const w = (match: string): ArticleCheckWarning => ({ rule: "forbidden_word", lang: "ko", field: "title", match });
  it("hides warnings already cleared (same rule · lang · field · match)", () => {
    const r = rec({ checkWarnings: [w("표"), w("투표")], clearedWarnings: [{ ...w("표"), by: "u", at: 1 }] });
    expect(openWarnings(r).map((x) => x.match)).toEqual(["투표"]);
  });
});

describe("acceptSaveResult — 늦게 온 저장 응답을 받아도 되는가", () => {
  const body = B;
  it("same article and body unchanged since send → apply", () => {
    expect(acceptSaveResult({ sentSlug: "a", currentSlug: "a", sentBody: body, currentBody: body })).toBe(true);
  });
  it("another article was selected meanwhile → ignore (no cross-article overwrite)", () => {
    expect(acceptSaveResult({ sentSlug: "a", currentSlug: "b", sentBody: body, currentBody: body })).toBe(false);
  });
  it("body typed into while saving → ignore (keep the new typing)", () => {
    const typed = { ...body, ko: [{ type: "lead" as const, text: "a+" }] };
    expect(acceptSaveResult({ sentSlug: "a", currentSlug: "a", sentBody: body, currentBody: typed })).toBe(false);
  });
});

describe("errorToastText — 새 문구 없이 서버가 준 이유를 보인다", () => {
  it("server message first", () => expect(errorToastText({ message: "아직 다시 검사 중입니다.", details: { code: "check-pending" } })).toBe("아직 다시 검사 중입니다. (check-pending)"));
  it("code only when no message", () => expect(errorToastText({ details: { code: "too-many-lines" } })).toBe("too-many-lines"));
  it("falls back to the raw string form", () => expect(errorToastText("x")).toBe("x"));
});

describe("togglePolicyKind", () => {
  it("adds and removes a kind, dropping kinds when empty (= all)", () => {
    const on = togglePolicyKind({ text: "a", reason: "b" }, "press");
    expect(on.kinds).toEqual(["press"]);
    expect("kinds" in togglePolicyKind(on, "press")).toBe(false);
  });
  it("keeps fields this screen does not show (group · enabled · column)", () => {
    const line = { text: "a", reason: "b", group: "ban" as const, enabled: false, kinds: ["column"], addedAt: "2026-12-01" };
    expect(togglePolicyKind(line, "open")).toEqual({ ...line, kinds: ["column", "open"] });
  });
});

describe("toArticleRecord — PR 2-2 fields", () => {
  it("decodes check fields, sources and rewriteCount", () => {
    const src = { outlet: "Billboard", title: "t", url: "https://x", readAt: "2026-12-01" };
    const r = toArticleRecord("s", {
      checkWarnings: [{ rule: "forbidden_word", lang: "ko", field: "title", match: "표" }],
      checkedText: text,
      checkBlocked: true,
      clearedWarnings: [],
      sources: [src],
      rewriteCount: 1,
      photoKeyword: "comeback",
    });
    expect(r.checkWarnings).toHaveLength(1);
    expect(r.checkedText).toEqual(text);
    expect(r.checkBlocked).toBe(true);
    expect(r.sources).toEqual([src]);
    expect(r.rewriteCount).toBe(1);
    expect(r.photoKeyword).toBe("comeback");
  });
  it("old articles without these fields decode to safe defaults", () => {
    const r = toArticleRecord("s", { status: "published", template: "open" });
    expect(r.checkWarnings).toEqual([]);
    expect(r.clearedWarnings).toEqual([]);
    expect(r.sources).toEqual([]);
    expect(r.rewriteCount).toBe(0);
    expect(r.checkedText).toBeUndefined();
    expect(r.checkBlocked).toBeUndefined();
  });
});
