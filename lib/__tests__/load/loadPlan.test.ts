/**
 * LOAD-1 — 부하 시험 판 계획(순수) 유닛 시험.
 * 지키는 것: 실제 대진 규칙(24·12·6·3·1 · 승자만 다음 라운드 · 결승 3개 중 1개) · 같은 씨앗 → 같은 기록 ·
 * 게스트 표시 · 옮김(재부모화) 표시 · 발표 구간 나누기.
 */
import { describe, expect, it } from "vitest";
import { makeRun, planStage, rng, RUN_VOTES } from "../../../scripts/load/loadPlan.lib.mjs";

type Vote = {
  id: string;
  userId: string;
  runIndex: number;
  isGuest: boolean;
  round: number;
  matchId: string;
  contestantId: string;
  createdAtMs: number;
};

const CIDS = Array.from({ length: 48 }, (_, i) => `c${i}`);
const HOUR = 3_600_000;
const T0 = 1_800_000_000_000;

describe("rng", () => {
  it("같은 씨앗이면 같은 수열 · 다른 씨앗이면 다른 수열", () => {
    const a = rng(7);
    const b = rng(7);
    const c = rng(8);
    const xa = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xa);
    expect([c(), c(), c()]).not.toEqual(xa);
    for (const x of xa) expect(x >= 0 && x < 1).toBe(true);
  });
});

describe("makeRun — 한 판", () => {
  const run: Vote[] = makeRun({ tid: "T", contestantIds: CIDS, userId: "u1", runIndex: 2, isGuest: false, startMs: T0, stepMs: 10_000, seed: 3 });

  it("46건 · 라운드별 24·12·6·3·1", () => {
    expect(RUN_VOTES).toBe(46);
    expect(run).toHaveLength(46);
    const per = [1, 2, 3, 4, 5].map((r) => run.filter((v) => v.round === r).length);
    expect(per).toEqual([24, 12, 6, 3, 1]);
  });

  it("다음 라운드 승자는 앞 라운드 승자 안에서만 · 한 Match 에 한 번", () => {
    for (let r = 2; r <= 4; r++) {
      const prev = new Set(run.filter((v) => v.round === r - 1).map((v) => v.contestantId));
      for (const v of run.filter((x) => x.round === r)) expect(prev.has(v.contestantId)).toBe(true);
    }
    expect(new Set(run.map((v) => v.matchId)).size).toBe(46);
    // 1라운드 승자 24명은 서로 다르다(48명이 한 번씩 나온다)
    expect(new Set(run.filter((v) => v.round === 1).map((v) => v.contestantId)).size).toBe(24);
  });

  it("결승은 4라운드 승자 3개 중 1개", () => {
    const final3 = run.filter((v) => v.round === 4).map((v) => v.contestantId);
    const champ = run.find((v) => v.round === 5)!;
    expect(final3).toHaveLength(3);
    expect(final3).toContain(champ.contestantId);
    expect(champ.matchId).toBe("T:r5:m0");
  });

  it("시각은 stepMs 씩 오른다 · 문서 id 는 대회 · 사람 · 회차 · Match 로 정해진다", () => {
    run.forEach((v, i) => expect(v.createdAtMs).toBe(T0 + i * 10_000));
    expect(run[0].id).toBe("T_u1_2_r1m0");
    expect(run.every((v) => v.userId === "u1" && v.runIndex === 2 && v.isGuest === false)).toBe(true);
  });

  it("같은 씨앗 → 같은 판 · take 는 앞에서 자른다(그만둔 판)", () => {
    const again = makeRun({ tid: "T", contestantIds: CIDS, userId: "u1", runIndex: 2, isGuest: false, startMs: T0, stepMs: 10_000, seed: 3 });
    expect(again).toEqual(run);
    const quit = makeRun({ tid: "T", contestantIds: CIDS, userId: "u1", runIndex: 2, isGuest: false, startMs: T0, stepMs: 10_000, seed: 3, take: 30 });
    expect(quit).toEqual(run.slice(0, 30));
  });
});

describe("planStage — 단계 하나", () => {
  const input = {
    seed: 48,
    tid: "T",
    contestantIds: CIDS,
    stage: 1,
    runs: 2_000,
    startMs: T0,
    endAMs: T0 + 12 * HOUR,
    relinkAtMs: T0 + 13 * HOUR,
    endBMs: T0 + 24 * HOUR,
  };
  const plan = planStage(input);
  const all: Vote[] = plan.parts.flat();

  it("같은 씨앗 → 같은 계획 · 다른 단계 → 다른 계획", () => {
    expect(planStage(input)).toEqual(plan);
    expect(planStage({ ...input, stage: 2 }).parts[0][0]).not.toEqual(plan.parts[0][0]);
  });

  it("판 수 · 섞기 비율(게스트 약 10% · 그만둔 판 약 3% · 옮김 · 이어 끝냄 하나 이상)", () => {
    const c = plan.counts;
    expect(c.login + c.guest + c.quit + c.relink + c.continued).toBe(2_000);
    expect(c.guest / 2_000).toBeGreaterThan(0.07);
    expect(c.guest / 2_000).toBeLessThan(0.13);
    expect(c.quit).toBeGreaterThan(20);
    expect(c.relink).toBeGreaterThan(0);
    expect(c.continued).toBeGreaterThan(0);
    expect(c.voteDocs).toBe(all.length);
    expect(new Set(all.map((v) => v.id)).size).toBe(all.length);
  });

  it("구간 나누기: part0 < endA ≤ part1 < relinkAt ≤ part2 < endB · 시작은 startMs 이후", () => {
    const [p0, p1, p2] = plan.parts as Vote[][];
    for (const v of p0) expect(v.createdAtMs >= input.startMs && v.createdAtMs < input.endAMs).toBe(true);
    for (const v of p1) expect(v.createdAtMs >= input.endAMs && v.createdAtMs < input.relinkAtMs).toBe(true);
    for (const v of p2) expect(v.createdAtMs >= input.relinkAtMs && v.createdAtMs < input.endBMs).toBe(true);
    // 발표 A 와 B 사이에 새 판이 있고, 경계에 걸친 판도 있다
    expect(p1.length + p2.length).toBeGreaterThan(0);
    const key = (v: Vote) => `${v.userId}#${v.runIndex}`;
    const before = new Set(p0.map(key));
    expect(p1.concat(p2).some((v) => before.has(key(v)))).toBe(true);
  });

  it("게스트 판은 isGuest:true · 로그인 판은 false", () => {
    const guests = all.filter((v) => v.userId.startsWith("g") && !v.userId.startsWith("ga") && !v.userId.startsWith("gc"));
    expect(guests.length).toBeGreaterThan(0);
    expect(guests.every((v) => v.isGuest)).toBe(true);
    expect(all.filter((v) => v.userId.startsWith("u")).every((v) => !v.isGuest)).toBe(true);
  });

  it("옮길 게스트 판: 판 전체가 anon · isGuest · relinkAt 전 · relinks 에 짝이 있다", () => {
    const pairs = new Map<string, string>(plan.relinks.map((p: { anon: string; google: string }) => [p.anon, p.google]));
    const relinkRuns = all.filter((v) => v.userId.startsWith("a"));
    expect(relinkRuns.length).toBe(plan.counts.relink * 46);
    for (const v of relinkRuns) {
      expect(v.isGuest).toBe(true);
      expect(v.createdAtMs).toBeLessThan(input.relinkAtMs);
      expect(pairs.has(v.userId)).toBe(true);
    }
  });

  it("게스트로 시작해 로그인으로 끝낸 판: 앞은 anon+게스트(relinkAt 전) · 뒤는 google+로그인(relinkAt 뒤) · 합쳐 46건", () => {
    const pairs = new Map<string, string>(plan.relinks.map((p: { anon: string; google: string }) => [p.anon, p.google]));
    const anons = Array.from(new Set(all.filter((v) => v.userId.startsWith("c")).map((v) => v.userId)));
    expect(anons.length).toBe(plan.counts.continued);
    for (const anon of anons) {
      const google = pairs.get(anon)!;
      expect(google).toBe(`g${anon}`);
      const head = all.filter((v) => v.userId === anon);
      const tail = all.filter((v) => v.userId === google);
      expect(head.length + tail.length).toBe(46);
      expect(head.length).toBeGreaterThan(0);
      expect(tail.length).toBeGreaterThan(0);
      expect(head.every((v) => v.isGuest && v.createdAtMs < input.relinkAtMs)).toBe(true);
      expect(tail.every((v) => !v.isGuest && v.createdAtMs >= input.relinkAtMs)).toBe(true);
      expect(new Set(head.concat(tail).map((v) => v.runIndex))).toEqual(new Set([1]));
    }
  });
});
