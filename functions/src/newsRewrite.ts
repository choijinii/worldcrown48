/**
 * rewriteNewsDraft — [다시 쓰기] 콜러블, 외신이 아닌 초안 (NEWS-8 PR 2 ⑤ · 원장 D-162 · D-137 보충). 판단은 core/newsRewriteCore.
 *
 *   rewriteNewsDraft { slug, note } → { outcome: "created", slug }   새 초안 slug(옛 초안은 보관함)
 *   거절 details.code = not-found · not-draft · use-press(외신은 rewritePressDraft) · rewrite-limit(한 초안에 2번) · bad-note
 * 관리자만(requireAdmin). 웹 검색 없음 · 모델 = 뉴스 초안 모델(makeNewsCreateMessage). 하루 자동 초안 한도에는 세지 않는다.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { NewsRewriteError, rewriteNewsDraftCore } from "./core/newsRewriteCore";
import { articleKoTable } from "./newsKoNames";
import { isValidSlug } from "./_news/articleDoc";
import { articlePersonEntries, loadCrownLocked, loadNewsPolicyLines, makeNewsCreateMessage, newNewsSlug } from "./newsShared";
import { copyArticlePhoto, makePressPhotoDeps } from "./core/pressPhotoStore";
import { FieldValue } from "firebase-admin/firestore";

const kstDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

export const rewriteNewsDraft = onCall(
  { secrets: ["ADMIN_UID", "ANTHROPIC_API_KEY", "BRAVE_SEARCH_API_KEY"], cors: ALLOWED_ORIGINS, timeoutSeconds: 180 },
  async (req): Promise<{ outcome: "created"; slug: string }> => {
    requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
    const data = (req.data ?? {}) as { slug?: unknown; note?: unknown };
    const slug = String(data.slug ?? "").trim();
    if (!isValidSlug(slug)) throw new HttpsError("not-found", "not-found", { code: "not-found" });
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new HttpsError("failed-precondition", "ANTHROPIC_API_KEY secret is not set.");
    const createMessage = makeNewsCreateMessage(apiKey);
    try {
      return await rewriteNewsDraftCore(slug, data.note, {
        getArticle: async (s) => {
          const snap = await adminDb.doc(`news/${s}`).get();
          return snap.exists ? (snap.data() as Record<string, unknown>) : null;
        },
        createMessage,
        koNames: (a) => articleKoTable(a, createMessage),
        crownLocked: loadCrownLocked,
        personEntries: articlePersonEntries,
        loadPolicyLines: loadNewsPolicyLines,
        newSlug: () => newNewsSlug(kstDay.format(new Date()).replace(/-/g, "")),
        commit: async (doc, from, prevCount) => {
          const oldRef = adminDb.doc(`news/${from}`);
          const newRef = adminDb.doc(`news/${String(doc.slug)}`);
          await adminDb.runTransaction(async (tx) => {
            const cur = await tx.get(oldRef);
            if (!cur.exists) throw new NewsRewriteError("not-found");
            if (cur.get("status") !== "draft") throw new NewsRewriteError("not-draft");
            // 그 사이 같은 초안에서 다시 쓰기가 먼저 끝났다 — 이번 것은 버린다(초안이 둘로 갈라지지 않게).
            if (Number(cur.get("rewriteCount") ?? 0) !== prevCount) throw new NewsRewriteError("rewrite-limit");
            tx.create(newRef, { ...doc, createdAt: FieldValue.serverTimestamp() });
            tx.update(oldRef, { status: "archived" });
          });
        },
        copyPhoto: copyArticlePhoto,
        copyUploadFiles: (storagePath, toSlug) => makePressPhotoDeps().copyUploadFiles(storagePath, toSlug),
        logError: (m, e) => logger.error(m, e),
      });
    } catch (e) {
      if (e instanceof NewsRewriteError) {
        const kind = e.code === "not-found" ? "not-found" : e.code === "bad-note" ? "invalid-argument" : "failed-precondition";
        throw new HttpsError(kind, e.code, { code: e.code });
      }
      logger.error("rewriteNewsDraft: failed", e);
      throw new HttpsError("internal", "다시 쓰기에 실패했습니다.");
    }
  },
);
