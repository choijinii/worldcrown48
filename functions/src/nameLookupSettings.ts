/**
 * 이름 검색비 한도 설정 콜러블 — ENTRY-NAME 화면 PR A (원장 D-170 · 승인 문구 8).
 *
 *   getNameLookupSettings  {} → { monthlyBudgetUsd, reached }   reached = 이번 달(한국 시각) 한도에 닿음 → 편집기 위 띠(문구 7)
 *   saveNameLookupSettings { monthlyBudgetUsd: 1~1000 } → { monthlyBudgetUsd, reached }
 *     · 거절 invalid-argument details.code = bad-number
 * 관리자만(requireAdmin). config/name_lookup · name_search_usage 는 브라우저에서 읽거나 쓰지 못한다(firestore.rules).
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { CONFIG_PATH, USAGE_COLLECTION, readNameLookupConfig } from "./core/officialNames/nameLookupStore";
import { monthKey } from "./core/officialNames/searchBudget";
import { planBudgetSave, settingsView } from "./core/officialNames/nameLookupSettings";

async function usedThisMonth(): Promise<number> {
  const snap = await adminDb.collection(USAGE_COLLECTION).doc(monthKey(Date.now())).get();
  return Number(snap.data()?.queries ?? 0);
}

export const getNameLookupSettings = onCall({ secrets: ["ADMIN_UID"], cors: ALLOWED_ORIGINS }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const [cfg, used] = await Promise.all([readNameLookupConfig(adminDb), usedThisMonth()]);
  return settingsView(cfg, used);
});

export const saveNameLookupSettings = onCall({ secrets: ["ADMIN_UID"], cors: ALLOWED_ORIGINS }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const plan = planBudgetSave(req.data);
  if (!plan.ok) throw new HttpsError("invalid-argument", "한도는 1~1000 달러입니다.", { code: "bad-number" });
  await adminDb
    .collection(CONFIG_PATH.collection)
    .doc(CONFIG_PATH.doc)
    .set({ monthlyBudgetUsd: plan.monthlyBudgetUsd, updatedAt: FieldValue.serverTimestamp(), updatedBy: req.auth!.uid }, { merge: true });
  const [cfg, used] = await Promise.all([readNameLookupConfig(adminDb), usedThisMonth()]);
  return settingsView(cfg, used);
});
