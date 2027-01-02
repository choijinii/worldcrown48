/**
 * newsDraftRunners — 뉴스 초안 신호 셋(개막 onTournamentOpened · 결과 onChampionForNews · 주간 scheduleWeeklyNews)의
 * 몸통. 바깥 일(Firestore 읽기 · 쓰기 · AI)은 모두 주입한다 — 트리거 파일은 얇은 어댑터만 남는다.
 *
 * NEWS-0a(대표 2026-11-26 · 11-27): 시험 대회는 개막 · 결과 · 주간 초안을 만들지 않는다. 판정은 하나 —
 * `isTestTournament`(lib/ops/e2eLeftovers.ts · 공개 목록 isPublicTournament 와 같은 기준 · 빌드 때 _news 로 복사).
 * Lab 시험(b1)은 발행 뒤에 표식을 달아 개막 순간엔 표식이 없다 → 이름 머리 "E2E Tournament #" 로 거른다(대표 확정 11-27).
 * AI 를 부르기 **전에** 거른다 — 비용이 새지 않게.
 */
import { isTestTournament } from "../_news/e2eLeftovers";
import type { ArticleDoc, ForeignNames } from "../_news/articleDoc";
import {
  buildOpenDigest,
  buildResultDigest,
  buildWeeklyDigest,
  nameGlossaryOf,
  withKoreanNames,
  type NewsDigest,
  rankingRowFromCache,
  runsTotalFromCache,
  type RankingRowLike,
} from "./newsDigestCore";
import { buildOpenPrompt, buildResultPrompt, buildRunawayPrompt, buildStreakPrompt, buildWeeklyPrompt, evidenceLines } from "./newsPrompts";
import { sortByValue, type AutoGate, type AutoQueueItem } from "./newsAutoQuota";
import { decideInterim, resultDue, type ArchiveGenLike, type InterimSettings } from "./newsAfterChartCore";
import { assembleLocalizedDraft } from "./newsDraftPipeline";
import { isPersonTournament } from "./newsPersonEntries";
import { newsDraftExists, type ExistingDraftKey } from "./newsDraftAssembly";
import type { KoPair } from "./koNames";
import type { KoEntry, KoName } from "./officialNames/koNameCore";
import type { NewsPolicyLine } from "./tioKnowledge";
import { TOPIC_DEFAULTS, type NewsTopics } from "./newsSettingsCore";
import { buildDraftFacts, tournamentNames } from "./newsFacts";
import { foreignNamesFor } from "./newsForeignNames";
import { lastWeeklyDays, pickWeekly, weeklyEligible, weeklyPool, type WeeklyTournament } from "./newsWeeklyPick";

type Doc = Record<string, unknown>;

export interface NewsRunnerBase {
  createMessage: (prompt: string) => Promise<string>;
  writeNewsDraft: (draft: Omit<ArticleDoc, "createdAt">) => Promise<void>;
  /** 새 기사 slug(그날 KST 날짜 + 임의 꼬리). */
  newSlug: (kstDay: string) => string;
  kstDay: () => string;
  /** 근거 줄의 시각 표시(kstStamp). */
  stamp: (ms: number) => string;
  nowMs: () => number;
  logError: (message: string, err?: unknown) => void;
  logInfo: (message: string) => void;
  /** NEWS-1 4층 — config/newsPolicy 의 줄. 읽기가 실패하면 빈 목록으로 초안을 계속 만든다. */
  loadPolicyLines: () => Promise<NewsPolicyLine[]>;
  /** NEWS-3 결정 S — 기사거리 켬 · 끔(config/newsTopics). 없거나 읽기 실패면 모두 켬. */
  loadTopics?: () => Promise<NewsTopics>;
  /**
   * NEWS-4 PR 4a(원장 D-137) — 하루 자동 초안 한도의 문. AI 를 부르기 바로 전에 두드린다(이미 있는 초안 · 시험 대회 ·
   * 꺼진 기사거리는 두드리지 않는다 — 자리를 쓰지 않게). false 면 만들지 않고 "deferred"(문이 대기 줄에 적어 둔다).
   * 없으면 늘 만든다(옛 동작 · 시험).
   */
  gate?: AutoGate;
  /** NEWS-15 가 — 선두 엔트리의 한글 공식 이름(newsKoNames). 없거나 실패하면 이름 그대로 · 확인 안 됨. */
  koNames?: (tournamentId: string, entries: KoEntry[]) => Promise<KoName[]>;
  /** NEWS-15 가 — 개막 기사의 이름표(그 대회 엔트리 중 한글 · 영어 이름이 둘 다 있는 것 · 검색하지 않는다). */
  openNames?: (tournamentId: string) => Promise<KoPair[]>;
  /** NEWS-15 나 — 크라운 카드 언급 잠금. 없으면 잠김. */
  loadCrownLocked?: () => Promise<boolean>;
}

/** 재료의 이름을 한글로 · 이름표 · 잠금 — 결과 · 주간 · 장기 1위 · 독주가 함께 쓴다. */
async function koreanDraftArgs(tournamentId: string, raw: NewsDigest, title: string, deps: NewsRunnerBase) {
  let rows: KoName[] = [];
  if (deps.koNames && raw.leaders.length > 0) {
    try {
      rows = await deps.koNames(tournamentId, raw.leaders.map((l) => ({ id: l.contestantId, name: l.name, nameEn: l.nameEn })));
    } catch (e) {
      deps.logError("korean names failed — drafting with names as they are", e);
    }
  }
  const { digest, missing } = withKoreanNames(raw, rows);
  return { digest, extra: { names: nameGlossaryOf(digest), koMissing: missing, keepText: [title], crownLocked: await crownLockedOf(deps) } };
}

async function crownLockedOf(deps: NewsRunnerBase): Promise<boolean> {
  return deps.loadCrownLocked ? deps.loadCrownLocked().catch(() => true) : true;
}

async function pass(deps: NewsRunnerBase, item: AutoQueueItem): Promise<boolean> {
  return deps.gate ? deps.gate(item) : true;
}

async function topicsOf(deps: NewsRunnerBase): Promise<NewsTopics> {
  if (!deps.loadTopics) return TOPIC_DEFAULTS;
  try {
    return await deps.loadTopics();
  } catch (e) {
    deps.logError("news topics read failed — all topics on", e);
    return TOPIC_DEFAULTS;
  }
}

async function policyOf(deps: NewsRunnerBase): Promise<NewsPolicyLine[]> {
  try {
    return await deps.loadPolicyLines();
  } catch (e) {
    deps.logError("news policy read failed — drafting without policy lines", e);
    return [];
  }
}

function rankingsOf(data: Doc | undefined): RankingRowLike[] {
  const rows = (data?.rankings ?? []) as Array<Record<string, unknown>>;
  // 행 읽기는 한 곳(rankingRowFromCache) — 공식 영어 이름(nameI18n.en)까지 읽는다.
  return rows.map(rankingRowFromCache);
}

const toMs = (v: unknown): number | null =>
  typeof v === "number" ? v : ((v as { toMillis?: () => number } | null)?.toMillis?.() ?? null);

export type OpenOutcome = "test-tournament" | "exists" | "written" | "topic-off" | "deferred";

/** 개막 초안 — 대회가 'active' 로 만들어진 순간. */
export async function runOpenDraft(
  tournamentId: string,
  data: Doc,
  deps: NewsRunnerBase & { existingDraftKeys: (tid: string) => Promise<ExistingDraftKey[]> },
): Promise<OpenOutcome> {
  if (isTestTournament(data)) return "test-tournament";
  if (!(await topicsOf(deps)).open) return "topic-off";
  // 멱등 — 대회 하나에 개막 초안 하나(origin + tournamentId).
  if (newsDraftExists(await deps.existingDraftKeys(tournamentId), "event_open", tournamentId)) return "exists";

  const meta = {
    id: tournamentId,
    title: String(data.title ?? ""),
    category: String(data.category ?? ""),
    totalContestants: Number(data.totalContestants ?? 48),
    deadlineMs: toMs(data.tournamentDeadline),
  };
  if (!(await pass(deps, { kind: "open", tournamentId, fans: 0 }))) return "deferred";
  const personEntries = isPersonTournament(data);
  const digest = buildOpenDigest(meta, deps.stamp(deps.nowMs()));
  let names: KoPair[] = [];
  try {
    names = (await deps.openNames?.(tournamentId)) ?? [];
  } catch (e) {
    deps.logError("open names failed — drafting without the name list", e);
  }
  const prompt = buildOpenPrompt({ title: meta.title, category: meta.category, digest, policyLines: await policyOf(deps), personEntries });
  const draft = await assembleLocalizedDraft(
    {
      slug: deps.newSlug(deps.kstDay()),
      template: "open",
      origin: "event_open",
      sourceLang: "ko",
      prompt,
      evidence: { asOf: digest.asOf, stats: digest.stats, tournamentId },
      tournamentId,
      names,
      keepText: [meta.title],
      crownLocked: await crownLockedOf(deps),
      personEntries,
      seed: { kind: "open", data: evidenceLines(digest), facts: buildDraftFacts({ tournament: { ...data, deadlineMs: meta.deadlineMs } }) },
    },
    { createMessage: deps.createMessage, logError: deps.logError },
  );
  await deps.writeNewsDraft(draft);
  deps.logInfo(`onTournamentOpened: open draft ${draft.slug} for ${tournamentId}`);
  return "written";
}

export type ResultOutcome = "exists" | "no-evidence" | "test-tournament" | "written" | "deferred";

/**
 * 결과 초안(마감과 최종 크라운) — NEWS-3 결정 P: 대회 마감 뒤 첫 차트 발표 뒤 한 번(runAfterChart 가 부른다).
 * 옛 길(첫 완주 roundProgress false→true · onChampionForNews)은 없앴다. origin = event_deadline.
 */
export async function runResultDraft(
  tournamentId: string,
  deps: NewsRunnerBase & {
    existingDraftKeys: (tid: string) => Promise<ExistingDraftKey[]>;
    loadTournament: (tid: string) => Promise<Doc | undefined>;
    loadRankingCache: (tid: string) => Promise<Doc | undefined>;
  },
): Promise<ResultOutcome> {
  if (newsDraftExists(await deps.existingDraftKeys(tournamentId), "event_deadline", tournamentId)) return "exists";
  const [t, cacheData] = await Promise.all([deps.loadTournament(tournamentId), deps.loadRankingCache(tournamentId)]);
  if (t && isTestTournament(t)) return "test-tournament";
  const rankings = rankingsOf(cacheData);
  // evidence 0건 (아직 집계 없음 · 대회 문서 없음) → 결과 기사 무의미, 조용히 skip.
  if (!t || rankings.length === 0) {
    deps.logInfo(`onChampionForNews: no evidence yet for ${tournamentId} — skip`);
    return "no-evidence";
  }

  const meta = {
    id: tournamentId,
    title: String(t.title ?? ""),
    category: String(t.category ?? ""),
    totalContestants: Number(t.totalContestants ?? 48),
  };
  const personEntries = isPersonTournament(t);
  const championId = rankings[0]?.contestantId;
  // 대회 전체 참여 횟수 — AI 재료 줄에만(기사 숫자 허용 목록 · 2026-11-25).
  const runsTotal = runsTotalFromCache(cacheData);
  if (!(await pass(deps, { kind: "result", tournamentId, fans: runsTotal ?? 0 }))) return "deferred";
  const { digest, extra } = await koreanDraftArgs(tournamentId, buildResultDigest({ meta, rankings, championId, asOf: deps.stamp(deps.nowMs()), runsTotal }), meta.title, deps);
  const prompt = buildResultPrompt({
    title: meta.title,
    championName: digest.leaders[0]?.name ?? "",
    digest,
    policyLines: await policyOf(deps),
    personEntries,
  });
  const draft = await assembleLocalizedDraft(
    {
      slug: deps.newSlug(deps.kstDay()),
      template: "result",
      origin: "event_deadline",
      sourceLang: "ko",
      prompt,
      evidence: { asOf: digest.asOf, stats: digest.stats, tournamentId },
      tournamentId,
      ...extra,
      personEntries,
      seed: { kind: "result", data: evidenceLines(digest), facts: buildDraftFacts({ tournament: { ...t, deadlineMs: toMs(t.tournamentDeadline) } }) },
    },
    { createMessage: deps.createMessage, logError: deps.logError },
  );
  await deps.writeNewsDraft(draft);
  deps.logInfo(`onChampionForNews: result draft ${draft.slug} for ${tournamentId}`);
  return "written";
}

export interface WeeklyDeps extends NewsRunnerBase {
  /** status 가 active 인 대회 모두(숨김은 여기서 빠진다 · 시험 · 마감은 newsWeeklyPick 이 거른다). */
  loadActiveTournaments: () => Promise<{ id: string; data: Doc }[]>;
  loadRankingCaches: () => Promise<{ id: string; data: Doc }[]>;
  /** 주간 기사 모두의 slug(앞 8자리 = 날짜) · 대회 id — 돌아가는 순서와 "이 대회의 초안이 이미 있나"를 여기서 읽는다. */
  loadWeeklyArticles: () => Promise<{ slug: string; tournamentId?: string }[]>;
}

const titlesOf = (t: WeeklyTournament): string[] => {
  const n = tournamentNames(t.data);
  return [t.title, ...(n ? [n.ko, n.en, n.es] : [])];
};
/** 다른 대회 이름 검사의 목록(draftSeed.foreign) — 다른 진행 중 대회의 제목 · 차트 1위 이름. 참여가 아직 없는 차트는 모두 1위라 보지 않는다. */
function foreignOf(t: WeeklyTournament, pool: WeeklyTournament[]): ForeignNames {
  const names = (rows: RankingRowLike[]) => rows.flatMap((r) => [r.name, r.nameEn ?? ""]);
  return foreignNamesFor(
    { titles: titlesOf(t), names: names(t.rankings) },
    pool.filter((o) => o.id !== t.id).sort((a, b) => (b.runsTotal ?? 0) - (a.runsTotal ?? 0)).map((o) => ({ titles: titlesOf(o), names: (o.runsTotal ?? 0) > 0 ? names(o.rankings.filter((r) => r.rank === 1)) : [] })),
  );
}

async function writeWeekly(t: WeeklyTournament, pool: WeeklyTournament[], deps: WeeklyDeps): Promise<void> {
  const personEntries = isPersonTournament(t.data);
  const { digest, extra } = await koreanDraftArgs(t.id, buildWeeklyDigest({ tournamentId: t.id, title: t.title, rankings: t.rankings, asOf: deps.stamp(deps.nowMs()) }), t.title, deps);
  const prompt = buildWeeklyPrompt({ title: t.title, digest, policyLines: await policyOf(deps), personEntries });
  const draft = await assembleLocalizedDraft(
    {
      slug: deps.newSlug(deps.kstDay()),
      template: "weekly",
      origin: "cron_weekly",
      sourceLang: "ko",
      prompt,
      evidence: { asOf: digest.asOf, stats: digest.stats, tournamentId: t.id },
      tournamentId: t.id,
      ...extra,
      personEntries,
      seed: {
        kind: "weekly",
        data: evidenceLines(digest),
        facts: buildDraftFacts({ tournament: { ...t.data, deadlineMs: toMs(t.data.tournamentDeadline) } }),
        foreign: foreignOf(t, pool),
      },
    },
    { createMessage: deps.createMessage, logError: deps.logError },
  );
  await deps.writeNewsDraft(draft);
  deps.logInfo(`scheduleWeeklyNews: weekly draft ${draft.slug} for ${t.id}`);
}

async function loadWeeklyPool(deps: WeeklyDeps): Promise<WeeklyTournament[]> {
  const [tournaments, caches] = await Promise.all([deps.loadActiveTournaments(), deps.loadRankingCaches()]);
  return weeklyPool(tournaments, caches, deps.nowMs());
}

export interface WeeklyRunResult {
  /** none = 기사 대상 대회가 없다(빈 기사를 만들지 않는다). */
  outcome: "topic-off" | "none" | "done";
  written: string[];
  exists: string[];
  deferred: string[];
  failed: string[];
}

/**
 * 주간 초안 — 대회 하나에 하나(WEEKLY-1 · 대표 결정 2026-12-28). 고르기 = newsWeeklyPick.
 * 문(하루 한도)은 건마다 차례로 두드리고(참여 많은 대회 먼저), 통과한 건은 함께 만든다 — 크론 제한 시간 안에 끝나게.
 * 한 건이 실패해도 나머지는 저장된다.
 */
export async function runWeeklyDrafts(deps: WeeklyDeps): Promise<WeeklyRunResult> {
  const out: WeeklyRunResult = { outcome: "done", written: [], exists: [], deferred: [], failed: [] };
  if (!(await topicsOf(deps)).weekly) return { ...out, outcome: "topic-off" };
  const day = deps.kstDay();
  const [pool, articles] = await Promise.all([loadWeeklyPool(deps), deps.loadWeeklyArticles()]);
  const picked = pickWeekly(weeklyEligible(pool), lastWeeklyDays(articles, day)).sort((a, b) => (b.runsTotal ?? 0) - (a.runsTotal ?? 0));
  if (picked.length === 0) return { ...out, outcome: "none" };
  const last = lastWeeklyDays(articles);
  const go: WeeklyTournament[] = [];
  for (const t of picked) {
    if (last.get(t.id) === day) out.exists.push(t.id);
    else if (await pass(deps, { kind: "weekly", tournamentId: t.id, fans: t.runsTotal ?? 0 })) go.push(t);
    else out.deferred.push(t.id);
  }
  const done = await Promise.allSettled(go.map((t) => writeWeekly(t, pool, deps)));
  done.forEach((r, i) => {
    if (r.status === "fulfilled") return void out.written.push(go[i].id);
    out.failed.push(go[i].id);
    deps.logError(`scheduleWeeklyNews: failed for ${go[i].id}`, r.reason);
  });
  return out;
}

/**
 * 대기 줄의 주간 한 건(다음 날 00:05) — 같은 대회 하나짜리 재료를 그 순간에 다시 읽는다. 그 사이 마감 · 숨김이 됐거나,
 * 줄 선 날부터 지금까지 이 대회의 주간 초안이 이미 있으면 "gone".
 */
export async function runQueuedWeekly(tournamentId: string, queuedAtMs: number, deps: WeeklyDeps): Promise<"written" | "deferred" | "gone"> {
  if (!(await topicsOf(deps)).weekly) return "gone";
  const [pool, articles] = await Promise.all([loadWeeklyPool(deps), deps.loadWeeklyArticles()]);
  const t = weeklyEligible(pool).find((x) => x.id === tournamentId);
  const queuedDay = new Date(queuedAtMs + 9 * 3_600_000).toISOString().slice(0, 10);
  if (!t || (lastWeeklyDays(articles).get(tournamentId) ?? "") >= queuedDay) return "gone";
  if (!(await pass(deps, { kind: "weekly", tournamentId, fans: t.runsTotal ?? 0 }))) return "deferred";
  await writeWeekly(t, pool, deps);
  return "written";
}

export interface AfterChartDeps extends NewsRunnerBase {
  /** 마감이 최근(7일 안)이거나 아직 오지 않은 대회. */
  loadCandidates: () => Promise<{ id: string; data: Doc }[]>;
  /** 공개 차트 캐시 + 그 캐시가 발표된 시각(generatedAtMs). */
  loadRankingCache: (tid: string) => Promise<(Doc & { generatedAtMs?: number | null }) | undefined>;
  /** 차트 사진(ranking_archive) — 새것부터 n 장. */
  loadArchiveGens: (tid: string, n: number) => Promise<ArchiveGenLike[]>;
  existingDraftKeys: (tid: string) => Promise<ExistingDraftKey[]>;
  loadInterimSettings: () => Promise<InterimSettings>;
}

type InterimKind = "streak" | "runaway";
const INTERIM_ORIGIN = { streak: "event_streak", runaway: "event_runaway" } as const;

/**
 * 마감 전 대회 하나의 중간 기사 판단 — 차트 사진으로 장기 1위 · 1위 독주를 가리고, 이미 만든 종류는 뺀다.
 * 재료(digest)는 지금 차트에서 다시 읽는다. 차트 뒤 크론과 대기 줄 크론이 함께 쓴다.
 */
async function planInterim(id: string, data: Doc, deps: AfterChartDeps, settings: InterimSettings, topics: NewsTopics) {
  // TIOZ-CHECK-1 — 한 장 더 읽는다: 연속이 상한에서 딱 끝났는지(정확히 14번) 더 이어졌는지(14번 이상)를 가려 사실 줄에 적는다.
  // 판정(decideInterim)은 ">=" 라 그대로다.
  const gens = await deps.loadArchiveGens(id, Math.max(settings.streakPublishes, settings.runawayPublishes) + 1);
  const decided = decideInterim(gens, settings);
  const keys = await deps.existingDraftKeys(id);
  const streak = topics.streak && !newsDraftExists(keys, "event_streak", id) ? decided.streak : null;
  const runaway = topics.runaway && !newsDraftExists(keys, "event_runaway", id) ? decided.runaway : null;
  if (!streak && !runaway) return null;
  const cacheData = await deps.loadRankingCache(id);
  const meta = { id, title: String(data.title ?? ""), category: String(data.category ?? ""), totalContestants: Number(data.totalContestants ?? 48) };
  const runsTotal = runsTotalFromCache(cacheData);
  const digest = buildResultDigest({ meta, rankings: rankingsOf(cacheData), asOf: deps.stamp(deps.nowMs()), runsTotal });
  return { streak, runaway, meta, digest, fans: runsTotal ?? 0, deadlineMs: toMs(data.tournamentDeadline), doc: data, loaded: gens.length };
}

async function writeInterim(
  kind: InterimKind,
  id: string,
  plan: NonNullable<Awaited<ReturnType<typeof planInterim>>>,
  settings: InterimSettings,
  deps: AfterChartDeps,
): Promise<void> {
  const { meta, deadlineMs } = plan;
  const { digest, extra } = await koreanDraftArgs(id, plan.digest, meta.title, deps);
  /** 차트 사진의 이름 → 재료와 같은 이름(한글). */
  const nameOf = (p: { contestantId: string; name: string }) => digest.leaders.find((l) => l.contestantId === p.contestantId)?.name ?? p.name;
  const policyLines = await policyOf(deps);
  const personEntries = isPersonTournament(plan.doc);
  const prompt =
    kind === "streak"
      ? buildStreakPrompt({ title: meta.title, name: nameOf(plan.streak!), count: plan.streak!.count, deadlineMs, digest, policyLines, personEntries })
      : buildRunawayPrompt({ title: meta.title, name: nameOf(plan.runaway!), count: plan.runaway!.count, gap: plan.runaway!.gap, threshold: settings.runawayGap, deadlineMs, digest, policyLines, personEntries });
  const origin = INTERIM_ORIGIN[kind];
  const draft = await assembleLocalizedDraft(
    {
      slug: deps.newSlug(deps.kstDay()),
      template: kind,
      origin,
      sourceLang: "ko",
      prompt,
      evidence: { asOf: digest.asOf, stats: digest.stats, tournamentId: id },
      tournamentId: id,
      ...extra,
      personEntries,
      seed: {
        kind,
        data: evidenceLines(digest),
        facts: buildDraftFacts({
          tournament: { ...plan.doc, deadlineMs },
          ...(kind === "streak"
            ? { streak: { name: nameOf(plan.streak!), count: plan.streak!.count, atLeast: plan.streak!.count >= plan.loaded } }
            : { runaway: { name: nameOf(plan.runaway!), count: plan.runaway!.count, gap: plan.runaway!.gap, threshold: settings.runawayGap, atLeast: plan.runaway!.count >= plan.loaded } }),
        }),
      },
    },
    { createMessage: deps.createMessage, logError: deps.logError },
  );
  await deps.writeNewsDraft(draft);
  deps.logInfo(`scheduleNewsAfterChart: ${origin} draft ${draft.slug} for ${id}`);
}

export type InterimOutcome = "written" | "deferred" | "gone";

/**
 * 중간 기사 한 건(대기 줄 크론이 부른다) — 조건이 아직 맞는지 지금 차트로 다시 본다. 조건이 사라졌거나(독주가 끝남 ·
 * 마감이 지남 · 숨긴 대회 · 꺼진 기사거리) 이미 만들었으면 "gone".
 */
export async function runInterimDraft(kind: InterimKind, id: string, data: Doc | undefined, deps: AfterChartDeps): Promise<InterimOutcome> {
  if (!data || isTestTournament(data) || data.status !== "active") return "gone";
  const deadlineMs = toMs(data.tournamentDeadline);
  if (deadlineMs !== null && deadlineMs <= deps.nowMs()) return "gone";
  const settings = await deps.loadInterimSettings();
  const plan = await planInterim(id, data, deps, settings, await topicsOf(deps));
  if (!plan || !plan[kind]) return "gone";
  if (!(await pass(deps, { kind, tournamentId: id, fans: plan.fans }))) return "deferred";
  await writeInterim(kind, id, plan, settings, deps);
  return "written";
}

/**
 * NEWS-3 결정 P(대표 2026-11-30) — 차트 발표(09:00 · 21:00 KST) 15분 뒤 한 번(scheduleNewsAfterChart):
 *   ① 마감이 지났고 · 공개 대회이고 · 판 수 10 이상이고 · 마감 뒤에 발표된 차트가 있고 · 결과 초안이 아직 없는 대회 → 결과 초안 1건
 *   ② 마감 전 공개 대회 → 장기 1위 · 1위 독주 판단(차트 사진) → 종류마다 대회당 한 번
 * NEWS-4 PR 4a(원장 D-137) — 먼저 할 일을 모두 모은 뒤 가치 순서(결과 → 장기 1위 · 1위 독주 · 같은 종류는 참여 많은 대회 먼저)로
 * 만든다. 하루 한도의 문(gate)이 닫히면 그 일은 미룬다(deferred — 문이 대기 줄에 적는다).
 * 대회 하나가 실패해도 다른 대회는 계속한다.
 */
export async function runAfterChart(
  deps: AfterChartDeps,
): Promise<{ results: string[]; streaks: string[]; runaways: string[]; deferred: string[] }> {
  const out = { results: [] as string[], streaks: [] as string[], runaways: [] as string[], deferred: [] as string[] };
  const now = deps.nowMs();
  const settings = await deps.loadInterimSettings();
  const topics = await topicsOf(deps);
  type Job = AutoQueueItem & { tournamentId: string; run: () => Promise<"written" | "deferred" | "skip"> };
  const jobs: Job[] = [];
  for (const { id, data } of await deps.loadCandidates()) {
    try {
      if (isTestTournament(data) || data.status !== "active") continue;
      const deadlineMs = toMs(data.tournamentDeadline);
      if (deadlineMs !== null && deadlineMs <= now) {
        if (!topics.result) continue;
        const cacheData = await deps.loadRankingCache(id);
        const runsTotal = runsTotalFromCache(cacheData);
        const due = resultDue(data, cacheData && { runsTotal, generatedAtMs: cacheData.generatedAtMs }, now, settings.minRuns);
        if (!due) continue;
        jobs.push({
          kind: "result",
          tournamentId: id,
          fans: runsTotal ?? 0,
          run: async () => {
            const r = await runResultDraft(id, { ...deps, loadTournament: async () => data, loadRankingCache: async () => cacheData });
            return r === "written" || r === "deferred" ? r : "skip";
          },
        });
        continue;
      }
      // ② 마감 전 — 중간 기사
      const plan = await planInterim(id, data, deps, settings, topics);
      if (!plan) continue;
      for (const kind of ["streak", "runaway"] as const) {
        if (!plan[kind]) continue;
        jobs.push({
          kind,
          tournamentId: id,
          fans: plan.fans,
          run: async () => {
            if (!(await pass(deps, { kind, tournamentId: id, fans: plan.fans }))) return "deferred";
            await writeInterim(kind, id, plan, settings, deps);
            return "written";
          },
        });
      }
    } catch (err) {
      deps.logError(`scheduleNewsAfterChart: failed for ${id}`, err);
    }
  }
  for (const job of sortByValue(jobs)) {
    try {
      const r = await job.run();
      if (r === "deferred") out.deferred.push(`${job.kind}:${job.tournamentId}`);
      else if (r === "written") (job.kind === "result" ? out.results : job.kind === "streak" ? out.streaks : out.runaways).push(job.tournamentId);
    } catch (err) {
      deps.logError(`scheduleNewsAfterChart: failed for ${job.tournamentId}`, err);
    }
  }
  return out;
}
