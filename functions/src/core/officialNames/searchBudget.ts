/**
 * searchBudget — 이름 찾기 웹 검색의 한 달 비용 한도 (원장 D-170 · 대표 2026-12-21 보탤 것 ①).
 *
 * 설정 `config/name_lookup` 의 monthlyBudgetUsd(기본 15) · usdPer1000(기본 5)로 한 달에 할 수 있는 검색 수를 정한다.
 * 한 달 = 한국 시각 달. 한도에 닿으면 그 달은 검색하지 않고 "끝까지 못 찾음"과 같게 처리한다.
 */
export interface NameLookupConfig {
  monthlyBudgetUsd: number;
  usdPer1000: number;
}

export const NAME_LOOKUP_DEFAULTS: NameLookupConfig = { monthlyBudgetUsd: 15, usdPer1000: 5 };

const pos = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback);

/** 설정 문서 → 값. 못 읽는 칸은 기본값(실수로 한도가 사라지지 않게). */
export function readLookupConfig(raw: unknown): NameLookupConfig {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    monthlyBudgetUsd: pos(r.monthlyBudgetUsd, NAME_LOOKUP_DEFAULTS.monthlyBudgetUsd),
    usdPer1000: pos(r.usdPer1000, NAME_LOOKUP_DEFAULTS.usdPer1000),
  };
}

/** 한국 시각 달 "YYYY-MM" — 사용량 문서 id. */
export function monthKey(nowMs: number): string {
  return new Date(nowMs + 9 * 3600_000).toISOString().slice(0, 7);
}

export function maxQueries(cfg: NameLookupConfig): number {
  return Math.floor((cfg.monthlyBudgetUsd / cfg.usdPer1000) * 1000);
}

/** 이번 달 이미 used 번 썼을 때 want 번 중 몇 번을 허락하는가 · 한도에 닿는가. */
export function planBudget(used: number, want: number, cfg: NameLookupConfig): { allowed: number; reached: boolean } {
  const max = maxQueries(cfg);
  const allowed = Math.max(0, Math.min(want, max - used));
  return { allowed, reached: used + want > max };
}
