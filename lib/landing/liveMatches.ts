/**
 * 랜딩 대표 매치 거르기 (LANDING-DEADLINE-1 · 대표 2026-12-27) — 순수 모듈.
 *
 * `LANDING_MATCHES` 는 손으로 적은 목록이라 마감을 보지 않는다. 서버가 대회 문서를 읽어 넘긴 상태로
 * **마감이 지났거나 공개가 아닌 대회**를 뺀다. 그림 재료 · 매치 순서 · `order` 는 바꾸지 않는다.
 *
 *   · 마감 = `isDeadlinePassed` — 매치 무대와 같은 기준(정각은 아직 열림). [참가하기]가 무대로 가기 때문이다.
 *     (기록실 · 아레나 홈의 `splitChartTournaments` 는 정각을 마감으로 본다 — 차이 1ms.)
 *   · 공개 = `isPublicTournament`(피치 · 기록실 · 아레나 홈 · 사이트맵과 같은 함수).
 *   · 문서 없음 · 읽기 권한 없음(공개 규칙상 비공개) = `absent` → 뺀다.
 *   · 그 밖의 읽기 실패 · 시간 초과 = `unknown` → 그대로(모르는 대회를 마감으로 오독하지 않는다 · deadline.ts 와 같은 쪽).
 *   · 남는 매치가 0개면 원래 목록 그대로 — 0개일 때의 모습은 대표 결정 대기.
 *
 * 읽기는 lib/landing/liveMatchesData.ts(서버 전용 · Firestore).
 */
import { isDeadlinePassed } from "@/lib/run/deadline";
import { isPublicTournament, type SitemapTournament } from "@/lib/seo/sitemapEntries";
import type { DeployEnv } from "@/lib/deployEnv";
import { LANDING_MATCHES, type LandingMatch } from "./matches";

export type LandingDocState =
  | { kind: "ok"; doc: SitemapTournament & { deadlineMs: number | null; featured?: unknown } }
  | { kind: "absent" }
  | { kind: "unknown" };

export type LandingDocReader = (ids: string[]) => Promise<Record<string, LandingDocState>>;

/** 읽기가 이보다 오래 걸리면 기다리지 않고 원래 목록으로 그린다(아레나 홈과 같은 5초). */
export const LANDING_READ_TIMEOUT_MS = 5000;

function isLive(state: LandingDocState | undefined, nowMs: number, env: DeployEnv): boolean {
  if (!state || state.kind === "unknown") return true;
  if (state.kind === "absent") return false;
  return isPublicTournament(state.doc, env) && !isDeadlinePassed(state.doc.deadlineMs, nowMs);
}

export function selectLiveMatches(
  matches: readonly LandingMatch[],
  states: Record<string, LandingDocState>,
  nowMs: number,
  env: DeployEnv,
): readonly LandingMatch[] {
  const live = matches.filter((m) => isLive(states[m.tournamentId], nowMs, env));
  return live.length > 0 ? live : matches;
}

/** 대표 매치를 읽어 거른다. 읽기가 실패하거나 5초를 넘으면 원래 목록. */
export async function loadLandingMatches(
  nowMs: number,
  read: LandingDocReader,
  env: DeployEnv,
  matches: readonly LandingMatch[] = LANDING_MATCHES,
): Promise<readonly LandingMatch[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const states = await Promise.race([
    read(matches.map((m) => m.tournamentId)).catch(() => null),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), LANDING_READ_TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
  return states ? selectLiveMatches(matches, states, nowMs, env) : matches;
}
