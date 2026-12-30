/** WEEKLY-1 — 주간 초안: 대회 하나에 하나 · 재료 · 지시문 · 한도 · 대기 줄(통합 · 주입식 · AI 가짜). */
import { describe, expect, it, vi } from "vitest";
import { runQueuedWeekly, runWeeklyDrafts, type WeeklyDeps } from "../core/newsDraftRunners";
import { buildWeeklyDigest } from "../core/newsDigestCore";
import { buildWeeklyPrompt, evidenceLines } from "../core/newsPrompts";
import { TIO_KIND_SKILLS } from "../core/tioKnowledge";

const NOW = Date.parse("2027-01-01T03:00:00Z");
const DAY = "2027-01-01";
const row = (rank: number, name: string, en = "") => ({ rank, contestantId: `c${rank}`, name, nameI18n: { en }, crownScore: 500 - rank * 10, placementRate: 0.5, winRate: 0.2, shareRate: 0.6 });

type Written = { slug: string; tournamentId?: string; template: string; origin: string; title: { ko: string }; evidence: { stats: unknown[]; tournamentId?: string }; draftSeed: { kind: string; data: string; facts: string[]; foreign: { titles: string[]; names: string[] } }; checkWarnings: { rule: string; match: string }[] };

function world(n: number, over: Partial<WeeklyDeps> = {}) {
  const written: Written[] = [];
  const prompts: string[] = [];
  const articles: { slug: string; tournamentId?: string }[] = [];
  const errors: string[] = [];
  let seq = 0;
  const deps: WeeklyDeps = {
    createMessage: vi.fn(async (p: string) => {
      prompts.push(p);
      return JSON.stringify({ title: "제목", subhead: "부제", blocks: [{ type: "lead", text: "본문" }] });
    }),
    writeNewsDraft: async (d) => {
      written.push(d as never);
      articles.push({ slug: d.slug, tournamentId: d.tournamentId });
    },
    newSlug: (day) => `${day.replace(/-/g, "")}-${String(seq++).padStart(6, "0")}`,
    kstDay: () => DAY,
    stamp: () => "2027-01-01 12:00 KST",
    nowMs: () => NOW,
    logError: (m) => void errors.push(m),
    logInfo: () => {},
    loadPolicyLines: async () => [],
    loadActiveTournaments: async () =>
      Array.from({ length: n }, (_, i) => ({ id: `t${i}`, data: { status: "active", title: `무대 이름 ${i}번`, titleI18n: { en: `Stage number ${i}` }, hostUid: "op", tournamentDeadline: NOW + 86_400_000 * (i + 1), createdAt: NOW - 86_400_000 } })),
    loadRankingCaches: async () => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, data: { runsTotal: 20 + i, rankings: [row(1, `첫째${i}호`, `First${i}`), row(2, `둘째${i}호`), row(3, `셋째${i}호`), row(4, `넷째${i}호`)] } })),
    loadWeeklyArticles: async () => articles,
    ...over,
  };
  return { deps, written, prompts, articles, errors };
}

describe("재료 — 한 대회만", () => {
  const rankings = [3, 1, 4, 2].map((r) => ({ rank: r, contestantId: `c${r}`, name: `엔트리${r}`, crownScore: 400 - r, placementRate: 0.5, winRate: 0.2, shareRate: 0.6 }));
  const digest = buildWeeklyDigest({ tournamentId: "t1", title: "댄스 크루 48", rankings, asOf: "2027-01-01 12:00 KST" });
  it("상위 3 · 숫자 칸 없음 · 대회 id · 제목", () => {
    expect(digest).toMatchObject({ tournamentId: "t1", tournamentTitle: "댄스 크루 48", stats: [] });
    expect(digest.leaders.map((l) => l.rank)).toEqual([1, 2, 3]);
  });
  it("근거 글자 그대로 — 대회 제목 한 줄 + 선두 셋 · ACTIVE TOURNAMENTS 없음", () => {
    expect(evidenceLines(digest)).toBe(
      [
        "근거 데이터 (기준시각 2027-01-01 12:00 KST):",
        "  - 대회: 댄스 크루 48",
        "선두(차트 순위 · Crown Score · 순위점수율 · 우승율 · 선택율):",
        "  - 1위 엔트리1 Crown Score 399 · 순위점수율 50.0% · 우승율 20.0% · 선택율 60.0%",
        "  - 2위 엔트리2 Crown Score 398 · 순위점수율 50.0% · 우승율 20.0% · 선택율 60.0%",
        "  - 3위 엔트리3 Crown Score 397 · 순위점수율 50.0% · 우승율 20.0% · 선택율 60.0%",
      ].join("\n"),
    );
  });
  it("할 일 줄에 대회 제목 · 3층은 한 대회용", () => {
    expect(buildWeeklyPrompt({ title: "댄스 크루 48", digest })).toContain('[주간 차트] Tournament "댄스 크루 48"의 이번 주 차트로 기사를 쓴다.');
    const s = TIO_KIND_SKILLS.weekly;
    for (const must of ["한 Tournament", "여럿을 함께", "다른 Tournament와 견주지 않는다", "다른 Tournament의 엔트리", "infographic", "밀려났다 · 추락 · 몰락으로 이슈 삼지 않는다"]) expect(s).toContain(must);
    expect(s).not.toContain("Tournament들");
  });
});

describe("runWeeklyDrafts", () => {
  it("참여 없는 대회가 아주 많아 이름 목록이 상한에 닿아도 참여가 있는 대회의 제목과 1위는 남는다", async () => {
    const base = world(2);
    const real = await base.deps.loadActiveTournaments();
    const junk = Array.from({ length: 150 }, (_, i) => ({ id: `junk${i}`, data: { status: "active", title: `빈 대회 ${i}번`, hostUid: "x", tournamentDeadline: NOW + 86_400_000, createdAt: NOW } }));
    const w = world(2, { loadActiveTournaments: async () => [...junk, ...real] });
    expect((await runWeeklyDrafts(w.deps)).written).toHaveLength(2);
    const d0 = w.written.find((d) => d.tournamentId === "t0")!;
    expect(d0.draftSeed.foreign.titles).toContain("무대 이름 1번");
    expect(d0.draftSeed.foreign.names).toContain("첫째1호");
  });

  it("대회 3개 → 3건 · 건마다 그 대회만 · 다른 대회 제목과 1위는 재료와 지시문에 0", async () => {
    const w = world(3);
    const r = await runWeeklyDrafts(w.deps);
    expect(r).toEqual({ outcome: "done", written: ["t2", "t1", "t0"], exists: [], deferred: [], failed: [] });
    expect(w.written.map((d) => d.tournamentId).sort()).toEqual(["t0", "t1", "t2"]);
    for (const d of w.written) {
      const i = Number(d.tournamentId!.slice(1));
      expect(d).toMatchObject({ template: "weekly", origin: "cron_weekly", evidence: { stats: [], tournamentId: `t${i}` } });
      const prompt = w.prompts.find((p) => p.includes(`무대 이름 ${i}번`))!;
      for (const j of [0, 1, 2].filter((x) => x !== i)) {
        for (const text of [d.draftSeed.data, prompt]) for (const no of [`무대 이름 ${j}번`, `첫째${j}호`, `First${j}`]) expect(text).not.toContain(no);
        expect(d.draftSeed.foreign.titles).toContain(`무대 이름 ${j}번`);
        expect(d.draftSeed.foreign.titles).toContain(`Stage number ${j}`);
        expect(d.draftSeed.foreign.names).toEqual(expect.arrayContaining([`첫째${j}호`, `First${j}`]));
      }
      expect(d.draftSeed.data).not.toContain(`넷째${i}호`);
      expect(d.draftSeed.facts[0]).toContain(`무대 이름 ${i}번`);
    }
  });
  it("6개 → 2건 · 같은 날 다시 돌면 0건 · 다음 주엔 지난주에 없던 2건", async () => {
    const w = world(6);
    expect((await runWeeklyDrafts(w.deps)).written.sort()).toEqual(["t0", "t1"]);
    const again = await runWeeklyDrafts(w.deps);
    expect(again.written).toEqual([]);
    expect(again.exists.sort()).toEqual(["t0", "t1"]);
    const next = await runWeeklyDrafts({ ...w.deps, kstDay: () => "2027-01-08", nowMs: () => NOW + 1000 });
    expect(next.written.sort()).toEqual(["t2", "t3"]);
  });
  it("대상 0개 → 만들지 않는다 · AI 0번 · 문도 두드리지 않는다", async () => {
    const gate = vi.fn(async () => true);
    const w = world(0, { gate });
    expect((await runWeeklyDrafts(w.deps)).outcome).toBe("none");
    expect(w.deps.createMessage).not.toHaveBeenCalled();
    expect(gate).not.toHaveBeenCalled();
  });
  it("기사거리 끔 → 만들지 않는다", async () => {
    const w = world(2, { loadTopics: async () => ({ weekly: false }) as never });
    expect((await runWeeklyDrafts(w.deps)).outcome).toBe("topic-off");
    expect(w.written).toHaveLength(0);
  });
  it("한도 — 건마다 문을 두드리고(참여 많은 대회 먼저) 막힌 건만 미룬다", async () => {
    const asked: unknown[] = [];
    const w = world(3, { gate: async (item) => (asked.push(item), asked.length <= 2) });
    const r = await runWeeklyDrafts(w.deps);
    expect(asked).toEqual([2, 1, 0].map((i) => ({ kind: "weekly", tournamentId: `t${i}`, fans: 20 + i })));
    expect(r).toMatchObject({ written: ["t2", "t1"], deferred: ["t0"] });
  });
  it("한 건의 AI 답이 깨져도 나머지는 저장된다", async () => {
    const w = world(3);
    const ok = w.deps.createMessage;
    w.deps.createMessage = async (p) => (p.includes("무대 이름 1번") ? "깨진 답" : ok(p));
    const r = await runWeeklyDrafts(w.deps);
    expect(r).toMatchObject({ written: ["t2", "t0"], failed: ["t1"] });
    expect(w.errors).toHaveLength(1);
  });
  it("AI 가 다른 대회 1위를 쓰면 그 초안에 빨강", async () => {
    const w = world(2);
    w.deps.createMessage = async () => JSON.stringify({ title: "첫째0호의 한 주", subhead: "부제", blocks: [{ type: "lead", text: "본문" }] });
    await runWeeklyDrafts(w.deps);
    const warn = (tid: string) => w.written.find((d) => d.tournamentId === tid)!.checkWarnings.filter((x) => x.rule === "other_tournament").map((x) => x.match);
    expect(warn("t0")).toEqual([]);
    expect(warn("t1")).toEqual(["첫째0호"]);
  });
});

describe("runQueuedWeekly — 대기 줄에서 한 대회", () => {
  const queuedAt = NOW;
  it("그 대회 하나만 만든다", async () => {
    const w = world(6);
    expect(await runQueuedWeekly("t4", queuedAt, w.deps)).toBe("written");
    expect(w.written.map((d) => d.tournamentId)).toEqual(["t4"]);
    expect(w.written[0].draftSeed.data).toContain("무대 이름 4번");
  });
  it("그 사이 마감 · 숨김 · 없는 대회 → gone · AI 0번", async () => {
    const w = world(2, { nowMs: () => NOW + 86_400_000 * 1.5 });
    expect(await runQueuedWeekly("t0", queuedAt, w.deps)).toBe("gone");
    expect(await runQueuedWeekly("없음", queuedAt, w.deps)).toBe("gone");
    expect(w.deps.createMessage).not.toHaveBeenCalled();
  });
  it("줄 선 날부터 그 대회 주간 초안이 이미 있으면 gone · 지난주 것은 상관없다", async () => {
    const w = world(2, { kstDay: () => "2027-01-02" });
    w.articles.push({ slug: "20270101-aaaaaa", tournamentId: "t0" }, { slug: "20261225-aaaaaa", tournamentId: "t1" });
    expect(await runQueuedWeekly("t0", queuedAt, w.deps)).toBe("gone");
    expect(await runQueuedWeekly("t1", queuedAt, w.deps)).toBe("written");
  });
  it("기사거리 끔 → gone · 자리 없음 → deferred", async () => {
    expect(await runQueuedWeekly("t0", queuedAt, world(1, { loadTopics: async () => ({ weekly: false }) as never }).deps)).toBe("gone");
    expect(await runQueuedWeekly("t0", queuedAt, world(1, { gate: async () => false }).deps)).toBe("deferred");
  });
});
