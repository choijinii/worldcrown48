/**
 * newsWeeklyPick — 주간 차트 기사 대상 고르기 (WEEKLY-1 · 대표 결정 2026-12-28). 순수 모듈.
 *
 *   주간 차트 기사 한 건 = 대회 한 개. 기사 대상이 5개까지면 매주 대회마다 1건, 6개부터는 매주 2건을 돌아가며.
 *   기사 대상 = 공개된 진행 중 대회(status active · 시험 아님 · 숨김 아님 · 마감 시각 전) 가운데 차트 점수가 공개된 대회(완주 10판 이상).
 *   돌아가며 = 주간 차트 기사가 가장 오래 없었던 대회부터(한 번도 없던 대회가 먼저 · 같으면 대회 제목 순).
 * 마감된 대회도 문서의 status 는 active 로 남는다 — 그래서 마감 시각을 직접 본다(마감은 결과 기사가 맡는다).
 * 이 숫자가 정하지 않는 것: 하루 자동 초안 한도(원장 D-137) · 발행 여부(발행은 대표만).
 */
import { isTestTournament } from "../_news/e2eLeftovers";
import { chartScoresShown, cmpStr, rankingRowFromCache, runsTotalFromCache, type RankingRowLike } from "./newsDigestCore";

type Doc = Record<string, unknown>;

/** 대상이 여기까지면 대회마다 1건. */
export const WEEKLY_EACH_MAX = 5;
/** 그보다 많으면 매주 이만큼만 돌아가며. */
export const WEEKLY_ROTATE_COUNT = 2;

export interface WeeklyTournament {
  id: string;
  title: string;
  data: Doc;
  rankings: RankingRowLike[];
  runsTotal?: number;
}

const toMs = (v: unknown): number | null =>
  typeof v === "number" ? v : ((v as { toMillis?: () => number } | null)?.toMillis?.() ?? null);

/** 공개된 진행 중 대회 모두 — 판 수와 상관없이(다른 대회 이름 검사가 이 목록을 쓴다). */
export function weeklyPool(tournaments: { id: string; data: Doc }[], caches: { id: string; data: Doc }[], nowMs: number): WeeklyTournament[] {
  const chartOf = new Map(caches.map((c) => [c.id, c.data]));
  return tournaments
    .filter(({ data }) => {
      const deadline = toMs(data.tournamentDeadline);
      return data.status === "active" && !isTestTournament(data) && (deadline === null || deadline > nowMs);
    })
    .map(({ id, data }) => {
      const chart = chartOf.get(id);
      return {
        id,
        title: String(data.title ?? ""),
        data,
        rankings: ((chart?.rankings ?? []) as Doc[]).map(rankingRowFromCache),
        runsTotal: runsTotalFromCache(chart),
      };
    });
}

/** 기사 대상 — 차트 점수가 공개된 대회만. */
export function weeklyEligible(pool: WeeklyTournament[]): WeeklyTournament[] {
  return pool.filter((t) => chartScoresShown(t.runsTotal) && t.rankings.length > 0);
}

/** 이번 주에 쓸 대회. lastDay = 대회마다 주간 기사가 마지막으로 있던 날(YYYY-MM-DD). */
export function pickWeekly(eligible: WeeklyTournament[], lastDay: ReadonlyMap<string, string>): WeeklyTournament[] {
  if (eligible.length <= WEEKLY_EACH_MAX) return eligible;
  return [...eligible]
    .sort((a, b) => cmpStr(lastDay.get(a.id) ?? "", lastDay.get(b.id) ?? "") || cmpStr(a.title, b.title) || cmpStr(a.id, b.id))
    .slice(0, WEEKLY_ROTATE_COUNT);
}

/**
 * 주간 기사 목록 → 대회마다 가장 새 날. 대회 id 가 없는 옛 기사(여러 대회를 섞어 쓴 것)는 세지 않는다.
 * beforeDay 를 주면 그날보다 앞의 것만 — 같은 날 다시 돌아도 순서가 바뀌지 않아 다른 대회를 더 뽑지 않는다.
 */
export function lastWeeklyDays(articles: { slug: string; tournamentId?: string }[], beforeDay?: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of articles) {
    const m = /^(\d{4})(\d{2})(\d{2})-/.exec(a.slug);
    if (!m || !a.tournamentId) continue;
    const day = `${m[1]}-${m[2]}-${m[3]}`;
    if (beforeDay !== undefined && day >= beforeDay) continue;
    if (day > (out.get(a.tournamentId) ?? "")) out.set(a.tournamentId, day);
  }
  return out;
}
