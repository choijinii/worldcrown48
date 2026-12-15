/**
 * 엔트리 영상만 바꾸기 저장 + 크라운 카드 다시 굽기 — ENTRY-VIDEO-1 (대표 결정 2026-12-15 · 원장 D-163).
 *
 * 판정은 entryVideoChange.ts(순수). 여기는 Firestore 읽기 · 쓰기 순서만 정한다. 유튜브 확인 · 그림 굽기는 주입한다
 * (부르는 곳 = changeEntryVideo.ts 콜러블 · onEntryVideoChange.ts 트리거 — 시험은 가짜를 넣는다).
 *
 * 순서(반쪽 상태 없음):
 *   1. 주소 해석 — 유튜브 주소가 아니면 유튜브 확인(할당량)을 쓰지 않고 거절
 *   2. 유튜브 확인 1번(videos.list 1유닛) · 다시 구울 카드 장수 세기 — 트랜잭션 밖(네트워크 · 집계)
 *   3. 트랜잭션 하나: 엔트리 `media.embed` · 기록 `entry_video_changes/{자동 id}` · 대회 `mediaTakedownAt`
 *      (열린 무대 · 표지가 엔트리를 다시 읽는 기존 신호) · 차트 캐시 그 줄의 `videoId`
 *   선택 기록 · 누적 집계 · 캐시 줄의 등수 · 점수 · 세 비율은 읽지도 쓰지도 않는다.
 */
import type { Firestore } from "firebase-admin/firestore";
import type { LinkVerdict } from "../_embed/verdict";
import { ENTRY_VIDEO_CHANGE_ERROR_CODES as CODES, parseChangeUrl, planVideoChange, type EntryVideoChangeErrorCode } from "./entryVideoChange";
import { championCards, rebakeChampionCardsPage, type RebakeDeps } from "./entryTakedownStore";

export class EntryVideoChangeError extends Error {
  constructor(public readonly code: EntryVideoChangeErrorCode) {
    super(code);
    this.name = "EntryVideoChangeError";
  }
}

export const VIDEO_CHANGE_COLLECTION = "entry_video_changes";

export interface VideoChangeDeps {
  nowMs: number;
  timestamp: (ms: number) => unknown;
  /** 편집기 검수기와 같은 판정(videos.list → buildVerdicts) 한 개. */
  verify: (videoId: string) => Promise<LinkVerdict>;
}

export async function changeEntryVideo(
  db: Firestore,
  deps: VideoChangeDeps,
  input: { tournamentId: string; contestantId: string; url: unknown; reason: unknown; byUid: string },
): Promise<{ changeId: string; cards: number }> {
  const parsed = parseChangeUrl(input.url);
  if (!parsed.ok) throw new EntryVideoChangeError(CODES.BAD_URL);

  const verdict = await deps.verify(parsed.videoId);
  const cards = (await championCards(db, input.tournamentId, input.contestantId).count().get()).data().count;

  const tRef = db.collection("tournaments").doc(input.tournamentId);
  const cRef = db.collection("contestants").doc(input.contestantId);
  const cacheRef = db.collection("ranking_cache").doc(input.tournamentId);
  const rRef = db.collection(VIDEO_CHANGE_COLLECTION).doc();

  const plan = await db.runTransaction(async (tx) => {
    const [t, c, cache] = await Promise.all([tx.get(tRef), tx.get(cRef), tx.get(cacheRef)]);
    const p = planVideoChange({
      tournamentId: input.tournamentId,
      contestantId: input.contestantId,
      reason: input.reason,
      byUid: input.byUid,
      nowMs: deps.nowMs,
      tournament: t.exists ? (t.data() as Record<string, unknown>) : null,
      contestant: c.exists ? (c.data() as Record<string, unknown>) : null,
      videoId: parsed.videoId,
      startSec: parsed.startSec,
      verdict,
    });
    if (!p.ok) return p;

    const { atMs, ...rest } = p.record;
    tx.set(rRef, { ...rest, at: deps.timestamp(atMs), rebake: { total: cards, done: 0, cursor: null, finishedAt: null } });
    // embed 칸 통째로 — 재검사가 붙인 gone · 옛 status · 옛 방향 값이 새 영상에 남지 않게. 함께 실린 그림(media.image)은 그대로.
    tx.update(cRef, { "media.type": "embed", "media.embed": p.embed });
    tx.update(tRef, { mediaTakedownAt: deps.nowMs });

    const rows = cache.exists ? (cache.get("rankings") as Record<string, unknown>[] | undefined) : undefined;
    if (Array.isArray(rows) && rows.some((row) => row.contestantId === input.contestantId)) {
      tx.update(cacheRef, {
        rankings: rows.map((row) => (row.contestantId === input.contestantId ? { ...row, videoId: p.embed.videoId } : row)),
      });
    }
    return p;
  });
  if (!plan.ok) throw new EntryVideoChangeError(plan.code);
  return { changeId: rRef.id, cards };
}

/** 영상 바꾸기 기록의 카드 한 쪽 — 새 썸네일로. */
export function rebakeVideoChangePage(
  db: Firestore,
  deps: RebakeDeps,
  changeId: string,
  pageSize = 50,
): Promise<{ processed: number; finished: boolean }> {
  return rebakeChampionCardsPage(db, deps, db.collection(VIDEO_CHANGE_COLLECTION).doc(changeId), "photoChangedAt", pageSize);
}
