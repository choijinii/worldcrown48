/**
 * NEWS-3 PR 3a · 결정 P(대표 2026-11-30) — 결과 초안은 마감 때 · 중간 기사는 장기 1위 · 1위 독주일 때만.
 * 처음 값(대표 승인 2026-11-30): 장기 1위 14번 연속 · 1위 독주 100점 이상 4번 연속 · 판 수 10 이상 · 대회당 한 번.
 */
import { describe, expect, it } from "vitest";
import {
  INTERIM_DEFAULTS,
  interimSettingsFrom,
  longLeadStreak,
  runawayStreak,
  decideInterim,
  resultDue,
  type ArchiveGenLike,
} from "../core/newsAfterChartCore";

const HOUR = 3_600_000;
/** 새것부터 — gens[0] 이 가장 최근 발표. */
const gen = (leader: string, s1: number, second: string, s2: number, runsTotal = 20): ArchiveGenLike => ({
  runsTotal,
  rows: [
    { rank: 1, contestantId: leader, name: leader, crownScore: s1 },
    { rank: 2, contestantId: second, name: second, crownScore: s2 },
  ],
});
const same = (n: number, g: ArchiveGenLike) => Array.from({ length: n }, () => g);

describe("처음 값", () => {
  it("14번 · 100점 · 4번 · 판 10", () => {
    expect(INTERIM_DEFAULTS).toEqual({ streakPublishes: 14, runawayGap: 100, runawayPublishes: 4, minRuns: 10 });
  });
  it("설정 문서 — 양의 정수만 받고 나머지는 처음 값", () => {
    expect(interimSettingsFrom({ streakPublishes: 6, runawayGap: "x", runawayPublishes: -1 })).toEqual({ ...INTERIM_DEFAULTS, streakPublishes: 6 });
    expect(interimSettingsFrom(undefined)).toEqual(INTERIM_DEFAULTS);
  });
});

describe("장기 1위 — 같은 엔트리가 연속 1위인 발표 횟수", () => {
  it("13번 → 13 · 다른 1위가 끼면 거기서 끊긴다", () => {
    const g = [...same(13, gen("a", 500, "b", 490)), gen("b", 500, "a", 490), ...same(5, gen("a", 500, "b", 490))];
    expect(longLeadStreak(g)).toEqual({ contestantId: "a", name: "a", count: 13 });
  });
  it("경계 13번은 안 됨 · 14번은 됨", () => {
    expect(decideInterim(same(13, gen("a", 500, "b", 490)), INTERIM_DEFAULTS).streak).toBeNull();
    expect(decideInterim(same(14, gen("a", 500, "b", 490)), INTERIM_DEFAULTS).streak).toEqual({ contestantId: "a", name: "a", count: 14 });
  });
});

describe("1위 독주 — 1위 − 2위 Crown Score 차이가 이어진 발표 횟수(같은 1위)", () => {
  it("경계 99점은 안 됨 · 100점은 됨(4번 연속)", () => {
    expect(decideInterim(same(4, gen("a", 599, "b", 500)), INTERIM_DEFAULTS).runaway).toBeNull();
    expect(decideInterim(same(4, gen("a", 600, "b", 500)), INTERIM_DEFAULTS).runaway).toEqual({ contestantId: "a", name: "a", count: 4, gap: 100 });
  });
  it("3번 연속이면 안 됨 · 1위가 바뀌면 끊김", () => {
    expect(runawayStreak([...same(3, gen("a", 700, "b", 500)), gen("a", 520, "b", 500)], 100).count).toBe(3);
    expect(runawayStreak([...same(3, gen("a", 700, "b", 500)), gen("c", 700, "a", 500)], 100).count).toBe(3);
  });
  it("판 수 10 미만(차트가 점수를 감춤)이면 둘 다 안 됨", () => {
    const d = decideInterim(same(20, gen("a", 700, "b", 500, 9)), INTERIM_DEFAULTS);
    expect(d).toEqual({ streak: null, runaway: null });
  });
  it("발표 기록이 없으면 둘 다 안 됨", () => {
    expect(decideInterim([], INTERIM_DEFAULTS)).toEqual({ streak: null, runaway: null });
  });
});

describe("마감 결과 초안 — 언제 만드나", () => {
  const now = Date.parse("2026-12-26T12:15:00Z");
  const t = { status: "active", title: "올해의 노래", hostUid: "op", tournamentDeadline: now - 3 * HOUR };
  const cache = { runsTotal: 20, generatedAtMs: now - 15 * 60_000 };
  it("마감 지남 · 공개 · 판 10 이상 · 마감 뒤 발표된 차트 → 만든다", () => {
    expect(resultDue(t, cache, now)).toBe(true);
  });
  it("마감 전 · 마감 뒤 발표가 아직 없음 · 판 9 · 시험 · 숨김 · 대회 없음 → 안 만든다", () => {
    expect(resultDue({ ...t, tournamentDeadline: now + HOUR }, cache, now)).toBe(false);
    expect(resultDue(t, { ...cache, generatedAtMs: now - 4 * HOUR }, now)).toBe(false);
    expect(resultDue(t, { ...cache, runsTotal: 9 }, now)).toBe(false);
    expect(resultDue({ ...t, e2e: true }, cache, now)).toBe(false);
    expect(resultDue({ ...t, title: "E2E Tournament #1.0" }, cache, now)).toBe(false);
    expect(resultDue({ ...t, status: "hidden" }, cache, now)).toBe(false);
    expect(resultDue(undefined, cache, now)).toBe(false);
    expect(resultDue(t, undefined, now)).toBe(false);
  });
});
