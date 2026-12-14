/**
 * NEWS-4 PR 3 — 기사 본문 그림 블록(막대 · 원)의 자료 모양과 계산 (대표 결정 2026-12-10 "가").
 * 숫자에서 막대 길이 · 원 조각을 코드가 계산한다. AI 채우기 · 발행 전 숫자 검사는 PR 4.
 */
import { describe, expect, it } from "vitest";
import {
  INFOGRAPHIC_MAX_ITEMS,
  barRows,
  formatInfographicValue,
  isInfographicBlock,
  pieGradient,
  pieSlices,
  type InfographicBlock,
  type ValueInfographic,
} from "@/lib/news/infographic";

const bar = (over: Partial<ValueInfographic> = {}): ValueInfographic => ({
  type: "infographic",
  chart: "bar",
  title: "올해의 아티스트 · 이번 주 Crown Score",
  desc: "0~1000 · 12.04 09:00 발표",
  note: "금색 = 이번 주 새로 윗자리에 든 엔트리",
  max: 1000,
  items: [
    { label: "엔트리 A", value: 812 },
    { label: "엔트리 B", value: 744 },
    { label: "엔트리 C", value: 701, highlight: true },
  ],
  ...over,
});

const pie = (over: Partial<ValueInfographic> = {}): ValueInfographic => ({
  type: "infographic",
  chart: "pie",
  title: "분야별 발표 차트",
  items: [
    { label: "K-POP", value: 46 },
    { label: "크리에이터", value: 31 },
    { label: "그 밖", value: 23 },
  ],
  ...over,
});

describe("isInfographicBlock — 자료 모양", () => {
  it("막대 · 원 그림을 받는다", () => {
    expect(isInfographicBlock(bar())).toBe(true);
    expect(isInfographicBlock(pie())).toBe(true);
  });

  it("설명 · 아래 설명 · 기준값은 없어도 된다", () => {
    expect(isInfographicBlock({ type: "infographic", chart: "bar", title: "t", items: [{ label: "a", value: 1 }] })).toBe(true);
  });

  it.each([
    ["다른 종류의 블록", { type: "paragraph", text: "x" }],
    ["모르는 그림 종류", bar({ chart: "line" as never })],
    ["제목 없음", bar({ title: "  " })],
    ["항목 없음", bar({ items: [] })],
    ["항목이 너무 많음", bar({ items: Array.from({ length: INFOGRAPHIC_MAX_ITEMS + 1 }, (_, i) => ({ label: `e${i}`, value: i })) })],
    ["이름 없는 항목", bar({ items: [{ label: "", value: 3 }] })],
    ["숫자가 아닌 값", bar({ items: [{ label: "a", value: "812" as never }] })],
    ["음수", bar({ items: [{ label: "a", value: -1 }] })],
    ["끝없는 수", bar({ items: [{ label: "a", value: Number.POSITIVE_INFINITY }] })],
    ["0 이하 기준값", bar({ max: 0 })],
    ["원 그림 항목 하나", pie({ items: [{ label: "a", value: 5 }] })],
    ["원 그림 합이 0", pie({ items: [{ label: "a", value: 0 }, { label: "b", value: 0 }] })],
    ["null", null],
  ])("%s 은 받지 않는다", (_name, v) => {
    expect(isInfographicBlock(v)).toBe(false);
  });
});

describe("barRows — 막대 길이", () => {
  it("기준값(max)이 있으면 그 값에 대한 비율", () => {
    expect(barRows(bar()).map((r) => r.pct)).toEqual([81.2, 74.4, 70.1]);
  });

  it("기준값이 없으면 가장 큰 항목이 100", () => {
    const rows = barRows(bar({ max: undefined, items: [{ label: "a", value: 50 }, { label: "b", value: 25 }] }));
    expect(rows.map((r) => r.pct)).toEqual([100, 50]);
  });

  it("기준값을 넘는 숫자는 100 에서 멈춘다", () => {
    expect(barRows(bar({ max: 100, items: [{ label: "a", value: 250 }] }))[0].pct).toBe(100);
  });

  it("모두 0 이면 길이 0", () => {
    expect(barRows(bar({ max: undefined, items: [{ label: "a", value: 0 }] }))[0].pct).toBe(0);
  });

  it("이름 · 보이는 숫자 · 강조를 그대로 넘긴다", () => {
    expect(barRows(bar())[2]).toEqual({ label: "엔트리 C", value: 701, text: "701", pct: 70.1, highlight: true });
    expect(barRows(bar())[0].highlight).toBe(false);
  });
});

describe("pieSlices — 원 조각", () => {
  it("합에 대한 백분율(정수) · 시작과 끝", () => {
    expect(pieSlices(pie())).toEqual([
      { label: "K-POP", pct: 46, from: 0, to: 46, tone: 0 },
      { label: "크리에이터", pct: 31, from: 46, to: 77, tone: 1 },
      { label: "그 밖", pct: 23, from: 77, to: 100, tone: 2 },
    ]);
  });

  it("반올림해도 합은 언제나 100", () => {
    const s = pieSlices(pie({ items: [{ label: "a", value: 1 }, { label: "b", value: 1 }, { label: "c", value: 1 }] }));
    expect(s.map((x) => x.pct)).toEqual([34, 33, 33]);
    expect(s[s.length - 1].to).toBe(100);
  });

  it("값이 백분율이 아니어도 합으로 나눈다", () => {
    expect(pieSlices(pie({ items: [{ label: "a", value: 30 }, { label: "b", value: 10 }] })).map((x) => x.pct)).toEqual([75, 25]);
  });
});

describe("pieGradient — 원 그림 색 띠", () => {
  it("조각마다 색 · 시작% · 끝%", () => {
    expect(pieGradient(pieSlices(pie()), ["var(--a)", "var(--b)", "var(--c)"])).toBe(
      "conic-gradient(var(--a) 0% 46%, var(--b) 46% 77%, var(--c) 77% 100%)",
    );
  });

  it("색이 모자라면 처음부터 다시 돈다", () => {
    const g = pieGradient(pieSlices(pie()), ["var(--a)", "var(--b)"]);
    expect(g).toBe("conic-gradient(var(--a) 0% 46%, var(--b) 46% 77%, var(--a) 77% 100%)");
  });
});

describe("formatInfographicValue — 보이는 숫자", () => {
  it("정수는 그대로 · 소수는 한 자리", () => {
    expect(formatInfographicValue(812)).toBe("812");
    expect(formatInfographicValue(46.25)).toBe("46.3");
    expect(formatInfographicValue(0)).toBe("0");
  });
});
