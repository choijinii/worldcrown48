/**
 * pressPhotoStore — pressPhotoCore 의 진짜 손(Firestore · Storage). 판단은 core 에 있다 (PRESS-1 PR 3 · 설계 5-1 · 5-3).
 *
 *   news_default_photos/{photoId}        폴더 사진 기록(스크립트가 채운다 · 브라우저 접근 0)
 *   news_revisions/{slug}                고친 판(관리자만 읽기 · 서버만 쓰기)
 *   news-photos/uploads/{uid}/{file}     직접 넣기 임시 자리(관리자 브라우저가 올림)
 *   news-photos/articles/{slug}/{t}.jpg  직접 넣은 사진의 복사본 + _600 작은 사본(여기만 씀)
 */
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb, adminStorage } from "../admin";
import { publicStorageUrl } from "../_embed/storageUrl";
import type { ArticlePhoto } from "../_news/articleDoc";
import type { DefaultPhotoDoc } from "../_news/articlePhoto";
import { republishPlan } from "../_news/articleRevision";
import { loadImage } from "canvas";
import { ENTRY_IMAGE, ImportError, resizeToJpegs, thumbPathOf } from "./entryImageCore";
import { PressPhotoError, carryPhotoCore, type PressPhotoDeps } from "./pressPhotoCore";

export const DEFAULT_PHOTOS_COLLECTION = "news_default_photos";
export const REVISIONS_COLLECTION = "news_revisions";

const CACHE = "public,max-age=31536000";
/** 에뮬레이터에서는 주소 앞부분이 에뮬레이터다(entryImageStore 와 같은 방식). */
const ORIGIN = process.env.FIREBASE_STORAGE_EMULATOR_HOST ? `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}` : undefined;

export const articlePhotoPath = (slug: string, stamp: number): string => `news-photos/articles/${slug}/${stamp}.jpg`;

export function makePressPhotoDeps(): PressPhotoDeps {
  const news = (slug: string) => adminDb.doc(`news/${slug}`);
  const rev = (slug: string) => adminDb.doc(`${REVISIONS_COLLECTION}/${slug}`);
  return {
    getArticle: async (slug) => {
      const s = await news(slug).get();
      return s.exists ? (s.data() as Record<string, unknown>) : null;
    },
    getRevision: async (slug) => {
      const s = await rev(slug).get();
      return s.exists ? (s.data() as Record<string, unknown>) : null;
    },
    tournamentCategory: async (tournamentId) => {
      const c = (await adminDb.doc(`tournaments/${tournamentId}`).get()).get("category");
      return typeof c === "string" ? c : null;
    },
    listPhotos: async (category) => {
      const snap = await adminDb.collection(DEFAULT_PHOTOS_COLLECTION).where("category", "==", category).get();
      return snap.docs.map((d) => ({ ...(d.data() as DefaultPhotoDoc), photoId: d.id }));
    },
    listAllPhotos: async () => {
      const snap = await adminDb.collection(DEFAULT_PHOTOS_COLLECTION).get();
      return snap.docs.map((d) => ({ ...(d.data() as DefaultPhotoDoc), photoId: d.id }));
    },
    lastPublishedPhotoUrl: async (category, exceptSlug) => {
      const snap = await adminDb
        .collection("news")
        .where("status", "==", "published")
        .where("origin", "==", "cron_press")
        .orderBy("publishedAt", "desc")
        .limit(10)
        .get();
      for (const d of snap.docs) {
        if (d.id === exceptSlug || d.get("category") !== category) continue;
        const url = (d.get("photo") as ArticlePhoto | undefined)?.url;
        return typeof url === "string" ? url : null;
      }
      return null;
    },
    setArticlePhoto: async (slug, photo) => {
      await news(slug).update({ photo: photo ?? FieldValue.delete() });
    },
    setRevisionPhoto: async (slug, photo) => {
      await rev(slug).set({ slug, photo, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    },
    importUpload: async (_uid, slug, uploadPath) => {
      const bucket = adminStorage.bucket();
      const temp = bucket.file(uploadPath);
      const [exists] = await temp.exists();
      if (!exists) throw new PressPhotoError("bad-upload");
      const [meta] = await temp.getMetadata();
      const size = Number(meta.size ?? 0);
      if (!String(meta.contentType ?? "").startsWith("image/") || size <= 0 || size > ENTRY_IMAGE.MAX_BYTES) {
        await temp.delete({ ignoreNotFound: true });
        throw new PressPhotoError("bad-upload");
      }
      const [bytes] = await temp.download();
      let r: Awaited<ReturnType<typeof resizeToJpegs>>;
      try {
        r = await resizeToJpegs(bytes);
      } catch (e) {
        await temp.delete({ ignoreNotFound: true });
        if (e instanceof ImportError) throw new PressPhotoError("bad-upload");
        throw e;
      }
      const stamp = Date.now();
      const storagePath = articlePhotoPath(slug, stamp);
      const md = { contentType: "image/jpeg", cacheControl: CACHE };
      await Promise.all([
        bucket.file(storagePath).save(r.full, { resumable: false, metadata: md }),
        bucket.file(thumbPathOf(storagePath)).save(r.thumb, { resumable: false, metadata: md }),
      ]);
      await temp.delete({ ignoreNotFound: true });
      return {
        url: publicStorageUrl(bucket.name, storagePath, stamp, ORIGIN),
        thumbUrl: publicStorageUrl(bucket.name, thumbPathOf(storagePath), stamp, ORIGIN),
        storagePath,
        // NEWS-9 — 지면용 사본(긴 변 1600)의 폭 · 높이 — 세로 사진이면 지면이 옆에 둔다.
        width: r.width,
        height: r.height,
      };
    },
    // NEWS-9 — 폴더 사진(지면용 사본 · 긴 변 1600 이하)의 폭 · 높이. 못 읽으면 null(지면이 잰다).
    imageSize: async (url) => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length === 0 || buf.length > 15 * 1024 * 1024) return null;
        const img = await loadImage(buf);
        return img.width > 0 && img.height > 0 ? { width: img.width, height: img.height } : null;
      } catch {
        return null;
      }
    },
    deleteUploadFiles: async (storagePath) => {
      // 직접 넣은 사진 자리 밖은 절대 지우지 않는다(폴더 사진 · 다른 그림).
      if (!storagePath.startsWith("news-photos/articles/")) return;
      const bucket = adminStorage.bucket();
      await Promise.all([
        bucket.file(storagePath).delete({ ignoreNotFound: true }),
        bucket.file(thumbPathOf(storagePath)).delete({ ignoreNotFound: true }),
      ]);
    },
    deleteRevision: async (slug) => {
      await rev(slug).delete();
    },
    copyUploadFiles: async (storagePath, toSlug) => {
      if (!storagePath.startsWith("news-photos/articles/")) throw new PressPhotoError("bad-request");
      const bucket = adminStorage.bucket();
      const stamp = Date.now();
      const to = articlePhotoPath(toSlug, stamp);
      await Promise.all([bucket.file(storagePath).copy(bucket.file(to)), bucket.file(thumbPathOf(storagePath)).copy(bucket.file(thumbPathOf(to)))]);
      return { url: publicStorageUrl(bucket.name, to, stamp, ORIGIN), thumbUrl: publicStorageUrl(bucket.name, thumbPathOf(to), stamp, ORIGIN), storagePath: to };
    },
    deleteArticleFiles: async (slug) => {
      if (!slug || slug.includes("/")) return;
      await adminStorage.bucket().deleteFiles({ prefix: `news-photos/articles/${slug}/` });
    },
    applyRepublish: async (slug) => {
      const plan = await adminDb.runTransaction(async (tx) => {
        const [a, r] = await Promise.all([tx.get(news(slug)), tx.get(rev(slug))]);
        const p = republishPlan(a.exists ? (a.data() as Record<string, unknown>) : null, r.exists ? (r.data() as Record<string, unknown>) : null);
        if (p.outcome !== "republish") return p;
        const patch: Record<string, unknown> = { revisedAt: FieldValue.serverTimestamp() };
        for (const [k, v] of Object.entries(p.patch)) patch[k] = v === null ? FieldValue.delete() : v;
        tx.update(news(slug), patch);
        tx.delete(rev(slug));
        return p;
      });
      if (plan.outcome !== "republish") return { plan };
      const at = (await news(slug).get()).get("revisedAt");
      return { plan, revisedAtMs: at instanceof Timestamp ? at.toMillis() : Date.now() };
    },
  };
}

/** [다시 쓰기] — 옛 초안의 사진을 새 초안에 넘긴다(판단 = carryPhotoCore · 직접 넣은 사진은 파일을 복사). */
export async function copyArticlePhoto(fromSlug: string, toSlug: string): Promise<void> {
  await carryPhotoCore(fromSlug, toSlug, makePressPhotoDeps());
}
