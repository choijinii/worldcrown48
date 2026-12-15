/**
 * changeEntryVideo — 엔트리의 영상만 같은 엔트리의 다른 영상으로 바꾼다 (ENTRY-VIDEO-1 · 대표 결정 2026-12-15 · 원장 D-163).
 * 관리자 전용 콜러블. 브라우저에서 엔트리 media 를 바로 바꾸는 길은 규칙에서 닫혀 있다(takeDownEntry 와 같은 원칙).
 *
 *   request.data: { tournamentId, contestantId, url, reason }  →  { changeId, cards }
 *     cards = 그 엔트리가 Champion 인 크라운 카드 장수 — 새 썸네일로 다시 굽기는 트리거 onEntryVideoChange 가 한다.
 *
 * 재생 가능 확인은 편집기 검수기(validateYouTubeLinks)와 같은 판정 — videos.list 1번(하루 한도 10,000 중 1유닛).
 * 거절은 HttpsError + details.code(entryVideoChange.ts 의 코드).
 */
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { InspectError } from "./core/inspectCore";
import { ENTRY_VIDEO_CHANGE_ERROR_CODES as CODES } from "./core/entryVideoChange";
import { EntryVideoChangeError, changeEntryVideo as change } from "./core/entryVideoChangeStore";
import { buildVerdicts } from "./_embed/verdict";
import { createYouTubeGateway } from "./youtubeGateway";
import { toHttpsError } from "./validateYouTubeLinks";

const YOUTUBE_API_KEY = defineSecret("YOUTUBE_API_KEY");

function requireId(value: unknown, name: string): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 128 || value.includes("/")) {
    throw new HttpsError("invalid-argument", `${name} is required`);
  }
  return value;
}

export const changeEntryVideo = onCall(
  { cors: ALLOWED_ORIGINS, secrets: [YOUTUBE_API_KEY, "ADMIN_UID"], timeoutSeconds: 60 },
  async (req) => {
    requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
    const data = (req.data ?? {}) as { tournamentId?: unknown; contestantId?: unknown; url?: unknown; reason?: unknown };
    const tournamentId = requireId(data.tournamentId, "tournamentId");
    const contestantId = requireId(data.contestantId, "contestantId");
    const apiKey = YOUTUBE_API_KEY.value();
    if (!apiKey) throw new HttpsError("failed-precondition", "YOUTUBE_API_KEY secret is not set.");
    const gateway = createYouTubeGateway(apiKey);
    try {
      return await change(
        adminDb,
        {
          nowMs: Date.now(),
          timestamp: (ms) => Timestamp.fromMillis(ms),
          verify: async (videoId) => buildVerdicts([videoId], await gateway.listVideos([videoId]))[0],
        },
        { tournamentId, contestantId, url: data.url, reason: data.reason, byUid: req.auth!.uid },
      );
    } catch (e) {
      if (e instanceof EntryVideoChangeError) {
        const kind =
          e.code === CODES.NOT_FOUND
            ? "not-found"
            : e.code === CODES.REASON_REQUIRED || e.code === CODES.BAD_URL
              ? "invalid-argument"
              : "failed-precondition";
        throw new HttpsError(kind, e.code, { code: e.code });
      }
      if (e instanceof InspectError) throw toHttpsError(e);
      logger.error("changeEntryVideo failed", e);
      throw e;
    }
  },
);
