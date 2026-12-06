/**
 * CARD-NO-1 — 크라운 카드 일련번호 순수 규칙(표기 · 등급 고르기 · 한국 시각 연도).
 * 저장(카운터 트랜잭션)은 tests/rules/card-serial.store.test.ts.
 */
import { describe, expect, it } from "vitest";
import { buildSerialFields, formatSerialLabel, pickSerialGrade, serialYearKST } from "../core/cardSerial";

describe("formatSerialLabel — No. 26-0000001", () => {
  it("연도 두 자리 + 7자리 숫자 · 등급 글자는 연도 뒤", () => {
    expect(formatSerialLabel(26, "", 1)).toBe("No. 26-0000001");
    expect(formatSerialLabel(26, "N", 2)).toBe("No. 26N-0000002");
    expect(formatSerialLabel(27, "T", 15)).toBe("No. 27T-0000015");
    expect(formatSerialLabel(26, "C", 120)).toBe("No. 26C-0000120");
    expect(formatSerialLabel(26, "A", 7)).toBe("No. 26A-0000007");
  });
  it("9,999,999 를 넘으면 자리 수가 늘어난다", () => {
    expect(formatSerialLabel(26, "", 9999999)).toBe("No. 26-9999999");
    expect(formatSerialLabel(26, "", 10000000)).toBe("No. 26-10000000");
  });
  it("연도는 늘 두 자리", () => {
    expect(formatSerialLabel(5, "", 1)).toBe("No. 05-0000001");
  });
});

describe("serialYearKST — 한국 시각 연도", () => {
  it("12/31 23:59:59 KST 는 그해 · 1/1 00:00 KST 는 새해", () => {
    expect(serialYearKST(new Date("2026-12-31T14:59:59Z"))).toEqual({ full: 2026, yy: 26 });
    expect(serialYearKST(new Date("2026-12-31T15:00:00Z"))).toEqual({ full: 2027, yy: 27 });
    expect(serialYearKST(new Date("2026-12-10T00:00:00+09:00"))).toEqual({ full: 2026, yy: 26 });
  });
});

describe("pickSerialGrade — 그 순간 가진 가장 높은 배지", () => {
  const at = Date.parse("2026-12-10T00:00:00Z");
  const before = new Date(at - 1000);
  const after = new Date(at + 1000);
  it("배지가 없으면 글자 없음", () => {
    expect(pickSerialGrade(undefined, at)).toBe("");
    expect(pickSerialGrade(null, at)).toBe("");
    expect(pickSerialGrade({}, at)).toBe("");
    expect(pickSerialGrade("x", at)).toBe("");
  });
  it("낮은 → 높은: 터쿼이즈 < 크림슨 < 앰버 < 네이비", () => {
    expect(pickSerialGrade({ turquoise: { earnedAt: before } }, at)).toBe("T");
    expect(pickSerialGrade({ turquoise: { earnedAt: before }, crimson: { earnedAt: before } }, at)).toBe("C");
    expect(pickSerialGrade({ turquoise: { earnedAt: before }, crimson: { earnedAt: before }, amber: { earnedAt: before } }, at)).toBe("A");
    expect(pickSerialGrade({ crimson: { earnedAt: before }, navy: { grantedAt: before, cohort: 1 } }, at)).toBe("N");
  });
  it("카드 시각보다 늦게 받은 배지는 뺀다 · 같은 시각은 포함", () => {
    expect(pickSerialGrade({ navy: { grantedAt: after } }, at)).toBe("");
    expect(pickSerialGrade({ turquoise: { earnedAt: before }, navy: { grantedAt: after } }, at)).toBe("T");
    expect(pickSerialGrade({ turquoise: { earnedAt: new Date(at) } }, at)).toBe("T");
  });
  it("받은 시각이 안 적힌 배지 칸은 뺀다(앰버는 시각이 적힐 때만 A)", () => {
    expect(pickSerialGrade({ amber: {} }, at)).toBe("");
    expect(pickSerialGrade({ amber: true, turquoise: { earnedAt: before } }, at)).toBe("T");
  });
  it("Firestore 시각 꼴을 읽는다", () => {
    expect(pickSerialGrade({ navy: { grantedAt: { toMillis: () => at - 5 } } }, at)).toBe("N");
    expect(pickSerialGrade({ turquoise: { earnedAt: { seconds: Math.floor(at / 1000) - 10, nanoseconds: 0 } } }, at)).toBe("T");
    expect(pickSerialGrade({ turquoise: { earnedAt: at - 1 } }, at)).toBe("T");
  });
});

describe("buildSerialFields", () => {
  it("연도 · 번호 · 글자 · 표시 글", () => {
    expect(buildSerialFields(new Date("2026-12-10T00:00:00Z"), { navy: { grantedAt: new Date("2026-12-03T00:00:00Z") } }, 2)).toEqual({
      serialYear: 26,
      serialNo: 2,
      serialGrade: "N",
      serialLabel: "No. 26N-0000002",
    });
  });
  it("등급 기준 시각을 따로 줄 수 있다(새 카드 = 매기는 순간)", () => {
    const at = new Date("2026-12-10T00:00:00Z");
    const badges = { turquoise: { earnedAt: new Date(at.getTime() + 500) } };
    expect(buildSerialFields(at, badges, 1).serialGrade).toBe("");
    expect(buildSerialFields(at, badges, 1, at.getTime() + 1000).serialLabel).toBe("No. 26T-0000001");
  });
});
