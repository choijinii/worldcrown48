/**
 * NEWS-11 — 본문 사진 가운데 폴더 기록(news_default_photos)이 없는(내린) 사진 id 를 한 번에 읽는다.
 * 검사 트리거(onNewsCheck · 고친 판 검사)가 checkPatchFor · recheckPatch 에 넘긴다 — 내린 사진이 본문에 돌아오지 않게.
 * 폴더 사진이 없으면 읽지 않는다(읽기 0).
 */
import { adminDb } from "../admin";
import { bodyFolderPhotoIds } from "./newsCheck";
import { DEFAULT_PHOTOS_COLLECTION } from "./pressPhotoStore";
import type { LocalizedBlocks } from "../_news/articleDoc";

export async function missingBodyPhotoIds(body: unknown): Promise<Set<string>> {
  const ids = bodyFolderPhotoIds((body ?? {}) as LocalizedBlocks);
  if (ids.length === 0) return new Set();
  const snaps = await adminDb.getAll(...ids.map((id) => adminDb.doc(`${DEFAULT_PHOTOS_COLLECTION}/${id}`)));
  return new Set(snaps.filter((s) => !s.exists).map((s) => s.id));
}
