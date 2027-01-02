/**
 * newsPublish — NEWS-10(원장 D-168) [발행] 콜러블과 [다시 발행] 앞 단계의 Firestore · AI 어댑터(판단은 core/newsPublishCore).
 *
 *   publishNewsArticle { slug } → { outcome: published | blocked | translate-failed | changed | not-draft | not-found }
 *   초안 · 내린 기사만. 한국어가 마지막 번역 뒤 바뀌었으면 번역(Haiku · translateArticleCore) → 세 판 빨강 → 빨강 0 이면 발행.
 * 관리자만(requireAdmin). 브라우저의 초안 → 발행 길은 규칙이 닫는다 — 발행은 이 콜러블 하나.
 * 시험 서버(에뮬레이터 · NEWS_DRAFT_AI=off)는 번역 없이 검사 · 발행.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { isValidSlug, type ArticleBlock } from "./_news/articleDoc";
import { REVISION_TEXT_FIELDS } from "./_news/articleRevision";
import { missingBodyPhotoIds } from "./core/bodyPhotoLookup";
import { newsDraftAiOff } from "./core/newsAiSwitch";
import { sameValue } from "./core/newsCheckState";
import { prepareRepublishCore, publishNewsCore, type PublishCoreDeps, type Text3 } from "./core/newsPublishCore";
import { translateArticleCore } from "./core/translateArticleCore";
import { articlePersonEntries, loadCrownLocked, makeNewsCreateMessage } from "./newsShared";
import { tournamentNames } from "./core/newsFacts";

type Doc = Record<string, unknown>;
const news = (slug: string) => adminDb.doc(`news/${slug}`);
const rev = (slug: string) => adminDb.doc(`news_revisions/${slug}`);
const textOf = (d: Doc) => ({ title: d.title, subhead: d.subhead, body: d.body });

/** 번역 · 사진 조회 어댑터. apiKey 가 없거나 AI 꺼짐이면 번역하지 않는다. */
export function publishCoreDeps(apiKey: string | undefined): PublishCoreDeps {
  const aiOn = !!apiKey && !newsDraftAiOff(process.env);
  return {
    aiOn,
    translate: async (input) => {
      if (!apiKey) return null;
      const failed: string[] = [];
      const t = await translateArticleCore(
        { title: input.title, subhead: input.subhead, body: input.body as ArticleBlock[], sourceLang: "ko", names: input.names, previous: input.previous },
        { createMessage: makeNewsCreateMessage(apiKey), logError: (m, e) => logger.error(m, e), onFallback: (l) => failed.push(l) },
      );
      // 실패한 언어는 한국어로 채워져 온다 — 그대로 발행하면 영어 지면에 한국어가 나간다. 발행하지 않는다.
      if (failed.length > 0) {
        logger.error("publishNews: translation failed", { failed });
        return null;
      }
      return t as unknown as Text3;
    },
    missingPhotoIds: missingBodyPhotoIds,
    crownLocked: loadCrownLocked,
    personEntries: articlePersonEntries,
    // TIOZ-CHECK-1 — 기사 대회의 공식 이름(en · es)을 번역 이름표 맨 앞에. 문서 한 번 읽기(번역할 때만).
    loadTournamentNames: async (tid) => tournamentNames((await adminDb.doc(`tournaments/${tid}`).get()).data()),
  };
}

export const publishNewsArticle = onCall(
  { secrets: ["ADMIN_UID", "ANTHROPIC_API_KEY"], cors: ALLOWED_ORIGINS, timeoutSeconds: 180 },
  async (req) => {
    requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
    const slug = String((req.data as { slug?: unknown } | null)?.slug ?? "").trim();
    if (!isValidSlug(slug)) throw new HttpsError("not-found", "not-found", { code: "not-found" });
    try {
      const r = await publishNewsCore(slug, {
        ...publishCoreDeps(process.env.ANTHROPIC_API_KEY),
        getArticle: async (s) => {
          const snap = await news(s).get();
          return snap.exists ? (snap.data() as Doc) : null;
        },
        commit: async (s, read, patch, publish) =>
          adminDb.runTransaction(async (tx) => {
            const cur = await tx.get(news(s));
            if (!cur.exists) return false;
            const d = cur.data() as Doc;
            // 번역하는 사이 저장 · 상태가 바뀌었으면 쓰지 않는다(다시 누르면 새 글로).
            if (d.status !== read.status || !sameValue(textOf(d), textOf(read))) return false;
            tx.update(news(s), { ...patch, ...(publish ? { status: "published", publishedAt: FieldValue.serverTimestamp() } : {}) });
            return true;
          }),
      });
      logger.info("publishNewsArticle", { slug, outcome: r.outcome });
      return r;
    } catch (e) {
      logger.error("publishNewsArticle: failed", { slug, message: (e as Error)?.message });
      throw new HttpsError("internal", "발행에 실패했습니다.");
    }
  },
);

/** [다시 발행] 앞 단계 — 고친 판에 번역 · 세 판 검사(pressPhoto.ts republishArticle 이 부른다). */
export function prepareRepublish(apiKey: string | undefined) {
  return (slug: string) =>
    prepareRepublishCore(slug, {
      ...publishCoreDeps(apiKey),
      getBoth: async (s) => {
        const [a, r] = await Promise.all([news(s).get(), rev(s).get()]);
        return { article: a.exists ? (a.data() as Doc) : null, revision: r.exists ? (r.data() as Doc) : null };
      },
      writeRevision: async (s, read, patch) =>
        adminDb.runTransaction(async (tx) => {
          const cur = await tx.get(rev(s));
          if (!cur.exists) return false;
          const d = cur.data() as Doc;
          if (!REVISION_TEXT_FIELDS.every((f) => sameValue(d[f], read[f]))) return false;
          tx.update(rev(s), patch);
          return true;
        }),
    });
}
