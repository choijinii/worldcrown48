/**
 * LOCKER-1 PR A — 프로필 순수 규칙(지시서 §4-1 · §4-3).
 *   표시 이름 = 2~24자 · 한글 · 영문 · 숫자만 · 개인 설정 마친 시각 = 이름 + 관심 카테고리가 처음 갖춰질 때 한 번.
 */
import { describe, expect, it } from "vitest";
import {
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  FAVORITE_CATEGORIES_MAX,
  isProfileComplete,
  normalizeDisplayName,
  profileInitial,
  shouldStampProfileComplete,
  validateDisplayName,
} from "@/lib/locker/profile";
import { DISPLAY_NAME_BAD, DISPLAY_NAME_NORMALIZE, DISPLAY_NAME_OK } from "@/lib/locker/displayNameCases";

describe("validateDisplayName", () => {
  it("2~24자", () => {
    expect(DISPLAY_NAME_MIN).toBe(2);
    expect(DISPLAY_NAME_MAX).toBe(24);
    expect(validateDisplayName("")).toBe("short");
    expect(validateDisplayName("가")).toBe("short");
    expect(validateDisplayName("가나")).toBe("ok");
    expect(validateDisplayName("a".repeat(24))).toBe("ok");
    expect(validateDisplayName("a".repeat(25))).toBe("long");
  });
  it("한글 · 영문 · 숫자 섞어도 된다", () => {
    for (const s of ["새벽별", "Haneul", "팬48", "Star7별", "ÁNGELa"]) expect(validateDisplayName(s), s).toBe("ok");
  });
  it("기호 · 이모지는 안 된다", () => {
    for (const s of ["a_b", "hi!", "별⭐", "a.b", "<b>", "Jinii!"]) expect(validateDisplayName(s), s).toBe("chars");
  });
  it("앞뒤 공백은 잘라서 본다", () => {
    expect(validateDisplayName("  새벽별 ")).toBe("ok");
    expect(validateDisplayName(" 가 ")).toBe("short");
  });
  it("이모지 한 개는 한 글자로 센다(서로게이트 쌍)", () => {
    expect(validateDisplayName("가😀")).toBe("chars");
  });
});

// LOCKER-FIX-2 — 낱말 사이 띄어쓰기 한 칸 허용(대표 눈검사 2026-12-07). 규칙 시험과 같은 표.
describe("표시 이름 띄어쓰기 (LOCKER-FIX-2)", () => {
  it("낱말 사이 띄어쓰기 한 칸은 된다 — 통과 표", () => {
    for (const s of DISPLAY_NAME_OK) expect(validateDisplayName(s), s).toBe("ok");
  });
  it("거절 표는 그대로 막힌다", () => {
    for (const s of DISPLAY_NAME_BAD) expect(validateDisplayName(s), s).not.toBe("ok");
  });
  it("앞뒤 공백은 지우고 이어진 공백은 한 칸으로 줄인다", () => {
    for (const [raw, saved] of DISPLAY_NAME_NORMALIZE) {
      expect(normalizeDisplayName(raw), raw).toBe(saved);
      expect(validateDisplayName(raw), raw).toBe("ok");
    }
  });
  it("정리된 글자는 다시 정리해도 그대로다", () => {
    for (const s of DISPLAY_NAME_OK) expect(normalizeDisplayName(s), s).toBe(s);
  });
  it("공백만 있거나 한 글자 + 공백이면 짧음", () => {
    for (const s of ["   ", "가 ", " a", "\t"]) expect(validateDisplayName(s), JSON.stringify(s)).toBe("short");
  });
  it("글자 수는 정리한 뒤 공백을 포함해 센다", () => {
    expect(validateDisplayName("a".repeat(12) + " " + "b".repeat(11))).toBe("ok"); // 24자
    expect(validateDisplayName("a".repeat(12) + " " + "b".repeat(12))).toBe("long"); // 25자
    expect(validateDisplayName("a".repeat(12) + "    " + "b".repeat(11))).toBe("ok"); // 정리하면 24자
  });
  it("띄어쓰기 있는 이름도 개인 설정을 마친 것으로 본다", () => {
    expect(isProfileComplete({ displayName: "Hyunjin Choi", favoriteCategories: ["KPOP"] })).toBe(true);
  });
});

describe("개인 설정 마친 시각", () => {
  it("이름과 관심 카테고리 1개 이상이 있어야 마친 것", () => {
    expect(isProfileComplete({ displayName: "새벽별", favoriteCategories: ["KPOP"] })).toBe(true);
    expect(isProfileComplete({ displayName: "새벽별", favoriteCategories: [] })).toBe(false);
    expect(isProfileComplete({ displayName: "가", favoriteCategories: ["KPOP"] })).toBe(false);
    expect(isProfileComplete({ favoriteCategories: ["KPOP"] })).toBe(false);
  });
  it("처음 갖춰지는 저장에서만 찍는다 — 이미 찍혔으면 다시 찍지 않는다", () => {
    const next = { displayName: "새벽별", favoriteCategories: ["KPOP"] };
    expect(shouldStampProfileComplete(null, next)).toBe(true);
    expect(shouldStampProfileComplete({ displayName: "새벽별" }, next)).toBe(true);
    expect(shouldStampProfileComplete({ displayName: "새벽별", favoriteCategories: ["KPOP"], profileCompletedAt: 1 }, next)).toBe(false);
    expect(shouldStampProfileComplete(null, { displayName: "새벽별", favoriteCategories: [] })).toBe(false);
  });
  it("관심 카테고리 상한", () => {
    expect(FAVORITE_CATEGORIES_MAX).toBe(20);
  });
});

describe("profileInitial — 사진 없을 때 동그라미 글자", () => {
  it("첫 글자(영문은 대문자) · 비면 ?", () => {
    expect(profileInitial("새벽별")).toBe("새");
    expect(profileInitial("haneul")).toBe("H");
    expect(profileInitial("")).toBe("?");
    expect(profileInitial(undefined)).toBe("?");
  });
});
