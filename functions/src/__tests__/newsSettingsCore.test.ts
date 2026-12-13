/**
 * NEWS-3 PR 3b · 결정 S(대표 추천 2026-11-29) — 뉴스 편집기 설정창 서버.
 *   원칙 · 금지 = config/newsPolicy 줄에 group · enabled(새 창고 없음) · 원장 줄은 코드 상수(🔒 끌 수 없음)
 *   기사거리 켬 · 끔 = config/newsTopics · 꺼진 종류는 자동 초안을 만들지 않는다 · 켜고 끈 기록(누가 · 언제 · 이유)
 */
import { describe, expect, it } from "vitest";
import { normalizePolicySave } from "../core/newsPolicyCore";
import { policyLinesFor, TIO_FACT_SHEET } from "../core/tioKnowledge";
import { LOCKED_RULES, NEWS_TOPICS, TOPIC_DEFAULTS, topicsFrom, planSettingsSave } from "../core/newsSettingsCore";
import { INTERIM_DEFAULTS } from "../core/newsAfterChartCore";

describe("원칙 · 금지 줄 — group · enabled", () => {
  it("group(principle · ban) · enabled 를 받는다 · 옛 줄(group 없음)은 그대로 · 켬으로 본다", () => {
    const r = normalizePolicySave({ lines: [
      { text: "a", reason: "r", group: "principle", enabled: false },
      { text: "b", reason: "r", group: "ban" },
      { text: "c", reason: "r" },
    ] }, "2026-12-01");
    expect(r.ok && r.lines).toEqual([
      { text: "a", reason: "r", addedAt: "2026-12-01", group: "principle", enabled: false },
      { text: "b", reason: "r", addedAt: "2026-12-01", group: "ban" },
      { text: "c", reason: "r", addedAt: "2026-12-01" },
    ]);
    expect(normalizePolicySave({ lines: [{ text: "x", reason: "r", group: "other" }] }, "2026-12-01")).toEqual({ ok: false, code: "bad-group" });
  });
  it("꺼진 줄은 지시문에 넣지 않는다", () => {
    const lines = [
      { text: "켠 줄", reason: "r", addedAt: "d" },
      { text: "끈 줄", reason: "r", addedAt: "d", enabled: false },
    ];
    expect(policyLinesFor(lines, "weekly").map((l) => l.text)).toEqual(["켠 줄"]);
  });
});

describe("원장 줄(🔒) — 코드 상수 · 읽기 전용", () => {
  it("원칙 · 금지 묶음에 원장 번호와 함께 · 사실표와 어긋나지 않는다", () => {
    expect(LOCKED_RULES.map((l) => l.group)).toEqual(expect.arrayContaining(["principle", "ban"]));
    for (const l of LOCKED_RULES) {
      expect(l.source).toMatch(/^D-\d+/);
      expect(l.locked).toBe(true);
    }
    expect(LOCKED_RULES.some((l) => TIO_FACT_SHEET.includes(l.text))).toBe(true);
  });
});

describe("기사거리 켬 · 끔", () => {
  it("여덟 종류 · 처음 값은 모두 켬", () => {
    expect(NEWS_TOPICS).toEqual(["open", "result", "weekly", "streak", "runaway", "press", "editorial", "feature"]);
    for (const t of NEWS_TOPICS) expect(TOPIC_DEFAULTS[t]).toBe(true);
  });
  it("문서 → 값(불린만 · 없으면 처음 값)", () => {
    expect(topicsFrom({ topics: { weekly: false, open: "no" } })).toEqual({ ...TOPIC_DEFAULTS, weekly: false });
    expect(topicsFrom(undefined)).toEqual(TOPIC_DEFAULTS);
  });
});

describe("설정 저장 — 기사거리 · 중간 기사 숫자 · 이유 필수 · 기록", () => {
  const cur = { topics: TOPIC_DEFAULTS, interim: INTERIM_DEFAULTS };
  it("바뀐 것만 기록(누가 · 언제 · 이유 · 무엇이 어떻게)", () => {
    const r = planSettingsSave(cur, { topics: { weekly: false }, interim: { streakPublishes: 10 }, reason: "주간은 당분간 쉼" }, "op", 1000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.topics.weekly).toBe(false);
    expect(r.interim.streakPublishes).toBe(10);
    expect(r.log).toEqual({ by: "op", at: 1000, reason: "주간은 당분간 쉼", changes: [
      { key: "topics.weekly", from: true, to: false },
      { key: "interim.streakPublishes", from: 14, to: 10 },
    ] });
  });
  it("이유 없음 · 모르는 기사거리 · 양의 정수 아닌 숫자 · 바뀐 것 없음 → 거절", () => {
    expect(planSettingsSave(cur, { topics: { weekly: false } }, "op", 1)).toEqual({ ok: false, code: "reason-required" });
    expect(planSettingsSave(cur, { topics: { sports: false }, reason: "r" }, "op", 1)).toEqual({ ok: false, code: "bad-topic" });
    expect(planSettingsSave(cur, { interim: { runawayGap: 0 }, reason: "r" }, "op", 1)).toEqual({ ok: false, code: "bad-number" });
    expect(planSettingsSave(cur, { topics: { weekly: true }, reason: "r" }, "op", 1)).toEqual({ ok: false, code: "no-change" });
  });
});

/** NEWS-4 PR 4a(원장 D-137) — 하루 자동 초안 한도(처음 값 10)를 설정 저장으로 바꾼다. */
describe("설정 저장 — 하루 자동 초안 한도(autoDraftMax)", () => {
  const cur = { topics: TOPIC_DEFAULTS, interim: INTERIM_DEFAULTS, autoMax: 10 };
  it("1~50 정수로 바꾸면 기록에 auto.max", () => {
    const r = planSettingsSave(cur, { autoDraftMax: 6, reason: "검수 시간이 모자람" }, "op", 5);
    expect(r.ok && r.autoMax).toBe(6);
    expect(r.ok && r.log.changes).toEqual([{ key: "auto.max", from: 10, to: 6 }]);
  });
  it("0 · 51 · 소수 · 글자는 거절(bad-number) · 같은 값은 바뀐 것 없음", () => {
    for (const v of [0, 51, 2.5, "6"]) expect(planSettingsSave(cur, { autoDraftMax: v, reason: "r" }, "op", 1)).toEqual({ ok: false, code: "bad-number" });
    expect(planSettingsSave(cur, { autoDraftMax: 10, reason: "r" }, "op", 1)).toEqual({ ok: false, code: "no-change" });
  });
  it("한도를 안 보내면 지금 값 그대로(옛 화면)", () => {
    const r = planSettingsSave(cur, { topics: { weekly: false }, reason: "r" }, "op", 1);
    expect(r.ok && r.autoMax).toBe(10);
  });
  it("지금 값을 안 넘기면 처음 값 10 으로 본다", () => {
    const r = planSettingsSave({ topics: TOPIC_DEFAULTS, interim: INTERIM_DEFAULTS }, { autoDraftMax: 12, reason: "r" }, "op", 1);
    expect(r.ok && r.log.changes).toEqual([{ key: "auto.max", from: 10, to: 12 }]);
  });
});
