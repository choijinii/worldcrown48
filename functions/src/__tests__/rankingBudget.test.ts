/**
 * LOAD-1 고침(2026-12-14 · 대표 결정) — 발표 크론의 다시 세기 예산과 증분 나눠 읽기 크기.
 *
 * LOAD-1 부하 시험에서 마지막 발표의 다시 세기 첫 조각이 400초(옛 예산)까지 돌아 여유선 270초를
 * 넘었다. 도우미와 같은 240초로 줄인다 — 남은 몫은 5분 도우미가 이어 센다.
 * 증분은 새 기록을 한 번에 다 올리지 않고 5,000건씩 나눠 읽는다(메모리 · 12시간 사이 기록 수와 무관).
 */
import { describe, expect, it } from "vitest";
import { HELPER_BUDGET_MS, INCREMENT_PAGE, RECOUNT_BUDGET_MS } from "../core/rankingAccumStore";

describe("차트 발표 예산 · 나눠 읽기 (LOAD-1 고침)", () => {
  it("발표 크론의 다시 세기 예산은 240초 — 도우미와 같고 여유선 270초 아래", () => {
    expect(RECOUNT_BUDGET_MS).toBe(240_000);
    expect(RECOUNT_BUDGET_MS).toBe(HELPER_BUDGET_MS);
    expect(RECOUNT_BUDGET_MS).toBeLessThan(270_000);
  });

  it("증분은 새 기록을 5,000건씩 나눠 읽는다", () => {
    expect(INCREMENT_PAGE).toBe(5_000);
  });
});
