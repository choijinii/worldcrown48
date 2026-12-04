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
import type { ArticleDoc } from "../_news/articleDoc";
import {
  buildOpenDigest,
  buildResultDigest,
  buildWeeklyDigest,
  nameGlossaryOf,
  rankingRowFromCache,
  runsTotalFromCache,
  type RankingRowLike,
} from "./newsDigestCore";
import { buildOpenPrompt, buildResultPrompt, buildRunawayPrompt, buildStreakPrompt, buildWeeklyPrompt } from "./newsPrompts";
import { decideInterim, resultDue, type ArchiveGenLike, type InterimSettings } from "./newsAfterChartCore";
import { assembleLocalizedDraft } from "./newsDraftPipeline";
import { newsDraftExists, type ExistingDraftKey } from "./newsDraftAssembly";
import type { NewsPolicyLine } from "./tioKnowledge";
import { TOPIC_DEFAULTS, type NewsTopics } from "./newsSettingsCore";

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

export type OpenOutcome = "test-tournament" | "exists" | "written" | "topic-off";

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
  const digest = buildOpenDigest(meta, deps.stamp(deps.nowMs()));
  const prompt = buildOpenPrompt({ title: meta.title, category: meta.category, digest, policyLines: await policyOf(deps) });
  const draft = await assembleLocalizedDraft(
    {
      slug: deps.newSlug(deps.kstDay()),
      template: "open",
      origin: "event_open",
      sourceLang: "ko",
      prompt,
      evidence: { asOf: digest.asOf, stats: digest.stats, tournamentId },
      tournamentId,
    },
    { createMessage: deps.createMessage, logError: deps.logError },
  );
  await deps.writeNewsDraft(draft);
  deps.logInfo(`onTournamentOpened: open draft ${draft.slug} for ${tournamentId}`);
  return "written";
}

export type ResultOutcome = "exists" | "no-evidence" | "test-tournament" | "written";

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
  const championId = rankings[0]?.contestantId;
  // 대회 전체 참여 횟수 — AI 재료 줄에만(기사 숫자 허용 목록 · 2026-11-25).
  const runsTotal = runsTotalFromCache(cacheData);
  const digest = buildResultDigest({ meta, rankings, championId, asOf: deps.stamp(deps.nowMs()), runsTotal });
  const prompt = buildResultPrompt({
    title: meta.title,
    championName: digest.leaders[0]?.name ?? "",
    championNameEn: digest.leaders[0]?.nameEn,
    digest,
    policyLines: await policyOf(deps),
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
      names: nameGlossaryOf(digest),
    },
    { createMessage: deps.createMessage, logError: deps.logError },
  );
  await deps.writeNewsDraft(draft);
  deps.logInfo(`onChampionForNews: result draft ${draft.slug} for ${tournamentId}`);
  return "written";
}

/**
 * 주간 초안에 넣을 대회 — 자동(scheduleWeeklyNews) · 손(generateNewsDraft) 두 길이 이 함수 하나를 쓴다
 * (NEWS-2 · 대표 2026-11-27). 시험 대회 · 문서가 없는 대회 · 숨김 대회(status hidden)는 뺀다.
 * activeCount("진행 중인 대회 수") = 공개된 진행 중 대회만(status active · 시험 아님 — 공개 목록 isPublicTournament 와 같은 기준).
 * 이름은 대회 문서의 제목(옛 코드는 순위 기록의 대회 id 를 이름으로 썼다).
 */
export function selectWeeklyCaches(
  all: { id: string; data: Doc }[],
  docs: Map<string, Doc | undefined>,
): { caches: { tournamentId: string; title: string; rankings: RankingRowLike[]; runsTotal?: number }[]; activeCount: number } {
  const keep = all.filter((c) => {
    const t = docs.get(c.id);
    return t !== undefined && !isTestTournament(t) && t.status !== "hidden";
  });
  const caches = keep.map((c) => ({
    tournamentId: c.id,
    title: String(docs.get(c.id)?.title ?? c.data.tournamentId ?? c.id),
    rankings: rankingsOf(c.data),
    // 차트 기준(10) 미만 대회는 선두에서 빠진다.
    runsTotal: runsTotalFromCache(c.data),
  }));
  const activeCount = keep.filter((c) => docs.get(c.id)?.status === "active").length;
  return { caches, activeCount };
}

/** 주간 초안 — selectWeeklyCaches 가 고른 대회만 센다. */
export async function runWeeklyDraft(
  deps: NewsRunnerBase & {
    weeklyDraftExistsToday: (kstDay: string) => Promise<boolean>;
    loadRankingCaches: () => Promise<{ id: string; data: Doc }[]>;
    loadTournaments: (ids: string[]) => Promise<Map<string, Doc | undefined>>;
  },
): Promise<{ outcome: "exists" | "written" | "topic-off"; tournaments: number }> {
  if (!(await topicsOf(deps)).weekly) return { outcome: "topic-off", tournaments: 0 };
  const day = deps.kstDay();
  if (await deps.weeklyDraftExistsToday(day)) return { outcome: "exists", tournaments: 0 };

  const all = await deps.loadRankingCaches();
  const docs = await deps.loadTournaments(all.map((c) => c.id));
  const { caches, activeCount } = selectWeeklyCaches(all, docs);
  const digest = buildWeeklyDigest({ caches, activeCount, asOf: deps.stamp(deps.nowMs()) });
  const prompt = buildWeeklyPrompt({ digest, policyLines: await policyOf(deps) });
  const draft = await assembleLocalizedDraft(
    {
      slug: deps.newSlug(day),
      template: "weekly",
      origin: "cron_weekly",
      sourceLang: "ko",
      prompt,
      evidence: { asOf: digest.asOf, stats: digest.stats },
      names: nameGlossaryOf(digest),
    },
    { createMessage: deps.createMessage, logError: deps.logError },
  );
  await deps.writeNewsDraft(draft);
  deps.logInfo(`scheduleWeeklyNews: weekly draft ${draft.slug} (real tournaments ${caches.length})`);
  return { outcome: "written", tournaments: caches.length };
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

/**
 * NEWS-3 결정 P(대표 2026-11-30) — 차트 발표(09:00 · 21:00 KST) 15분 뒤 한 번(scheduleNewsAfterChart):
 *   ① 마감이 지났고 · 공개 대회이고 · 판 수 10 이상이고 · 마감 뒤에 발표된 차트가 있고 · 결과 초안이 아직 없는 대회 → 결과 초안 1건
 *   ② 마감 전 공개 대회 → 장기 1위 · 1위 독주 판단(차트 사진) → 종류마다 대회당 한 번
 * 대회 하나가 실패해도 다른 대회는 계속한다.
 */
export async function runAfterChart(deps: AfterChartDeps): Promise<{ results: string[]; streaks: string[]; runaways: string[] }> {
  const out = { results: [] as string[], streaks: [] as string[], runaways: [] as string[] };
  const now = deps.nowMs();
  const settings = await deps.loadInterimSettings();
  const topics = await topicsOf(deps);
  for (const { id, data } of await deps.loadCandidates()) {
    try {
      if (isTestTournament(data) || data.status !== "active") continue;
      const deadlineMs = toMs(data.tournamentDeadline);
      if (deadlineMs !== null && deadlineMs <= now) {
        if (!topics.result) continue;
        const cacheData = await deps.loadRankingCache(id);
        const due = resultDue(data, cacheData && { runsTotal: runsTotalFromCache(cacheData), generatedAtMs: cacheData.generatedAtMs }, now, settings.minRuns);
        if (!due) continue;
        const r = await runResultDraft(id, { ...deps, loadTournament: async () => data, loadRankingCache: async () => cacheData });
        if (r === "written") out.results.push(id);
        continue;
      }
      // ② 마감 전 — 중간 기사
      const gens = await deps.loadArchiveGens(id, Math.max(settings.streakPublishes, settings.runawayPublishes));
      const decided = decideInterim(gens, settings);
      const d = { streak: topics.streak ? decided.streak : null, runaway: topics.runaway ? decided.runaway : null };
      if (!d.streak && !d.runaway) continue;
      const keys = await deps.existingDraftKeys(id);
      const cacheData = await deps.loadRankingCache(id);
      const meta = { id, title: String(data.title ?? ""), category: String(data.category ?? ""), totalContestants: Number(data.totalContestants ?? 48) };
      const digest = buildResultDigest({ meta, rankings: rankingsOf(cacheData), asOf: deps.stamp(now), runsTotal: runsTotalFromCache(cacheData) });
      const policyLines = await policyOf(deps);
      const write = async (template: "streak" | "runaway", origin: "event_streak" | "event_runaway", prompt: string) => {
        const draft = await assembleLocalizedDraft(
          { slug: deps.newSlug(deps.kstDay()), template, origin, sourceLang: "ko", prompt, evidence: { asOf: digest.asOf, stats: digest.stats, tournamentId: id }, tournamentId: id, names: nameGlossaryOf(digest) },
          { createMessage: deps.createMessage, logError: deps.logError },
        );
        await deps.writeNewsDraft(draft);
        deps.logInfo(`scheduleNewsAfterChart: ${origin} draft ${draft.slug} for ${id}`);
      };
      if (d.streak && !newsDraftExists(keys, "event_streak", id)) {
        await write("streak", "event_streak", buildStreakPrompt({ title: meta.title, name: d.streak.name, count: d.streak.count, deadlineMs, digest, policyLines }));
        out.streaks.push(id);
      }
      if (d.runaway && !newsDraftExists(keys, "event_runaway", id)) {
        await write(
          "runaway",
          "event_runaway",
          buildRunawayPrompt({ title: meta.title, name: d.runaway.name, count: d.runaway.count, gap: d.runaway.gap, threshold: settings.runawayGap, deadlineMs, digest, policyLines }),
        );
        out.runaways.push(id);
      }
    } catch (err) {
      deps.logError(`scheduleNewsAfterChart: failed for ${id}`, err);
    }
  }
  return out;
}
