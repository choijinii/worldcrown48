/**
 * pressPhoto — 기사 사진 · 고친 판 콜러블 넷 + 발행 때 그물 (PRESS-1 PR 3 · 설계 5-3 · 5-3a). 판단은 core/pressPhotoCore.
 * 콜러블 넷은 모든 기사를 받는다(대표 2026-12-10) — 발행 때 그물만 외신 전용.
 *
 *   listPressPhotos    { slug }                                        → { photos[], folders[], initialFolder, currentPhotoId }   [사진 고르기] 목록 · 폴더 선택 칸
 *   setPressPhoto      { slug, action, photoId?, uploadPath?, credit?, placement? } → { photo, pending }
 *                        action: ensure(초안을 열 때) · pick([사진 고르기]) · upload([사진 직접 넣기])
 *                                · place("사진 자리" left | right | center — NEWS-9)
 *   makeBodyPhoto      { slug, action: pick | upload, photoId?, uploadPath?, credit? } → { photo }   NEWS-11 본문 사진 값(문서는 안 씀)
 *   getArticleRevision { slug }                                        → { photo, pending }   편집기가 열 때
 *   republishArticle   { slug }                                        → { outcome: republished | nothing | blocked, revisedAtMs? }
 *   fillPressPhotoOnPublish  news/{slug} 가 발행되는 순간 · 외신 · 사진 없음 → 채움
 *
 * 관리자만(requireAdmin). 브라우저는 photo · revisedAt · news_revisions · news_default_photos 를 쓰지 못한다(firestore.rules).
 * 뉴스데스크 개편(NEWS-4)의 새 편집기가 이 콜러블을 그대로 부른다 — 화면에는 판단을 두지 않는다.
 * 거절은 HttpsError + details.code(화면은 기존 오류 표시 · "photo-credit-required" 만 승인 문구로 보인다).
 */
import { onCall, HttpsError, type FunctionsErrorCode } from "firebase-functions/v2/https";
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { logger } from "firebase-functions";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import {
  PressPhotoError,
  fillOnPublishCore,
  getRevisionCore,
  makeBodyPhotoCore,
  listPressPhotosCore,
  republishCore,
  setPressPhotoCore,
  type PressPhotoErrorCode,
} from "./core/pressPhotoCore";
import { makePressPhotoDeps } from "./core/pressPhotoStore";
import { prepareRepublish } from "./newsPublish";

const OPTS = { secrets: ["ADMIN_UID"], cors: ALLOWED_ORIGINS };

const KIND: Record<PressPhotoErrorCode, FunctionsErrorCode> = {
  "not-found": "not-found",
  "not-published": "failed-precondition",
  "bad-request": "invalid-argument",
  "photo-credit-required": "invalid-argument",
  "bad-upload": "invalid-argument",
};

async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof PressPhotoError) throw new HttpsError(KIND[e.code], e.code, { code: e.code });
    throw e;
  }
}

const slugOf = (data: unknown): unknown => (data as { slug?: unknown } | null)?.slug;

export const listPressPhotos = onCall(OPTS, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  return run(() => listPressPhotosCore(slugOf(req.data), makePressPhotoDeps()));
});

export const setPressPhoto = onCall({ ...OPTS, memory: "1GiB", timeoutSeconds: 60 }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const d = (req.data ?? {}) as { slug?: unknown; action?: unknown; photoId?: unknown; uploadPath?: unknown; credit?: unknown; placement?: unknown };
  return run(() =>
    setPressPhotoCore(req.auth!.uid, { slug: d.slug, action: d.action, photoId: d.photoId, uploadPath: d.uploadPath, credit: d.credit, placement: d.placement }, makePressPhotoDeps()),
  );
});

export const makeBodyPhoto = onCall({ ...OPTS, memory: "1GiB", timeoutSeconds: 60 }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const d = (req.data ?? {}) as { slug?: unknown; action?: unknown; photoId?: unknown; uploadPath?: unknown; credit?: unknown };
  return run(() => makeBodyPhotoCore(req.auth!.uid, { slug: d.slug, action: d.action, photoId: d.photoId, uploadPath: d.uploadPath, credit: d.credit }, makePressPhotoDeps()));
});

export const getArticleRevision = onCall(OPTS, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  return run(() => getRevisionCore(slugOf(req.data), makePressPhotoDeps()));
});

// NEWS-10(원장 D-168) — [다시 발행]도 [발행]과 같은 길: 한국어가 바뀌었으면 번역 → 세 판 빨강(앞 단계 prepareRepublish).
export const republishArticle = onCall({ ...OPTS, secrets: ["ADMIN_UID", "ANTHROPIC_API_KEY"], timeoutSeconds: 180 }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  return run(() => republishCore(slugOf(req.data), makePressPhotoDeps(), prepareRepublish(process.env.ANTHROPIC_API_KEY)));
});

export const fillPressPhotoOnPublish = onDocumentUpdated("news/{slug}", async (event) => {
  const before = event.data?.before.data() as Record<string, unknown> | undefined;
  const after = event.data?.after.data() as Record<string, unknown> | undefined;
  try {
    const filled = await fillOnPublishCore(event.params.slug, before ?? null, after ?? null, makePressPhotoDeps());
    if (filled) logger.info("fillPressPhotoOnPublish: filled", { slug: event.params.slug });
  } catch (err) {
    // 사진을 못 채워도 발행은 그대로다(사진 없는 기사).
    logger.error("fillPressPhotoOnPublish failed", { slug: event.params.slug, message: (err as Error)?.message });
  }
});
