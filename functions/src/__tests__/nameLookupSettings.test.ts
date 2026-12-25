import { describe, expect, it } from "vitest";
import { planBudgetSave, settingsView } from "../core/officialNames/nameLookupSettings";

// ENTRY-NAME 화면 PR A (원장 D-170 · 승인 문구 8) — The Lab 첫 화면 맨 아래 "이름 검색비 한 달 한도(달러)".

describe("settingsView — 화면에 줄 값", () => {
  it("한도 · 이번 달 닿았는지(쓴 검색 수 ≥ 한도 검색 수)", () => {
    expect(settingsView({ monthlyBudgetUsd: 15, usdPer1000: 5 }, 100)).toEqual({ monthlyBudgetUsd: 15, reached: false });
    expect(settingsView({ monthlyBudgetUsd: 15, usdPer1000: 5 }, 3000)).toEqual({ monthlyBudgetUsd: 15, reached: true });
  });
});

describe("planBudgetSave — 저장 판정", () => {
  it("1~1000 달러(소수 둘째 자리까지) · 숫자 글자도 받는다", () => {
    expect(planBudgetSave({ monthlyBudgetUsd: 20 })).toEqual({ ok: true, monthlyBudgetUsd: 20 });
    expect(planBudgetSave({ monthlyBudgetUsd: "7.5" })).toEqual({ ok: true, monthlyBudgetUsd: 7.5 });
    expect(planBudgetSave({ monthlyBudgetUsd: 2.345 })).toEqual({ ok: true, monthlyBudgetUsd: 2.35 });
  });
  it("0 · 음수 · 1000 넘음 · 숫자 아님은 거절 — 실수로 한도가 사라지지 않게", () => {
    for (const v of [0, -1, 1001, "abc", null, undefined, Number.NaN]) expect(planBudgetSave({ monthlyBudgetUsd: v }).ok).toBe(false);
    expect(planBudgetSave(null).ok).toBe(false);
  });
});
