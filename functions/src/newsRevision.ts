/**
 * newsRevision — 발행된 기사의 글 · 그림 고친 판(NEWS-7 ③ · 원장 D-133 남은 몫 · 판단은 core/newsRevisionCore).
 *
 *   saveArticleRevision { slug, title, subhead, body } → { outcome: "saved" | "cleared" }
 *     발행된 기사의 [저장] — 지면은 그대로, 고친 판(news_revisions/{slug})에 적는다(지면과 같아지면 고친 판의 글을 지운다).
 *     거절 invalid-argument(모양) · not-found · failed-precondition details.code = not-published
 *   onNewsRevisionCheck — 고친 판이 바뀌면 그 글을 검사한다(그림 글자 번역 → 빨강 · 노랑) · 검사 칸은 고친 판에.
 * 관리자만(requireAdmin). 브라우저는 news_revisions 를 읽기만 한다(firestore.rules · 쓰기는 이 서버만).
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { articlePersonEntries, loadCrownLocked } from "./newsShared";
import { missingBodyPhotoIds } from "./core/bodyPhotoLookup";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { newsDraftAiOff } from "./core/newsAiSwitch";
import {
  REVISION_TEXT_AND_CHECK_FIELDS,
  RevisionError,
  parseRevisionInput,
  revisionCheckStep,
  saveRevisionTextCore,
  type RevisionStoreDeps,
} from "./core/newsRevisionCore";
import { proofDeps } from "./newsProof";

const REVISIONS_COLLECTION = "news_revisions"; // core/pressPhotoStore 와 같은 이름(사진 고친 판과 한 문서)
const news = (slug: string) => adminDb.doc(`news/${slug}`);
const rev = (slug: string) => adminDb.doc(`${REVISIONS_COLLECTION}/${slug}`);

export function revisionStore(): RevisionStoreDeps {
  return {
    getArticle: async (slug) => {
      const s = await news(slug).get();
      return s.exists ? (s.data() as Record<string, unknown>) : null;
    },
    setRevisionText: async (slug, text) => {
      // set merge 는 맵을 섞으므로(본문 언어 판이 남을 수 있다) 있으면 update 로 세 칸을 통째로 바꾼다.
      await adminDb.runTransaction(async (tx) => {
        const s = await tx.get(rev(slug));
        const fields = { title: text.title, subhead: text.subhead, body: text.body, updatedAt: FieldValue.serverTimestamp() };
        if (s.exists) tx.update(rev(slug), fields);
        else tx.set(rev(slug), { slug, ...fields });
      });
    },
    clearRevisionText: async (slug) => {
      await adminDb.runTransaction(async (tx) => {
        const s = await tx.get(rev(slug));
        if (!s.exists) return;
        const left = Object.keys(s.data() ?? {}).filter((k) => !["slug", "updatedAt", ...REVISION_TEXT_AND_CHECK_FIELDS].includes(k));
        if (left.length === 0) {
          tx.delete(rev(slug));
          return;
        }
        const del: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
        for (const f of REVISION_TEXT_AND_CHECK_FIELDS) del[f] = FieldValue.delete();
        tx.update(rev(slug), del);
      });
    },
  };
}

export const saveArticleRevision = onCall({ secrets: ["ADMIN_UID"], cors: ALLOWED_ORIGINS }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  try {
    return await saveRevisionTextCore(parseRevisionInput(req.data), revisionStore());
  } catch (e) {
    if (e instanceof RevisionError) {
      if (e.code === "bad-request") throw new HttpsError("invalid-argument", "고친 글의 모양이 맞지 않습니다.", { code: e.code });
      if (e.code === "not-found") throw new HttpsError("not-found", "기사를 찾을 수 없습니다.", { code: e.code });
      throw new HttpsError("failed-precondition", "발행된 기사가 아닙니다.", { code: e.code });
    }
    throw e;
  }
});

export const onNewsRevisionCheck = onDocumentWritten({ document: `${REVISIONS_COLLECTION}/{slug}`, secrets: ["ANTHROPIC_API_KEY"] }, async (event) => {
  const after = event.data?.after;
  if (!after?.exists) return;
  const slug = event.params.slug;
  const apiKey = newsDraftAiOff(process.env) ? undefined : process.env.ANTHROPIC_API_KEY;
  const articleSnap = await news(slug).get();
  const step = await revisionCheckStep(
    articleSnap.exists ? (articleSnap.data() as Record<string, unknown>) : null,
    event.data?.before?.exists ? (event.data.before.data() as Record<string, unknown>) : null,
    after.data() as Record<string, unknown>,
    { proof: proofDeps(apiKey), missingPhotoIds: missingBodyPhotoIds, crownLocked: await loadCrownLocked(), personEntries: await articlePersonEntries(articleSnap.data() ?? {}) },
  );
  if (!step) return;
  try {
    // 사이에 더 새 저장이 끼면 쓰지 않는다 — 그 저장의 트리거가 다시 맡는다.
    await rev(slug).update(step.patch, { lastUpdateTime: after.updateTime });
    logger.info("onNewsRevisionCheck", { slug, kind: step.kind, blocked: step.patch.checkBlocked, proofBlocked: step.patch.proofBlocked });
  } catch (err) {
    logger.warn("onNewsRevisionCheck: skipped write", { slug, message: (err as Error)?.message });
  }
});
