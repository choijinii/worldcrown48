/**
 * newsAfterChartCore — 결정 P(대표 2026-11-30 · NEWS-3): 결과 초안은 대회 마감 뒤 한 번 · 마감 전 중간 기사는
 * 장기 1위 · 1위 독주일 때만. 순수 판단만 — Firestore · AI 는 scheduleNewsAfterChart(차트 발표 15분 뒤)가 부른다.
 *
 *   장기 1위 = 같은 엔트리가 차트 발표(하루 2번 · 09:00 · 21:00 KST)에서 연속으로 1위인 횟수
 *   1위 독주 = 같은 1위가 2위와 Crown Score 차이 `runawayGap` 점 이상을 연속으로 유지한 발표 횟수
 *   처음 값(대표 승인 2026-11-30): 14번(= 7일) · 100점 이상 4번(= 2일) · 판 수 10 이상 · 같은 종류 기사는 대회당 한 번.
 *   설정값 = Firestore `config/newsInterim`(없으면 처음 값). 이 숫자들이 정하지 않는 것: 기사 길이 · 발행(발행은 늘 대표).
 */
import { isTestTournament } from "../_news/e2eLeftovers";

export const INTERIM_DEFAULTS = { streakPublishes: 14, runawayGap: 100, runawayPublishes: 4, minRuns: 10 } as const;
export type InterimSettings = { streakPublishes: number; runawayGap: number; runawayPublishes: number; minRuns: number };
export const NEWS_INTERIM_DOC = "config/newsInterim";

/** 설정 문서 → 값(양의 정수만 받는다 · 나머지는 처음 값). */
export function interimSettingsFrom(data: unknown): InterimSettings {
  const d = (data ?? {}) as Record<string, unknown>;
  const pick = (k: keyof InterimSettings) => {
    const v = d[k];
    return typeof v === "number" && Number.isInteger(v) && v > 0 ? v : INTERIM_DEFAULTS[k];
  };
  return { streakPublishes: pick("streakPublishes"), runawayGap: pick("runawayGap"), runawayPublishes: pick("runawayPublishes"), minRuns: pick("minRuns") };
}

/** 차트 사진 한 장(ranking_archive/{tid}/gens/{seq}) 중 판단에 쓰는 칸. */
export interface ArchiveGenLike {
  runsTotal: number;
  rows: { rank: number; contestantId: string; name: string; crownScore: number }[];
}

const top = (g: ArchiveGenLike, rank: number) => g.rows.find((r) => r.rank === rank);

/** 새것부터 놓인 발표에서, 가장 최근 1위가 몇 번 연속 1위였나. */
export function longLeadStreak(gensNewestFirst: ArchiveGenLike[]): { contestantId: string; name: string; count: number } {
  const first = gensNewestFirst[0] && top(gensNewestFirst[0], 1);
  if (!first) return { contestantId: "", name: "", count: 0 };
  let count = 0;
  for (const g of gensNewestFirst) {
    if (top(g, 1)?.contestantId !== first.contestantId) break;
    count += 1;
  }
  return { contestantId: first.contestantId, name: first.name, count };
}

/** 같은 1위가 2위와 `gap` 점 이상 차이를 몇 번 연속 유지했나(가장 최근 발표부터). gap 은 가장 최근 발표의 차이. */
export function runawayStreak(gensNewestFirst: ArchiveGenLike[], gap: number): { contestantId: string; name: string; count: number; gap: number } {
  const g0 = gensNewestFirst[0];
  const first = g0 && top(g0, 1);
  if (!first) return { contestantId: "", name: "", count: 0, gap: 0 };
  const gapOf = (g: ArchiveGenLike) => (top(g, 1)?.crownScore ?? 0) - (top(g, 2)?.crownScore ?? 0);
  let count = 0;
  for (const g of gensNewestFirst) {
    if (top(g, 1)?.contestantId !== first.contestantId || gapOf(g) < gap) break;
    count += 1;
  }
  return { contestantId: first.contestantId, name: first.name, count, gap: gapOf(g0) };
}

export interface InterimDecision {
  streak: { contestantId: string; name: string; count: number } | null;
  runaway: { contestantId: string; name: string; count: number; gap: number } | null;
}

/** 중간 기사 두 종류를 만들지. 가장 최근 발표의 판 수가 기준(10) 미만이면(차트가 점수를 감춤) 둘 다 안 만든다. */
export function decideInterim(gensNewestFirst: ArchiveGenLike[], s: InterimSettings): InterimDecision {
  const none: InterimDecision = { streak: null, runaway: null };
  if (gensNewestFirst.length === 0 || gensNewestFirst[0].runsTotal < s.minRuns) return none;
  const st = longLeadStreak(gensNewestFirst);
  const ru = runawayStreak(gensNewestFirst, s.runawayGap);
  return {
    streak: st.count >= s.streakPublishes ? st : null,
    runaway: ru.count >= s.runawayPublishes ? ru : null,
  };
}

const toMs = (v: unknown): number | null =>
  typeof v === "number" ? v : ((v as { toMillis?: () => number } | null)?.toMillis?.() ?? null);

/**
 * 마감 결과 초안을 만들 때인가 — 마감 지남 · 공개 대회(상태 active · 시험 아님 · 숨김 아님) · 판 수 10 이상 ·
 * 지금 차트가 **마감 뒤에** 발표된 것(마감 뒤 첫 발표의 최종 차트 기준). "이미 만들었나"는 부르는 쪽이 본다.
 */
export function resultDue(
  t: Record<string, unknown> | undefined,
  cache: { runsTotal?: number; generatedAtMs?: number | null } | undefined,
  nowMs: number,
  minRuns: number = INTERIM_DEFAULTS.minRuns,
): boolean {
  if (!t || !cache) return false;
  if (isTestTournament(t) || t.status !== "active") return false;
  const deadline = toMs(t.tournamentDeadline);
  if (deadline === null || deadline > nowMs) return false;
  if (typeof cache.generatedAtMs !== "number" || cache.generatedAtMs <= deadline) return false;
  return (cache.runsTotal ?? 0) >= minRuns;
}
