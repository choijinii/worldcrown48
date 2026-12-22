/**
 * NEWS-0a — 뉴스 초안 신호 셋(개막 · 결과 · 주간)이 시험 대회를 건너뛴다(통합 · 주입식 · AI 는 가짜).
 * 판정은 하나(lib/ops/e2eLeftovers isTestTournament — 빌드 때 _news 로 복사).
 */
import { describe, expect, it, vi } from "vitest";
import { runOpenDraft, runResultDraft, runWeeklyDraft, type NewsRunnerBase } from "../core/newsDraftRunners";

/** 가짜 AI — 초안 단계와 번역 단계(en · es)의 답 모양(newsTriggers.core.test 와 같은 흉내). */
function fakeAi(prompt: string): string {
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: `T-${l}`, subhead: `S-${l}`, body: [{ type: "lead", text: `l-${l}` }] });
  }
  return JSON.stringify({ title: "제목", subhead: "부제", blocks: [{ type: "lead", text: "본문" }] });
}

function base(): NewsRunnerBase & { written: { slug: string; tournamentId?: string; template: string }[] } {
  const written: { slug: string; tournamentId?: string; template: string }[] = [];
  return {
    written,
    createMessage: vi.fn(async (p: string) => fakeAi(p)),
    writeNewsDraft: vi.fn(async (d) => { written.push(d as never); }),
    newSlug: () => `20261127-${written.length.toString().padStart(6, "0")}`,
    kstDay: () => "2026-11-27",
    stamp: () => "2026-11-27 09:00 KST",
    nowMs: () => 0,
    logError: () => {},
    logInfo: () => {},
    loadPolicyLines: async () => [],
  };
}

const real = { status: "active", title: "K-pop의 전설이 될 최고의 무대!", category: "KPOP", hostUid: "89dvYo", totalContestants: 48 };

describe("runOpenDraft — 개막 초안", () => {
  it("진짜 대회 → 초안 1", async () => {
    const b = base();
    const r = await runOpenDraft("t1", real, { ...b, existingDraftKeys: async () => [] });
    expect(r).toBe("written");
    expect(b.written).toHaveLength(1);
    expect(b.written[0]).toMatchObject({ template: "open", tournamentId: "t1", status: "draft" });
  });
  it("시험 표식 대회 → 초안 0 · AI 도 부르지 않음", async () => {
    const b = base();
    const r = await runOpenDraft("t2", { ...real, e2e: true }, { ...b, existingDraftKeys: async () => [] });
    expect(r).toBe("test-tournament");
    expect(b.written).toHaveLength(0);
    expect(b.createMessage).not.toHaveBeenCalled();
  });
  it("표식이 늦게 붙는 Lab 시험(이름 머리 'E2E Tournament #') → 초안 0", async () => {
    const b = base();
    const r = await runOpenDraft("t3", { ...real, title: "E2E Tournament #45843040152.1.0" }, { ...b, existingDraftKeys: async () => [] });
    expect(r).toBe("test-tournament");
    expect(b.written).toHaveLength(0);
  });
  it("seed- 주인 → 초안 0", async () => {
    const b = base();
    expect(await runOpenDraft("t4", { ...real, hostUid: "seed-operator" }, { ...b, existingDraftKeys: async () => [] })).toBe("test-tournament");
  });
  it("이미 개막 초안이 있으면 만들지 않는다(지금과 같음)", async () => {
    const b = base();
    const r = await runOpenDraft("t1", real, { ...b, existingDraftKeys: async () => [{ origin: "event_open", tournamentId: "t1" }] });
    expect(r).toBe("exists");
    expect(b.written).toHaveLength(0);
  });
});

const cache = {
  rankings: [
    { rank: 1, contestantId: "c1", name: "방탄소년단", crownScore: 800, winRate: 0.5, shareRate: 0.3 },
    { rank: 2, contestantId: "c2", name: "세븐틴", crownScore: 500, winRate: 0.2, shareRate: 0.2 },
  ],
  runsTotal: 12,
};

describe("runResultDraft — 결과 초안", () => {
  const deps = (t: Record<string, unknown> | undefined) => ({
    existingDraftKeys: async () => [],
    loadTournament: async () => t,
    loadRankingCache: async () => cache,
  });
  it("진짜 대회 → 초안 1", async () => {
    const b = base();
    expect(await runResultDraft("t1", { ...b, ...deps(real) })).toBe("written");
    expect(b.written[0]).toMatchObject({ template: "result", tournamentId: "t1" });
  });
  it("시험 대회 · 이름 머리 시험 → 초안 0 · AI 안 부름", async () => {
    for (const t of [{ ...real, e2e: true }, { ...real, title: "E2E Tournament #1.1.0" }]) {
      const b = base();
      expect(await runResultDraft("t2", { ...b, ...deps(t) })).toBe("test-tournament");
      expect(b.written).toHaveLength(0);
      expect(b.createMessage).not.toHaveBeenCalled();
    }
  });
  it("대회 문서가 없으면 만들지 않는다", async () => {
    const b = base();
    expect(await runResultDraft("gone", { ...b, ...deps(undefined) })).toBe("no-evidence");
  });
});

describe("runWeeklyDraft — 주간 초안", () => {
  const caches = [
    { id: "real1", data: cache },
    { id: "test1", data: cache },
    { id: "lab1", data: cache },
    { id: "gone1", data: cache },
  ];
  const tournaments = new Map<string, Record<string, unknown> | undefined>([
    ["real1", real],
    ["test1", { ...real, e2e: true }],
    ["lab1", { ...real, title: "E2E Tournament #9.1.0" }],
  ]);
  it("시험 대회 · 문서 없는 대회의 순위 기록은 빼고 진짜 대회만으로 쓴다", async () => {
    const b = base();
    const prompts: string[] = [];
    b.createMessage = vi.fn(async (p: string) => { prompts.push(p); return fakeAi(p); });
    const r = await runWeeklyDraft({
      ...b,
      weeklyDraftExistsToday: async () => false,
      loadRankingCaches: async () => caches,
      loadTournaments: async () => tournaments,
    });
    expect(r).toEqual({ outcome: "written", tournaments: 1 });
    // NEWS-2 — 이름은 순위 기록의 대회 id 가 아니라 대회 문서 제목
    expect(prompts[0]).toContain(`[${real.title}]`);
    expect(b.written[0]).toMatchObject({ template: "weekly" });
    expect(prompts[0]).not.toContain("test1");
    expect(prompts[0]).not.toContain("lab1");
  });
  it("오늘 주간 초안이 이미 있으면 만들지 않는다(지금과 같음)", async () => {
    const b = base();
    const r = await runWeeklyDraft({ ...b, weeklyDraftExistsToday: async () => true, loadRankingCaches: async () => caches, loadTournaments: async () => tournaments });
    expect(r.outcome).toBe("exists");
  });
});

// ── NEWS-1 · 다섯 층 + 생성 뒤 검사(통합 · 주입식 · AI 가짜) ─────────────────────────────
import { TIO_FACT_SHEET, TIO_KIND_SKILLS, TIO_STYLE_SKILL } from "../core/tioKnowledge";

const POLICY = [
  { text: "[방침] 모든 기사에 쓰는 줄", reason: "공통", addedAt: "2026-11-27" },
  { text: "[방침] 주간에만", reason: "주간", addedAt: "2026-11-27", kinds: ["weekly" as const] },
  { text: "[방침] 개막에만", reason: "개막", addedAt: "2026-11-27", kinds: ["open" as const] },
];

/** 틀린 가짜 응답 — 「16경기」 · 「애정 전쟁」 · 「투표」. 번역 단계는 en · es 에도 틀린 낱말을 넣는다. */
function wrongAi(prompt: string): string {
  if (/번역/.test(prompt) && /\((en|es)\)/.test(prompt)) {
    const l = prompt.includes("(en)") ? "en" : "es";
    return JSON.stringify({ title: l === "en" ? "A love war" : "Una guerra", subhead: "", body: [{ type: "lead", text: "fans" }] });
  }
  return JSON.stringify({
    title: "48개 팀의 애정 전쟁 시작",
    subhead: "팬들의 투표가 몰린다",
    blocks: [{ type: "lead", text: "첫 라운드는 48개 팀이 16경기로 나뉘어 맞붙는다." }],
  });
}

function withPolicy(ai = fakeAi) {
  const b = base();
  const prompts: string[] = [];
  b.createMessage = vi.fn(async (p: string) => {
    prompts.push(p);
    return ai(p);
  });
  b.loadPolicyLines = async () => POLICY;
  return { b, prompts };
}

function expectLayers(prompt: string, kind: "open" | "result" | "weekly") {
  expect(prompt.startsWith(TIO_FACT_SHEET)).toBe(true);
  expect(prompt).toContain(TIO_STYLE_SKILL);
  expect(prompt).toContain(TIO_KIND_SKILLS[kind]);
  expect(prompt).toContain("[방침] 모든 기사에 쓰는 줄");
  for (const other of ["open", "result", "weekly"] as const) {
    if (other !== kind) expect(prompt).not.toContain(TIO_KIND_SKILLS[other]);
  }
}

describe("NEWS-1 — 신호 셋의 지시문에 1~4층", () => {
  it("개막 — 사실표 · 문체 · 개막 장 · 개막 방침 줄(주간 줄은 없음)", async () => {
    const { b, prompts } = withPolicy();
    await runOpenDraft("t1", real, { ...b, existingDraftKeys: async () => [] });
    expectLayers(prompts[0], "open");
    expect(prompts[0]).toContain("[방침] 개막에만");
    expect(prompts[0]).not.toContain("[방침] 주간에만");
  });

  it("결과 — 결과 장 · 공통 방침 줄만", async () => {
    const { b, prompts } = withPolicy();
    await runResultDraft("t1", { ...b, existingDraftKeys: async () => [], loadTournament: async () => real, loadRankingCache: async () => cache });
    expectLayers(prompts[0], "result");
    expect(prompts[0]).not.toContain("[방침] 개막에만");
  });

  it("주간 — 주간 장 · 주간 방침 줄", async () => {
    const { b, prompts } = withPolicy();
    await runWeeklyDraft({
      ...b,
      weeklyDraftExistsToday: async () => false,
      loadRankingCaches: async () => [{ id: "t1", data: cache }],
      loadTournaments: async () => new Map([["t1", real]]),
    });
    expectLayers(prompts[0], "weekly");
    expect(prompts[0]).toContain("[방침] 주간에만");
  });

  it("편집 방침 읽기가 실패해도 초안은 나온다(방침 칸 없이)", async () => {
    const { b, prompts } = withPolicy();
    b.loadPolicyLines = async () => {
      throw new Error("firestore down");
    };
    expect(await runOpenDraft("t1", real, { ...b, existingDraftKeys: async () => [] })).toBe("written");
    expect(prompts[0]).not.toContain("TIOZ 편집 방침");
  });
});

describe("NEWS-1 — 생성 뒤 검사(checkWarnings · 발행을 막지 않음)", () => {
  it("틀린 응답 → 초안은 저장 · status draft · 「16경기」 「전쟁」 「투표」 셋 다 경고", async () => {
    const { b } = withPolicy(wrongAi);
    await runOpenDraft("t1", real, { ...b, existingDraftKeys: async () => [] });
    expect(b.written).toHaveLength(1);
    const d = b.written[0] as unknown as { status: string; checkWarnings: { rule: string; lang: string; field: string; match: string }[] };
    expect(d.status).toBe("draft");
    // NEWS-2 결정 J — 처음부터 잠김 · 검사한 글 사본
    expect((d as unknown as { checkBlocked: boolean }).checkBlocked).toBe(true);
    expect((d as unknown as { checkedText: { title: { ko: string } } }).checkedText.title.ko).toBe("48개 팀의 애정 전쟁 시작");
    const pairs = d.checkWarnings.map((w) => `${w.rule}:${w.lang}:${w.field}:${w.match}`);
    expect(pairs).toEqual(
      expect.arrayContaining([
        "forbidden_word:ko:title:전쟁",
        "forbidden_word:ko:subhead:투표",
      ]),
    );
    // NEWS-10(D-168) — 초안은 한국어만: 영어 · 스페인어 판이 비어 그 판 경고가 없다(번역 · 세 판 검사는 [발행] 때).
    expect(d.checkWarnings.every((w) => w.lang === "ko")).toBe(true);
    expect((d as unknown as { title: Record<string, string> }).title).toMatchObject({ en: "", es: "" });
    expect(d.checkWarnings.some((w) => w.rule === "wrong_number" && w.lang === "ko" && w.match.includes("16"))).toBe(true);
  });

  it("맞는 응답 → checkWarnings 빈 칸", async () => {
    const { b } = withPolicy();
    await runOpenDraft("t1", real, { ...b, existingDraftKeys: async () => [] });
    expect((b.written[0] as unknown as { checkWarnings: unknown[] }).checkWarnings).toEqual([]);
    expect((b.written[0] as unknown as { checkBlocked: boolean }).checkBlocked).toBe(false);
  });
});

// ── NEWS-2 · 결정(주간 대회 세기) — 숨김 · 시험 · 없는 대회 빼기 · 진행 중인 대회 수 = 공개된 진행 중 대회만 ──
import { selectWeeklyCaches } from "../core/newsDraftRunners";

const rows = (name: string) => ({ rankings: [{ rank: 1, contestantId: "c", name, crownScore: 500, winRate: 0.2, shareRate: 0.3 }], runsTotal: 20 });
const weeklyAll = [
  { id: "live", data: rows("진행 중 1위") },
  { id: "ended", data: rows("마감 1위") },
  { id: "hidden", data: rows("숨김 1위") },
  { id: "seed", data: rows("시드 1위") },
  { id: "e2e", data: rows("시험 1위") },
  { id: "gone", data: rows("없는 대회 1위") },
];
const weeklyDocs = new Map<string, Record<string, unknown> | undefined>([
  ["live", { ...real, status: "active", title: "진행 중 대회" }],
  ["ended", { ...real, status: "ended", title: "마감 대회" }],
  ["hidden", { ...real, status: "hidden", title: "숨김 대회" }],
  ["seed", { ...real, status: "active", hostUid: "seed-operator", title: "Admin Preview" }],
  ["e2e", { ...real, status: "active", e2e: true, title: "시험" }],
  ["gone", undefined],
]);

describe("selectWeeklyCaches — 자동 · 손 두 길이 같은 기준", () => {
  it("숨김 · 시험 · 없는 대회는 뺀다 · 진행 중인 대회 수는 공개된 진행 중 대회만 · 이름은 대회 제목", () => {
    const r = selectWeeklyCaches(weeklyAll, weeklyDocs);
    expect(r.caches.map((c) => c.tournamentId)).toEqual(["live", "ended"]);
    expect(r.caches.map((c) => c.title)).toEqual(["진행 중 대회", "마감 대회"]);
    expect(r.activeCount).toBe(1);
  });

  it("주간 신호 — 근거 칸 ACTIVE TOURNAMENTS = 1 · 지시문에 숨김 · 시험 대회 선두 없음", async () => {
    const { b, prompts } = withPolicy();
    await runWeeklyDraft({
      ...b,
      weeklyDraftExistsToday: async () => false,
      loadRankingCaches: async () => weeklyAll,
      loadTournaments: async () => weeklyDocs,
    });
    expect(prompts[0]).toContain("ACTIVE TOURNAMENTS: 1");
    for (const no of ["숨김 1위", "시드 1위", "시험 1위", "없는 대회 1위"]) expect(prompts[0]).not.toContain(no);
    expect(prompts[0]).toContain("진행 중 1위");
  });
});

// ── NEWS-3 PR 3a · 결정 P — 차트 발표 뒤: 마감 결과 초안 · 중간 기사(장기 1위 · 1위 독주) ───────────
import { runAfterChart } from "../core/newsDraftRunners";
import { INTERIM_DEFAULTS, type ArchiveGenLike } from "../core/newsAfterChartCore";

const H = 3_600_000;
const NOW = Date.parse("2026-12-26T12:15:00Z");
const g = (leader: string, s1: number, s2: number): ArchiveGenLike => ({
  runsTotal: 30,
  rows: [
    { rank: 1, contestantId: leader, name: leader === "c1" ? "방탄소년단" : leader, crownScore: s1 },
    { rank: 2, contestantId: "c2", name: "세븐틴", crownScore: s2 },
  ],
});

function afterChartDeps(opts: {
  tournaments: { id: string; data: Record<string, unknown> }[];
  cacheAt?: number;
  gens?: ArchiveGenLike[];
}) {
  const b = base();
  const prompts: string[] = [];
  b.createMessage = vi.fn(async (p: string) => {
    prompts.push(p);
    return fakeAi(p);
  });
  b.nowMs = () => NOW;
  const written = b.written as unknown as { origin: string; tournamentId?: string; template: string }[];
  return {
    b,
    prompts,
    written,
    deps: {
      ...b,
      loadCandidates: async () => opts.tournaments,
      loadRankingCache: async () => ({ ...cache, runsTotal: 30, generatedAtMs: opts.cacheAt ?? NOW - 15 * 60_000 }),
      loadArchiveGens: async () => opts.gens ?? [],
      existingDraftKeys: async (tid: string) => written.filter((w) => w.tournamentId === tid).map((w) => ({ origin: w.origin, tournamentId: w.tournamentId })),
      loadInterimSettings: async () => ({ ...INTERIM_DEFAULTS }),
    },
  };
}

const closed = { ...real, status: "active", tournamentDeadline: NOW - 3 * H };
const open = { ...real, status: "active", tournamentDeadline: NOW + 10 * 24 * H };

describe("runAfterChart — 마감 결과 초안(결정 P)", () => {
  it("마감 지난 공개 대회 → 결과 초안 1건(origin event_deadline · template result) · 두 번 돌려도 1건", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: closed }] });
    await runAfterChart(x.deps);
    await runAfterChart(x.deps);
    expect(x.written.filter((w) => w.origin === "event_deadline")).toHaveLength(1);
    expect(x.written[0]).toMatchObject({ template: "result", tournamentId: "t1", status: "draft" });
    expect(x.prompts[0]).toContain("[3층 · 마감과 최종 크라운]");
  });
  it("첫 완주 때 만든 옛 결과 초안(event_champion)이 있어도 마감 결과는 따로 만든다", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: closed }] });
    x.written.push({ origin: "event_champion", tournamentId: "t1", template: "result" });
    await runAfterChart(x.deps);
    expect(x.written.filter((w) => w.origin === "event_deadline")).toHaveLength(1);
  });
  it("시험 · 숨김 · 마감 뒤 발표 전 → 0건", async () => {
    for (const data of [{ ...closed, e2e: true }, { ...closed, status: "hidden" }]) {
      const x = afterChartDeps({ tournaments: [{ id: "t1", data }] });
      await runAfterChart(x.deps);
      expect(x.written).toHaveLength(0);
    }
    const y = afterChartDeps({ tournaments: [{ id: "t1", data: closed }], cacheAt: NOW - 4 * H });
    await runAfterChart(y.deps);
    expect(y.written).toHaveLength(0);
  });
});

describe("runAfterChart — 중간 기사(장기 1위 · 1위 독주)", () => {
  it("14번 연속 1위 → 장기 1위 1건 · 13번 → 0건", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: open }], gens: Array(14).fill(g("c1", 520, 500)) });
    await runAfterChart(x.deps);
    expect(x.written.map((w) => w.origin)).toEqual(["event_streak"]);
    expect(x.written[0].template).toBe("streak");
    expect(x.prompts[0]).toContain("[3층 · 장기 1위]");
    expect(x.prompts[0]).toContain("14번 연속");
    const y = afterChartDeps({ tournaments: [{ id: "t1", data: open }], gens: Array(13).fill(g("c1", 520, 500)) });
    await runAfterChart(y.deps);
    expect(y.written).toHaveLength(0);
  });
  it("100점 이상 4번 연속 → 1위 독주 1건 · 99점 → 0건 · 대회당 한 번", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: open }], gens: Array(4).fill(g("c1", 600, 500)) });
    await runAfterChart(x.deps);
    await runAfterChart(x.deps);
    expect(x.written.map((w) => w.origin)).toEqual(["event_runaway"]);
    expect(x.prompts[0]).toContain("[3층 · 1위 독주]");
    const y = afterChartDeps({ tournaments: [{ id: "t1", data: open }], gens: Array(4).fill(g("c1", 599, 500)) });
    await runAfterChart(y.deps);
    expect(y.written).toHaveLength(0);
  });
  it("마감 지난 대회에는 중간 기사를 만들지 않는다 · 숨김 대회도", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: { ...open, status: "hidden" } }], gens: Array(14).fill(g("c1", 700, 500)) });
    await runAfterChart(x.deps);
    expect(x.written).toHaveLength(0);
  });
  it("새 초안에는 stats · matchups 블록이 없다(AI 가 보내도 뺀다)", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: closed }] });
    x.b.createMessage = vi.fn(async (p: string) =>
      /번역/.test(p) && /\((en|es)\)/.test(p)
        ? JSON.stringify({ title: "T", subhead: "S", body: [{ type: "lead", text: "l" }] })
        : JSON.stringify({ title: "제목", subhead: "부제", blocks: [{ type: "lead", text: "본문" }, { type: "stats", items: [{ n: "48", l: "CONTESTANTS" }] }, { type: "matchups", pairs: [{ left: { group: "A", title: "a" }, right: { group: "B", title: "b" } }], note: "n" }] }),
    );
    await runAfterChart({ ...x.deps, createMessage: x.b.createMessage });
    const d = x.written[0] as unknown as { body: Record<string, { type: string }[]> };
    expect(d.body.ko.map((b) => b.type)).toEqual(["lead"]);
    // NEWS-10 — 영어 · 스페인어는 빈 본문 · 번역 호출 없음
    expect(d.body.en).toEqual([]);
    expect(d.body.es).toEqual([]);
    expect(x.b.createMessage.mock.calls.filter(([p]: [string]) => /\((en|es)\)/.test(p))).toHaveLength(0);
  });
});

// ── NEWS-3 PR 3b · 결정 S — 꺼진 기사거리는 자동 초안을 만들지 않는다 ─────────────────────
import { TOPIC_DEFAULTS } from "../core/newsSettingsCore";

describe("기사거리 켬 · 끔", () => {
  it("개막 꺼짐 → 개막 초안 0 · AI 도 부르지 않음", async () => {
    const b = base();
    const r = await runOpenDraft("t1", real, { ...b, existingDraftKeys: async () => [], loadTopics: async () => ({ ...TOPIC_DEFAULTS, open: false }) });
    expect(r).toBe("topic-off");
    expect(b.written).toHaveLength(0);
    expect(b.createMessage).not.toHaveBeenCalled();
  });
  it("주간 꺼짐 → 주간 초안 0", async () => {
    const b = base();
    const r = await runWeeklyDraft({ ...b, weeklyDraftExistsToday: async () => false, loadRankingCaches: async () => [], loadTournaments: async () => new Map(), loadTopics: async () => ({ ...TOPIC_DEFAULTS, weekly: false }) });
    expect(r.outcome).toBe("topic-off");
    expect(b.written).toHaveLength(0);
  });
  it("마감 결과 꺼짐 · 장기 1위 꺼짐 → 그 종류만 0", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: closed }, { id: "t2", data: open }], gens: Array(14).fill(g("c1", 700, 500)) });
    await runAfterChart({ ...x.deps, loadTopics: async () => ({ ...TOPIC_DEFAULTS, result: false, streak: false }) });
    expect(x.written.map((w) => w.origin)).toEqual(["event_runaway"]);
  });
});

// ── NEWS-4 PR 4a(원장 D-137) — 하루 10건의 문(gate) · 처음 재료(draftSeed) · 차트 뒤 묶음의 가치 순서 ───────────
import type { AutoQueueItem } from "../core/newsAutoQuota";

describe("자동 초안의 문 — 자리가 없으면 AI 를 부르지 않고 미룬다", () => {
  const closedGate = () => {
    const asked: AutoQueueItem[] = [];
    return { asked, gate: async (item: AutoQueueItem) => { asked.push(item); return false; } };
  };
  it("개막 — deferred · AI 0번 · 문에 { kind open · 대회 }", async () => {
    const b = base();
    const g = closedGate();
    expect(await runOpenDraft("t1", real, { ...b, gate: g.gate, existingDraftKeys: async () => [] })).toBe("deferred");
    expect(b.createMessage).not.toHaveBeenCalled();
    expect(b.written).toHaveLength(0);
    expect(g.asked).toEqual([{ kind: "open", tournamentId: "t1", fans: 0 }]);
  });
  it("결과 — deferred · 문에 참여 횟수(fans)", async () => {
    const b = base();
    const g = closedGate();
    const r = await runResultDraft("t1", { ...b, gate: g.gate, existingDraftKeys: async () => [], loadTournament: async () => real, loadRankingCache: async () => cache });
    expect(r).toBe("deferred");
    expect(b.createMessage).not.toHaveBeenCalled();
    expect(g.asked).toEqual([{ kind: "result", tournamentId: "t1", fans: 12 }]);
  });
  it("주간 — deferred", async () => {
    const b = base();
    const g = closedGate();
    const r = await runWeeklyDraft({ ...b, gate: g.gate, weeklyDraftExistsToday: async () => false, loadRankingCaches: async () => [], loadTournaments: async () => new Map() });
    expect(r.outcome).toBe("deferred");
    expect(b.createMessage).not.toHaveBeenCalled();
    expect(g.asked).toEqual([{ kind: "weekly" }]);
  });
  it("이미 있는 초안 · 시험 대회는 문을 두드리지 않는다(자리를 쓰지 않는다)", async () => {
    const b = base();
    const g = closedGate();
    await runOpenDraft("t1", real, { ...b, gate: g.gate, existingDraftKeys: async () => [{ origin: "event_open", tournamentId: "t1" }] });
    await runOpenDraft("t2", { ...real, e2e: true }, { ...b, gate: g.gate, existingDraftKeys: async () => [] });
    expect(g.asked).toEqual([]);
  });
  it("문이 열려 있으면 지금처럼 만든다 · 초안에 처음 재료(draftSeed)가 남는다", async () => {
    const b = base();
    expect(await runOpenDraft("t1", real, { ...b, gate: async () => true, existingDraftKeys: async () => [] })).toBe("written");
    const seed = (b.written[0] as unknown as { draftSeed?: { kind: string; data: string } }).draftSeed;
    expect(seed?.kind).toBe("open");
    expect(seed?.data).toContain("근거 데이터");
  });
});

describe("runAfterChart — 한 번에 여러 대회를 볼 때 가치 순서대로 문을 두드린다", () => {
  it("결과(참여 많은 대회 먼저) → 장기 1위 · 문이 닫히면 미룬 것으로 센다", async () => {
    const x = afterChartDeps({
      tournaments: [
        { id: "mid", data: open },
        { id: "end-small", data: closed },
        { id: "end-big", data: closed },
      ],
      gens: Array(14).fill(g("c1", 520, 500)),
    });
    const runs: Record<string, number> = { mid: 30, "end-small": 20, "end-big": 900 };
    x.deps.loadRankingCache = async (tid: string) => ({ ...cache, runsTotal: runs[tid], generatedAtMs: NOW - 15 * 60_000 });
    const asked: string[] = [];
    let left = 2;
    const out = await runAfterChart({
      ...x.deps,
      gate: async (item: AutoQueueItem) => {
        asked.push(`${item.kind}:${item.tournamentId}`);
        return left-- > 0;
      },
    });
    expect(asked).toEqual(["result:end-big", "result:end-small", "streak:mid"]);
    expect(x.written.map((w) => `${w.origin}:${w.tournamentId}`)).toEqual(["event_deadline:end-big", "event_deadline:end-small"]);
    expect(out.deferred).toEqual(["streak:mid"]);
  });
});

// ── TIOZ-CHECK-1(2026-12-22) — 노랑 검사가 맞대 볼 사실 줄이 초안 재료(draftSeed.facts)에 남는다 ──────────
describe("TIOZ-CHECK-1 — draftSeed.facts", () => {
  const facts = (w: unknown) => ((w as { draftSeed?: { facts?: string[] } }).draftSeed?.facts ?? []);
  const named = { titleI18n: { ko: "K-pop의 전설이 될 최고의 무대!", en: "The Legendary K-pop Stage", es: "El escenario legendario del K-pop" } };
  it("장기 1위 — 대회 공식 이름 세 언어 · 마감일 · 14번 = 7일", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: { ...open, ...named } }], gens: Array(14).fill(g("c1", 520, 500)) });
    await runAfterChart(x.deps);
    const f = facts(x.written[0]);
    expect(f[0]).toBe('대회 공식 이름: 한국어 "K-pop의 전설이 될 최고의 무대!" · 영어 "The Legendary K-pop Stage" · 스페인어 "El escenario legendario del K-pop"');
    expect(f[1]).toMatch(/^대회 마감일\(KST\): 2027-01-0[45]$/);
    // 읽어 온 차트 사진 14장 모두 1위 — 그보다 앞 기록이 없어 실제 연속은 더 길 수 있다 → "이상"
    expect(f[2]).toContain('장기 1위: "방탄소년단" — 차트 발표 14번 이상 연속 1위 = 7일 이상');
  });
  it("장기 1위 — 15번째 사진은 다른 1위 → 정확히 14번 = 7일 · 사진은 상한보다 한 장 더 읽는다", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: open }], gens: [...Array(14).fill(g("c1", 520, 500)), g("c2", 520, 500)] });
    const asked: number[] = [];
    const load = x.deps.loadArchiveGens;
    x.deps.loadArchiveGens = async (tid: string, n: number) => (asked.push(n), load(tid, n));
    await runAfterChart(x.deps);
    expect(asked).toEqual([15]);
    expect(facts(x.written[0])).toContain('장기 1위: "방탄소년단" — 차트 발표 14번 연속 1위 = 7일(차트는 하루 2번 발표한다 · 발표 횟수는 주 · 달이 아니다)');
  });
  it("1위 독주 — 연속 횟수 · 날 · 지금 차이(상한보다 짧은 연속은 그대로)", async () => {
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: open }], gens: [...Array(4).fill(g("c1", 640, 500)), g("c2", 500, 499)] });
    await runAfterChart(x.deps);
    const w = x.written.find((d) => d.origin === "event_runaway");
    expect(facts(w)).toContain('1위 독주: "방탄소년단" — 2위와 Crown Score 100점 이상 차이를 차트 발표 4번 연속 = 2일 · 지금 차이 140점');
  });
  it("개막 · 결과 초안에도 대회 이름 줄", async () => {
    const b = base();
    await runOpenDraft("t1", { ...real, ...named }, { ...b, existingDraftKeys: async () => [] });
    expect(facts(b.written[0])[0]).toContain('영어 "The Legendary K-pop Stage"');
    const x = afterChartDeps({ tournaments: [{ id: "t1", data: { ...closed, ...named } }] });
    await runAfterChart(x.deps);
    const r = x.written.find((d) => d.origin === "event_deadline");
    expect(facts(r)[0]).toContain('스페인어 "El escenario legendario del K-pop"');
  });
});
