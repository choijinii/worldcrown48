/**
 * onEntryVideoChange — 영상을 바꾼 엔트리가 Champion 인 크라운 카드를 새 썸네일로 다시 굽는다 (ENTRY-VIDEO-1 · 원장 D-163).
 *
 * changeEntryVideo 가 `entry_video_changes/{changeId}` 를 만들면 시작하고, 한 번에 한 쪽(50장)씩 굽는다 — onEntryTakedown 과
 * 같은 쪽 단위 굽기(rebakeChampionCardsPage)를 쓴다. 사진은 onChampionConfirmed 와 같은 방법으로 고른다(유튜브 썸네일 ·
 * 4초 안에 못 받으면 다음 주소 · 다 실패하면 이니셜). 굽기 실패는 "render failed" 로그(대표 메일 알림 조건 — 바꾸지 마라)를
 * 남기고 다시 시도로 폭주하지 않게 던지지 않는다.
 */
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb, adminStorage } from "./admin";
import { renderCrownPng } from "./core/canvasServer";
import { championPhoto, crownPngInput } from "./core/onChampionConfirmedCore";
import { fetchFirstThumb, youtubeThumbBase } from "./core/youtubeThumb";
import { rebakeVideoChangePage } from "./core/entryVideoChangeStore";

type Rebake = { cursor?: string | null; finishedAt?: unknown } | undefined;

export const onEntryVideoChange = onDocumentWritten(
  { document: "entry_video_changes/{changeId}", timeoutSeconds: 300, memory: "512MiB" },
  async (event) => {
    const before = event.data?.before.data()?.rebake as Rebake;
    const after = event.data?.after.data()?.rebake as Rebake;
    if (!after || after.finishedAt) return;
    const created = !event.data?.before.exists;
    if (!created && (before?.cursor ?? null) === (after.cursor ?? null)) return;

    const bucket = adminStorage.bucket();
    try {
      await rebakeVideoChangePage(
        adminDb,
        {
          nowMs: () => Date.now(),
          timestamp: (ms) => Timestamp.fromMillis(ms),
          render: async ({ tournamentId, tournament, contestant }) => {
            const ref = championPhoto(contestant, youtubeThumbBase(process.env));
            const photo =
              ref?.kind === "youtube"
                ? ((await fetchFirstThumb(ref.urls, (url) => fetch(url, { signal: AbortSignal.timeout(4000) }))) ?? undefined)
                : undefined;
            return renderCrownPng(crownPngInput({ tournamentId, tournament, contestant }), photo, 40);
          },
          saveCard: async (path, png) => {
            await bucket.file(path).save(png, {
              contentType: "image/png",
              resumable: false,
              metadata: { cacheControl: "public,max-age=60" },
            });
          },
        },
        event.params.changeId,
      );
    } catch (err) {
      console.error(`[onEntryVideoChange] render failed for video change ${event.params.changeId} — skipping without retry:`, err);
    }
  },
);
