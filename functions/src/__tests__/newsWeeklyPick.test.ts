/** WEEKLY-1 — 주간 차트 기사 대상 고르기(대회 하나에 기사 하나 · 5개까지 전부 · 6개부터 돌아가며 2개). */
import { describe, expect, it } from "vitest";
import { lastWeeklyDays, pickWeekly, weeklyEligible, weeklyPool } from "../core/newsWeeklyPick";

const NOW = Date.parse("2027-01-01T03:00:00Z");
const doc = (title: string, extra: Record<string, unknown> = {}) => ({ status: "active", title, hostUid: "op", tournamentDeadline: NOW + 1000, ...extra });
const chart = (name: string, runsTotal: number | undefined = 20) => ({ runsTotal, rankings: [{ rank: 1, contestantId: "c", name, crownScore: 500 }] });
const field = (n: number) => ({
  ts: Array.from({ length: n }, (_, i) => ({ id: `t${i}`, data: doc(`대회 ${i}`) })),
  cs: Array.from({ length: n }, (_, i) => ({ id: `t${i}`, data: chart(`1위 ${i}`) })),
});
const eligible = (n: number) => {
  const { ts, cs } = field(n);
  return weeklyEligible(weeklyPool(ts, cs, NOW));
};
const ids = (l: { id: string }[]) => l.map((x) => x.id);

describe("대상 거르기", () => {
  it("숨김 · 시험 · 마감 · 10판 미만 · 차트 없음은 빠진다(마감 없는 대회 · 딱 10판은 남는다)", () => {
    const ts = [
      { id: "ok", data: doc("좋은 대회") },
      { id: "nodead", data: doc("마감 없는 대회", { tournamentDeadline: null }) },
      { id: "ten", data: doc("열 판") },
      { id: "nine", data: doc("아홉 판") },
      { id: "norun", data: doc("판 수 모름") },
      { id: "nochart", data: doc("차트 없음") },
      { id: "empty", data: doc("빈 차트") },
      { id: "hidden", data: doc("숨김", { status: "hidden" }) },
      { id: "e2e", data: doc("시험", { e2e: true }) },
      { id: "closed", data: doc("마감", { tournamentDeadline: { toMillis: () => NOW } }) },
    ];
    const cs = ["ok", "nodead", "hidden", "e2e", "closed"].map((id) => ({ id, data: chart(id) as Record<string, unknown> }));
    cs.push({ id: "ten", data: chart("ten", 10) }, { id: "nine", data: chart("nine", 9) }, { id: "norun", data: { rankings: chart("x").rankings } }, { id: "empty", data: { runsTotal: 30, rankings: [] } });
    const pool = weeklyPool(ts, cs, NOW);
    expect(ids(pool)).toEqual(["ok", "nodead", "ten", "nine", "norun", "nochart", "empty"]);
    expect(ids(weeklyEligible(pool))).toEqual(["ok", "nodead", "ten"]);
  });
});

describe("5개까지 전부 · 6개부터 2개", () => {
  it.each([[0, 0], [1, 1], [5, 5], [6, 2], [9, 2]])("%i개 → %i건", (n, want) => {
    expect(pickWeekly(eligible(n), new Map())).toHaveLength(want);
  });
  it("한 번도 없던 대회 먼저 · 같으면 제목 순", () => {
    const last = new Map([["t0", "2026-12-25"], ["t1", "2026-12-25"]]);
    expect(ids(pickWeekly(eligible(6), last))).toEqual(["t2", "t3"]);
  });
  it("모두 있었으면 가장 오래된 것부터", () => {
    const last = new Map([["t0", "2026-12-25"], ["t1", "2026-12-18"], ["t2", "2026-12-25"], ["t3", "2026-12-11"], ["t4", "2026-12-18"], ["t5", "2026-12-25"]]);
    expect(ids(pickWeekly(eligible(6), last))).toEqual(["t3", "t1"]);
  });
  it("세 주를 이어 돌면 6개가 한 번씩 나온다", () => {
    const last = new Map<string, string>();
    const seen: string[] = [];
    for (const day of ["2027-01-01", "2027-01-08", "2027-01-15"]) for (const t of pickWeekly(eligible(6), last)) (seen.push(t.id), last.set(t.id, day));
    expect([...seen].sort()).toEqual(["t0", "t1", "t2", "t3", "t4", "t5"]);
  });
});

describe("주간 기사가 마지막으로 있던 날", () => {
  const articles = [
    { slug: "20261218-aaaaaa", tournamentId: "t0" },
    { slug: "20261225-bbbbbb", tournamentId: "t0" },
    { slug: "20270101-cccccc", tournamentId: "t1" },
    { slug: "20261225-dddddd" }, // 옛 섞인 기사 — 대회 id 없음
    { slug: "이상한-slug", tournamentId: "t2" },
  ];
  it("대회마다 가장 새 날 · 대회 id 없는 옛 기사는 세지 않는다", () => {
    expect([...lastWeeklyDays(articles)]).toEqual([["t0", "2026-12-25"], ["t1", "2027-01-01"]]);
  });
  it("같은 날 다시 실행 — 오늘 만든 것은 순서에서 빼서 같은 대회가 뽑힌다", () => {
    const first = pickWeekly(eligible(6), new Map());
    const again = pickWeekly(eligible(6), lastWeeklyDays(first.map((t, i) => ({ slug: `20270101-00000${i}`, tournamentId: t.id })), "2027-01-01"));
    expect(ids(again)).toEqual(ids(first));
  });
});
