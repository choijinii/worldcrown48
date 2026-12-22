/**
 * nameLookupStore — 공식 이름 찾기의 저장 손 (원장 D-170). Firestore(admin SDK)를 받아 쓴다 —
 * 에뮬레이터 시험(tests/rules/name-lookup.store.test.ts)이 같은 함수를 진짜 Firestore 에 대고 돌린다.
 *
 *   config/name_lookup              — monthlyBudgetUsd · usdPer1000 (관리자 설정 · 없으면 기본 15 · 5)
 *   name_search_usage/{YYYY-MM}     — queries · usd (서버만 · 한국 시각 달)
 *   official_names/{ko|소속}        — 우리 이름 사전 { ko, en, affiliation, source, updatedAt }
 *   admin_alerts/name_search_budget_{YYYY-MM} — 한도에 닿은 달에 한 번
 */
import type { Firestore } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";

/** 더하기 · 서버 시각 — 시험(루트의 firebase-admin)이 자기 것을 넘길 수 있게(entryTakedownStore 와 같은 까닭). */
export interface FieldOps {
  increment: (n: number) => unknown;
  serverTimestamp: () => unknown;
}
const DEFAULT_OPS: FieldOps = { increment: (n) => FieldValue.increment(n), serverTimestamp: () => FieldValue.serverTimestamp() };
import { DICT_COLLECTION, dictKey, type DictRow } from "./nameDictionary";
import { monthKey, planBudget, readLookupConfig, type NameLookupConfig } from "./searchBudget";

export const USAGE_COLLECTION = "name_search_usage";
export const CONFIG_PATH = { collection: "config", doc: "name_lookup" } as const;
export const BUDGET_ALERT_TYPE = "name_search_budget";

export async function readNameLookupConfig(db: Firestore): Promise<NameLookupConfig> {
  const snap = await db.collection(CONFIG_PATH.collection).doc(CONFIG_PATH.doc).get();
  return readLookupConfig(snap.data());
}

/** 이번 달 사용량에 want 번 중 허락된 만큼을 트랜잭션으로 더한다(동시에 불러도 한도를 넘지 않는다). */
export async function reserveNameSearches(
  db: Firestore,
  nowMs: number,
  want: number,
  cfg: NameLookupConfig,
  ops: FieldOps = DEFAULT_OPS,
): Promise<{ allowed: number; reached: boolean }> {
  const ref = db.collection(USAGE_COLLECTION).doc(monthKey(nowMs));
  return db.runTransaction(async (tx) => {
    const used = Number((await tx.get(ref)).data()?.queries ?? 0);
    const plan = planBudget(used, want, cfg);
    if (plan.allowed > 0) {
      tx.set(
        ref,
        {
          queries: ops.increment(plan.allowed),
          usd: ops.increment((plan.allowed * cfg.usdPer1000) / 1000),
          updatedAt: ops.serverTimestamp(),
        },
        { merge: true },
      );
    }
    return plan;
  });
}

/** 대표 승인 문구 7번(한국어) — 관리자 알림 detail. */
export function budgetAlertDetail(cfg: NameLookupConfig): string {
  return `이번 달 이름 검색비 한도(${cfg.monthlyBudgetUsd}달러)에 닿아 이름 찾기를 멈췄습니다. 다음 달 1일에 다시 켜집니다.`;
}

/** 그 달에 한 번만 — 이미 있으면 그대로(ALREADY_EXISTS). 새로 만들었으면 true. */
export async function alertNameSearchBudget(
  db: Firestore,
  nowMs: number,
  cfg: NameLookupConfig,
  ops: FieldOps = DEFAULT_OPS,
): Promise<boolean> {
  const month = monthKey(nowMs);
  try {
    await db.collection("admin_alerts").doc(`${BUDGET_ALERT_TYPE}_${month}`).create({
      type: BUDGET_ALERT_TYPE,
      detail: budgetAlertDetail(cfg),
      tournamentId: "",
      month,
      severity: "medium",
      resolved: false,
      createdAt: ops.serverTimestamp(),
    });
    return true;
  } catch (err) {
    if ((err as { code?: number }).code === 6) return false;
    throw err;
  }
}

export async function loadNameDictionary(db: Firestore): Promise<DictRow[]> {
  const snap = await db.collection(DICT_COLLECTION).get();
  return snap.docs.map((d) => {
    const x = d.data();
    return { ko: String(x.ko ?? ""), en: String(x.en ?? ""), affiliation: String(x.affiliation ?? "") };
  });
}

/** 사전에 짝 하나(같은 열쇠면 덮음). 사전 채우기 스크립트 · 이름 언어 창(화면 PR)이 쓴다. */
export async function upsertDictionaryRow(db: Firestore, row: DictRow, source: string, ops: FieldOps = DEFAULT_OPS): Promise<void> {
  await db.collection(DICT_COLLECTION).doc(dictKey(row.ko, row.affiliation)).set({
    ko: row.ko,
    en: row.en,
    affiliation: row.affiliation,
    source,
    updatedAt: ops.serverTimestamp(),
  });
}
