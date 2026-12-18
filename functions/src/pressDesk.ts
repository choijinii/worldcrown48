/**
 * pressDesk — 뉴스데스크가 부르는 외신 콜러블 셋 (PRESS-1 PR 2-1). 판단은 core/pressDeskCore · pressDraftCore.
 *
 *   generatePressNow  { categoryId }   → { outcome, slug? }   "외신 종합" 손 생성(결정 F · 그날 표지 없음 · 한도 같이 셈)
 *   rewritePressDraft { slug, note }   → { outcome, slug? }   [다시 쓰기](3-8 · 2번까지 · 새 초안이 생기면 옛 초안 archived)
 *   getPressUsage     {}               → { month, usd, limitUsd, limited }   한 달 한도 알림 숫자(3-9)
 *
 * 관리자만(requireAdmin). 켜고 끄는 곳 = pressDraftsEnabled(크론과 같음) — 꺼져 있으면 failed-precondition "press-off".
 * 거절은 HttpsError + details.code(화면은 기존 오류 표시로 보인다 · 새 문구 없음).
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { pressMonthDocId, resolvePressMonthlyLimit } from "./core/pressBudget";
import { generatePressDraft, pressDraftsEnabled, type PressResult } from "./core/pressDraftCore";
import { PressDeskError, normalizePressTopic, pressUsageView, resolveManualCategory, rewritePressDraftCore } from "./core/pressDeskCore";
import { PRESS_USAGE_COLLECTION, makePressDeps } from "./pressShared";
import { copyArticlePhoto, makePressPhotoDeps } from "./core/pressPhotoStore";

const AI_OPTS = { secrets: ["ADMIN_UID", "ANTHROPIC_API_KEY"], cors: ALLOWED_ORIGINS, timeoutSeconds: 300 };

function toHttps(e: unknown): never {
  if (e instanceof PressDeskError) {
    const kind = e.code === "not-found" ? "not-found" : e.code === "rewrite-limit" ? "failed-precondition" : "invalid-argument";
    throw new HttpsError(kind, e.code, { code: e.code });
  }
  throw e;
}

function depsOrThrow() {
  if (!pressDraftsEnabled(process.env)) throw new HttpsError("failed-precondition", "press-off", { code: "press-off" });
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new HttpsError("failed-precondition", "press-off", { code: "press-off" });
  return makePressDeps(apiKey);
}

export const generatePressNow = onCall(AI_OPTS, async (req): Promise<PressResult> => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const data = (req.data ?? {}) as { categoryId?: unknown; topic?: unknown };
  const categoryId = String(data.categoryId ?? "").trim();
  let resolved: ReturnType<typeof resolveManualCategory>;
  let topic: string;
  try {
    topic = normalizePressTopic(data.topic); // 원장 D-153 — 비워도 됨
    const snap = categoryId && !categoryId.includes("/") ? await adminDb.doc(`categories/${categoryId}`).get() : null;
    resolved = resolveManualCategory(categoryId, snap?.exists ? (snap.data() as Record<string, never>) : null);
  } catch (e) {
    toHttps(e);
  }
  return generatePressDraft(resolved.category, depsOrThrow(), { label: resolved.label, ...(topic ? { topic } : {}) });
});

export const rewritePressDraft = onCall(AI_OPTS, async (req): Promise<PressResult> => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const data = (req.data ?? {}) as { slug?: unknown; note?: unknown };
  const slug = String(data.slug ?? "").trim();
  if (!slug || slug.includes("/")) throw new HttpsError("not-found", "not-found", { code: "not-found" });
  const deps = depsOrThrow();
  try {
    return await rewritePressDraftCore(slug, data.note, {
      ...deps,
      getArticle: async (s) => {
        const snap = await adminDb.doc(`news/${s}`).get();
        return snap.exists ? (snap.data() as Record<string, unknown>) : null;
      },
      archive: async (s) => {
        await adminDb.doc(`news/${s}`).update({ status: "archived" });
      },
      copyPhoto: copyArticlePhoto,
      copyUploadFiles: (storagePath, toSlug) => makePressPhotoDeps().copyUploadFiles(storagePath, toSlug),
    });
  } catch (e) {
    return toHttps(e);
  }
});

export const getPressUsage = onCall({ secrets: ["ADMIN_UID"], cors: ALLOWED_ORIGINS }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const month = pressMonthDocId(Date.now());
  const snap = await adminDb.collection(PRESS_USAGE_COLLECTION).doc(month).get();
  const usd = snap.get("usd");
  return pressUsageView(month, typeof usd === "number" ? usd : 0, resolvePressMonthlyLimit(process.env.PRESS_MONTHLY_LIMIT_USD));
});
