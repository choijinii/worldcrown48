/**
 * reapplyNewsTemplate — [템플릿 다시 적용] 콜러블 (NEWS-4 PR 4a · 원장 D-137). 판단은 core/newsReapplyCore.
 *
 *   reapplyNewsTemplate { slug } → { slug, count }   count = 이번이 몇 번째인지(1~3)
 *   같은 초안의 글을 처음 재료 그대로 그 템플릿으로 다시 쓴다(웹 검색 없음 · 외신은 처음 읽은 출처 그대로).
 *   거절 details.code = not-found · not-draft · reapply-limit(초안 한 건에 3번 — 4번째)
 * 관리자만(requireAdmin). 하루 자동 초안 한도에는 세지 않는다. 초안만 고친다 — 발행하지 않는다.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { ReapplyError, reapplyTemplateCore } from "./core/newsReapplyCore";
import { articleKoTable } from "./newsKoNames";
import { isValidSlug } from "./_news/articleDoc";
import { articlePersonEntries, loadCrownLocked, loadNewsPolicyLines, makeNewsCreateMessage } from "./newsShared";

export const reapplyNewsTemplate = onCall(
  { secrets: ["ADMIN_UID", "ANTHROPIC_API_KEY", "BRAVE_SEARCH_API_KEY"], cors: ALLOWED_ORIGINS, timeoutSeconds: 180 },
  async (req): Promise<{ slug: string; count: number }> => {
    requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
    const slug = String((req.data as { slug?: unknown } | null)?.slug ?? "").trim();
    if (!isValidSlug(slug)) throw new HttpsError("not-found", "not-found", { code: "not-found" });
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new HttpsError("failed-precondition", "ANTHROPIC_API_KEY secret is not set.");
    const createMessage = makeNewsCreateMessage(apiKey);
    try {
      return await reapplyTemplateCore(slug, {
        getArticle: async (s) => {
          const snap = await adminDb.doc(`news/${s}`).get();
          return snap.exists ? { slug: s, ...(snap.data() as Record<string, unknown>) } : null;
        },
        createMessage,
        koNames: (a) => articleKoTable(a, createMessage),
        crownLocked: loadCrownLocked,
        personEntries: articlePersonEntries,
        loadPolicyLines: loadNewsPolicyLines,
        update: async (s, patch, guard) => {
          const ref = adminDb.doc(`news/${s}`);
          await adminDb.runTransaction(async (tx) => {
            const cur = await tx.get(ref);
            if (!cur.exists) throw new ReapplyError("not-found");
            if (cur.get("status") !== "draft") throw new ReapplyError("not-draft");
            // 그 사이 다른 [템플릿 다시 적용]이 먼저 끝났다 — 이번 것은 버린다(횟수는 먼저 끝난 것만 센다).
            if (Number(cur.get("templateApplyCount") ?? 0) !== guard.prevCount) throw new ReapplyError("reapply-limit");
            tx.update(ref, patch);
          });
        },
        logError: (m, e) => logger.error(m, e),
      });
    } catch (e) {
      if (e instanceof ReapplyError) {
        throw new HttpsError(e.code === "not-found" ? "not-found" : "failed-precondition", e.code, { code: e.code });
      }
      logger.error("reapplyNewsTemplate: failed", e);
      throw new HttpsError("internal", "다시 쓰기에 실패했습니다.");
    }
  },
);
