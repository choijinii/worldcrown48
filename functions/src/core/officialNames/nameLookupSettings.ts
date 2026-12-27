/**
 * 이름 검색비 한도 설정 — 판정(순수) · ENTRY-NAME 화면 PR A (원장 D-170 · 승인 문구 8 "이름 검색비 한 달 한도(달러)").
 * 저장 · 읽기는 nameLookupSettings 콜러블(관리자만). 쓰는 문서 = config/name_lookup(usdPer1000 은 그대로 둔다).
 */
import { maxQueries, type NameLookupConfig } from "./searchBudget";

export const BUDGET_MIN_USD = 1;
export const BUDGET_MAX_USD = 1000;

export function settingsView(cfg: NameLookupConfig, usedQueries: number): { monthlyBudgetUsd: number; reached: boolean } {
  return { monthlyBudgetUsd: cfg.monthlyBudgetUsd, reached: usedQueries >= maxQueries(cfg) };
}

export function planBudgetSave(data: unknown): { ok: true; monthlyBudgetUsd: number } | { ok: false } {
  const raw = (data as { monthlyBudgetUsd?: unknown } | null)?.monthlyBudgetUsd;
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number.NaN;
  if (!Number.isFinite(n) || n < BUDGET_MIN_USD || n > BUDGET_MAX_USD) return { ok: false };
  return { ok: true, monthlyBudgetUsd: Math.round(n * 100) / 100 };
}
