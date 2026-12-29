/**
 * 랜딩 대표 매치의 대회 문서 읽기 (LANDING-DEADLINE-1) — 서버 전용.
 *
 * 아레나 홈 · 기록실과 같은 방식: Firebase **클라이언트 SDK**(비로그인)로 읽어 firestore.rules 가 공개로
 * 허락한 대회만 읽힌다(규칙 · 색인 변경 없음). 문서 5개를 한꺼번에 읽는다.
 *
 * 읽은 내용은 서버가 `LANDING_MATCH_CACHE_SECONDS`(기본 60초) 동안 기억한다 — 방문마다 새로 읽지 않는다.
 * 마감 판정은 기억한 마감 시각으로 **요청마다 지금 시각에** 하므로 마감은 바로 빠지고,
 * 숨김 · 비공개 전환만 최대 그만큼 늦게 빠진다. 0 이면 기억하지 않는다(시험).
 *
 * 화면 묶음에는 실리지 않는다 — 서버 컴포넌트(LandingPage)만 부른다.
 */
import { doc, getDoc } from "firebase/firestore";
import { unstable_cache } from "next/cache";
import { getDb } from "@/lib/firebase";
import { currentDeployEnv } from "@/lib/deployEnv";
import { toDeadlineMs } from "@/lib/run/deadline";
import { loadLandingMatches, type LandingDocState } from "./liveMatches";
import type { LandingMatch } from "./matches";

async function readOne(id: string): Promise<LandingDocState> {
  try {
    const snap = await getDoc(doc(getDb(), "tournaments", id));
    if (!snap.exists()) return { kind: "absent" };
    const d = snap.data() as Record<string, unknown>;
    return {
      kind: "ok",
      doc: {
        id,
        status: d.status,
        hostUid: d.hostUid,
        e2e: d.e2e,
        featured: d.featured,
        deadlineMs: toDeadlineMs(d.tournamentDeadline),
      },
    };
  } catch (e) {
    // 공개 규칙(status active 또는 featured)에 맞지 않으면 읽기가 거절된다 = 공개 대회가 아니다.
    return (e as { code?: unknown })?.code === "permission-denied" ? { kind: "absent" } : { kind: "unknown" };
  }
}

export async function readLandingDocs(ids: string[]): Promise<Record<string, LandingDocState>> {
  const list = await Promise.all(ids.map(readOne));
  return Object.fromEntries(ids.map((id, i) => [id, list[i]]));
}

export function landingCacheSeconds(v: string | undefined): number {
  const n = v === undefined || v.trim() === "" ? NaN : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 60;
}

const cachedRead = (): ((ids: string[]) => Promise<Record<string, LandingDocState>>) => {
  const seconds = landingCacheSeconds(process.env.LANDING_MATCH_CACHE_SECONDS);
  if (seconds === 0) return readLandingDocs;
  return unstable_cache(readLandingDocs, ["landing-deadline-1-docs"], { revalidate: seconds });
};

/** LandingPage 가 부른다 — 마감 · 비공개 대회를 뺀 대표 매치. */
export function loadLiveLandingMatches(nowMs: number): Promise<readonly LandingMatch[]> {
  return loadLandingMatches(nowMs, cachedRead(), currentDeployEnv());
}
