/**
 * newsProof — 결정 Q(NEWS-3 PR 3b) 노랑 검사의 Firestore · AI 어댑터 + [제안대로 고치기] · [그대로 두기] 콜러블.
 *
 *   resolveNewsProof { slug, itemId, action: "fix" | "keep", all?: boolean } → { slug, state: "fixed" | "kept" }
 *     · fix  = 그 노랑의 바른 글을 본문에 넣는다(all 이면 그 언어 판의 같은 글을 모두) → 저장 뒤 onNewsCheck 가 다시 검사
 *     · keep = 그대로 둔다 · 누가 · 언제를 적는다 · 다시 검사에서 같은 노랑이 나와도 kept
 *     · 거절 invalid-argument(slug · itemId · action) · not-found(기사 · 노랑 없음) ·
 *       failed-precondition details.code = already-resolved | text-changed(글이 바뀌어 원래 글이 없음 — 다시 검사 뒤 새 노랑으로)
 * 관리자만(requireAdmin). 화면(노랑 목록 · 단추)은 A줄 newsdesk 탭.
 */
import Anthropic from "@anthropic-ai/sdk";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { kstDate } from "./core/voteRecord";
import { readCheckTarget } from "./newsCheckTarget";
import { NEWS_AUDIT_MODEL, NEWS_AUDIT_THINKING } from "./core/models";
import { PROOF_DAILY_LIMIT, PROOF_USAGE_COLLECTION, planProofResolve, type ProofRunDeps } from "./core/newsProofCore";

const PROOF_MAX_TOKENS = 2048;

/** onNewsCheck 가 쓰는 노랑 검사 의존성(하루 상한 · AI). apiKey 가 없으면 늘 상한(= unavailable). */
export function proofDeps(apiKey: string | undefined): ProofRunDeps {
  const anthropic = apiKey ? new Anthropic({ apiKey }) : null;
  return {
    reserveCall: async () => {
      if (!anthropic) return false;
      const ref = adminDb.collection(PROOF_USAGE_COLLECTION).doc(kstDate());
      return adminDb.runTransaction(async (tx) => {
        const n = Number((await tx.get(ref)).get("count") ?? 0);
        if (n >= PROOF_DAILY_LIMIT) return false;
        tx.set(ref, { count: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        return true;
      });
    },
    createMessage: async (prompt) => {
      const resp = await anthropic!.messages.create({
        model: NEWS_AUDIT_MODEL,
        max_tokens: PROOF_MAX_TOKENS,
        thinking: NEWS_AUDIT_THINKING,
        messages: [{ role: "user", content: prompt }],
      });
      logger.info("news proof usage", { model: NEWS_AUDIT_MODEL, input: resp.usage?.input_tokens, output: resp.usage?.output_tokens });
      const block = resp.content.find((b) => b.type === "text");
      return block && block.type === "text" ? block.text : "";
    },
    nowMs: Date.now,
  };
}

export const resolveNewsProof = onCall({ secrets: ["ADMIN_UID"], cors: ALLOWED_ORIGINS }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const d = (req.data ?? {}) as { slug?: unknown; itemId?: unknown; action?: unknown; all?: unknown };
  const slug = typeof d.slug === "string" ? d.slug.trim() : "";
  if (!slug || slug.includes("/") || typeof d.itemId !== "string" || (d.action !== "fix" && d.action !== "keep")) {
    throw new HttpsError("invalid-argument", "slug · itemId · action 이 필요합니다.");
  }
  return adminDb.runTransaction(async (tx) => {
    // NEWS-7 ③ — 발행된 기사에 글 고친 판이 있으면 그 고친 판의 노랑을 처리한다(고친 글도 고친 판에).
    const { ref, data } = await readCheckTarget(tx, slug);
    if (!data) throw new HttpsError("not-found", "기사를 찾을 수 없습니다.", { code: "not-found" });
    const plan = planProofResolve(data, { itemId: d.itemId as string, action: d.action as string, all: d.all === true }, req.auth!.uid, Date.now());
    if (!plan.ok) {
      if (plan.code === "not-found") throw new HttpsError("not-found", "그 노랑이 없습니다.", { code: plan.code });
      throw new HttpsError("failed-precondition", "처리할 수 없습니다.", { code: plan.code });
    }
    tx.update(ref, plan.patch);
    return { slug, state: d.action === "fix" ? "fixed" : "kept" };
  });
});
