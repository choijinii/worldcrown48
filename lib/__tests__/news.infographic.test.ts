/**
 * NEWS-6 — 인포그래픽 새 모양 5가지의 자료 모양 · 계산 (lib/news/infographic.ts · 지시서 §3 · §5 · §11 유닛).
 */
import { describe, expect, it } from "vitest";
import {
  AI_INFOGRAPHIC_CHARTS,
  INFOGRAPHIC_CHARTS,
  aiFigureAllowed,
  barRows,
  columnRows,
  donutView,
  figureDataNumbers,
  figureShownNumbers,
  figureTexts,
  isInfographicBlock,
  itemLimit,
  lineGeometry,
  mapFigureText,
  pieSlices,
  ribbonRows,
  type InfographicBlock,
  type LineInfographic,
  type ListInfographic,
  type ValueInfographic,
} from "@/lib/news/infographic";

const items = [
  { label: "엔트리 A", value: 812, highlight: true },
  { label: "엔트리 B", value: 640 },
  { label: "엔트리 C", value: 590 },
];
const val = (chart: "bar" | "pie" | "ribbon" | "column" | "donut", extra: Partial<InfographicBlock> = {}) =>
  ({ type: "infographic", chart, title: "점수", items, ...extra }) as InfographicBlock;
const line = {
  type: "infographic",
  chart: "line",
  title: "5주 흐름",
  points: ["1주", "2주", "3주", "4주", "5주"],
  series: [
    { label: "엔트리 B", values: [620, 625, 615, 630, 640] },
    { label: "엔트리 C", values: [480, 500, 527.5, 520, 590] },
    { label: "엔트리 A", values: [520, 565, 605, 640, 812], highlight: true },
  ],
} as InfographicBlock;
const list = {
  type: "infographic",
  chart: "list",
  title: "세 줄 요약",
  items: [
    { label: "엔트리 A가 1위에 올랐습니다", text: "Crown Score 812점", highlight: true },
    { label: "2위와의 차이는 172점입니다", text: "" },
    { label: "참여 팬이 늘었습니다" },
  ],
} as InfographicBlock;

describe("종류 목록", () => {
  it("편집기 차례 = 막대 · 원 · 순위 리본 · 기둥 · 꺾은선 · 도넛 · 번호 목록 + NEWS-13 요약 카드 · 타임라인 · AI 도 같은 9가지(D-172 · 쪽지 D-183)", () => {
    expect(INFOGRAPHIC_CHARTS).toEqual(["bar", "pie", "ribbon", "column", "line", "donut", "list", "summary", "timeline"]);
    expect(AI_INFOGRAPHIC_CHARTS).toEqual(INFOGRAPHIC_CHARTS);
  });
  it("aiFigureAllowed — 숫자 그림 항목 2개 이상 · 꺾은선 가로 칸 2개 이상 · 번호 목록 요점 3개 이상", () => {
    const v = (n: number) => ({ type: "infographic", chart: "ribbon", title: "t", items: Array.from({ length: n }, (_, i) => ({ label: `x${i}`, value: i })) }) as InfographicBlock;
    const li = (n: number) => ({ type: "infographic", chart: "list", title: "t", items: Array.from({ length: n }, (_, i) => ({ label: `x${i}` })) }) as InfographicBlock;
    expect(aiFigureAllowed(v(1))).toBe(false);
    expect(aiFigureAllowed(v(2))).toBe(true);
    expect(aiFigureAllowed(li(2))).toBe(false);
    expect(aiFigureAllowed(li(3))).toBe(true);
    expect(aiFigureAllowed({ type: "infographic", chart: "line", title: "t", points: ["a", "b"], series: [{ label: "s", values: [1, 2] }] })).toBe(true);
  });
  it("항목 상한 — 값 그림 8 · 번호 목록 2~5 · 꺾은선 가로 칸 2~8", () => {
    expect(itemLimit("bar")).toEqual({ min: 2, max: 8 });
    expect(itemLimit("ribbon").max).toBe(8);
    // 기둥 — 390 에서 칸이 좁아 네 자리 숫자가 겹치므로 6(지시서 §3 자동 진행)
    expect(itemLimit("column")).toEqual({ min: 2, max: 6 });
    expect(itemLimit("donut")).toEqual({ min: 2, max: 8 });
    expect(itemLimit("list")).toEqual({ min: 2, max: 5 });
    expect(itemLimit("line")).toEqual({ min: 2, max: 8 });
  });
});

describe("모양 검사 isInfographicBlock", () => {
  it("다섯 새 모양의 맞는 자료는 통과", () => {
    for (const c of ["ribbon", "column", "donut"] as const) expect(isInfographicBlock(val(c))).toBe(true);
    expect(isInfographicBlock(line)).toBe(true);
    expect(isInfographicBlock(list)).toBe(true);
  });
  it("옛 막대 · 원은 그대로", () => {
    expect(isInfographicBlock(val("bar"))).toBe(true);
    expect(isInfographicBlock(val("pie"))).toBe(true);
    expect(isInfographicBlock({ ...val("pie"), items: [items[0]] })).toBe(false);
  });
  it("기둥 7개는 틀림(상한 6)", () => {
    expect(isInfographicBlock({ ...val("column"), items: Array.from({ length: 7 }, (_, i) => ({ label: `${i}`, value: i + 1 })) })).toBe(false);
    expect(isInfographicBlock({ ...val("column"), items: Array.from({ length: 6 }, (_, i) => ({ label: `${i}`, value: i + 1 })) })).toBe(true);
  });
  it("모르는 종류 · 도넛 합 0 · 숫자 없는 값 그림은 틀림", () => {
    expect(isInfographicBlock({ ...val("bar"), chart: "radar" })).toBe(false);
    expect(isInfographicBlock({ ...val("donut"), items: [{ label: "a", value: 0 }, { label: "b", value: 0 }] })).toBe(false);
    expect(isInfographicBlock({ ...val("column"), items: [{ label: "a" }] })).toBe(false);
  });
  it("꺾은선 — 점 수와 가로 칸 수가 다르면 · 선 0개 · 선 4개 · 가로 칸 1개 · 빈 가로 칸 이름은 틀림", () => {
    const l = line as LineInfographic;
    expect(isInfographicBlock({ ...l, series: [{ label: "x", values: [1, 2] }] })).toBe(false);
    expect(isInfographicBlock({ ...l, series: [] })).toBe(false);
    expect(isInfographicBlock({ ...l, series: [...l.series, { label: "d", values: [1, 2, 3, 4, 5] }] })).toBe(false);
    expect(isInfographicBlock({ ...l, points: ["1주"], series: [{ label: "x", values: [1] }] })).toBe(false);
    expect(isInfographicBlock({ ...l, points: ["1주", " ", "3주", "4주", "5주"] })).toBe(false);
    expect(isInfographicBlock({ ...l, points: Array.from({ length: 9 }, (_, i) => `${i}`), series: [{ label: "x", values: Array(9).fill(1) }] })).toBe(false);
  });
  it("번호 목록 — 6개 · 빈 제목 · 숫자 칸이 있으면 틀림", () => {
    const li = list as ListInfographic;
    expect(isInfographicBlock({ ...li, items: Array.from({ length: 6 }, (_, i) => ({ label: `줄 ${i}` })) })).toBe(false);
    expect(isInfographicBlock({ ...li, items: [{ label: " " }, { label: "b" }] })).toBe(false);
    expect(isInfographicBlock({ ...li, items: [{ label: "a", value: 3 }, { label: "b" }] })).toBe(false);
  });
});

describe("순위 리본 · 기둥", () => {
  it("리본 띠 길이 = 막대와 같은 계산 · 번호 01 02 03 자동 · 강조", () => {
    const rows = ribbonRows(val("ribbon") as ValueInfographic);
    expect(rows.map((r) => r.rank)).toEqual(["01", "02", "03"]);
    expect(rows.map((r) => r.pct)).toEqual(barRows(val("bar") as ValueInfographic).map((r) => r.pct));
    expect(rows.map((r) => r.pct)).toEqual([100, 78.8, 72.7]);
    expect(rows.map((r) => r.highlight)).toEqual([true, false, false]);
  });
  it("기둥 높이 = 숫자 비율(기준값이 있으면 그 값)", () => {
    expect(columnRows(val("column") as ValueInfographic).map((r) => r.pct)).toEqual([100, 78.8, 72.7]);
    expect(columnRows(val("column", { max: 1000 }) as ValueInfographic).map((r) => r.pct)).toEqual([81.2, 64, 59]);
  });
});

describe("도넛", () => {
  it("조각 = 원과 같은 백분율 · 강조 항목이 어두운 금색 · 나머지는 남색 · 청록 · 옅은 회색(시안) 차례", () => {
    const v = donutView(val("donut") as ValueInfographic);
    expect(v.slices.map((s) => s.pct)).toEqual(pieSlices(val("pie") as ValueInfographic).map((s) => s.pct));
    expect(v.slices.map((s) => s.color)).toEqual(["var(--color-gold-ink)", "var(--color-royal)", "var(--color-turquoise)"]);
    expect(v.center).toEqual({ label: "엔트리 A", pct: v.slices[0].pct });
    const four = donutView(val("donut", { items: [...items, { label: "그 외", value: 468 }] }) as ValueInfographic);
    expect(four.slices[3].color).toBe("var(--color-border-light)");
  });
  it("강조가 없으면 가운데 = 가장 큰 항목 · 금색 조각 없음", () => {
    const v = donutView(val("donut", { items: [{ label: "a", value: 10 }, { label: "b", value: 30 }, { label: "c", value: 20 }] }) as ValueInfographic);
    expect(v.center.label).toBe("b");
    expect(v.center.pct).toBe(50);
    expect(v.slices.map((s) => s.color)).not.toContain("var(--color-gold-ink)");
  });
  it("고리 길이(stroke-dasharray) — 둘레 비율로 · 합이 둘레", () => {
    const v = donutView(val("donut") as ValueInfographic);
    const sum = v.slices.reduce((s, x) => s + x.dash, 0);
    expect(sum).toBeCloseTo(v.circumference, 1);
    expect(v.slices[1].offset).toBeCloseTo(-v.slices[0].dash, 5);
  });
});

describe("꺾은선 lineGeometry", () => {
  const g = lineGeometry(line as LineInfographic, 548);
  it("눈금 3개 — 값 범위에서 계산(시안: 400 · 600 · 800) · 아래에서 위로 y 170 · 110 · 50", () => {
    expect(g.ticks.map((t) => t.text)).toEqual(["400", "600", "800"]);
    expect(g.ticks.map((t) => t.y)).toEqual([170, 110, 50]);
  });
  it("점 자리 — 첫 점 x = 왼쪽 40 · 마지막 = 오른쪽 끝 · 812 → y 46.4(시안)", () => {
    const a = g.lines[2];
    expect(a.points[0].x).toBe(40);
    expect(a.points[4].x).toBe(g.plotRight);
    expect(a.points[4].y).toBeCloseTo(46.4, 1);
    expect(g.xLabels.map((x) => x.text)).toEqual(["1주", "2주", "3주", "4주", "5주"]);
  });
  it("선 끝 = '이름 숫자'(마지막 값) · 강조 선은 굵은 어두운 금색 · 나머지 남색 · 청록", () => {
    expect(g.lines.map((l) => l.end.text)).toEqual(["엔트리 B 640", "엔트리 C 590", "엔트리 A 812"]);
    expect(g.lines.map((l) => l.color)).toEqual(["var(--color-royal)", "var(--color-turquoise)", "var(--color-gold-ink)"]);
    expect(g.lines[2].width).toBeGreaterThan(g.lines[0].width);
  });
  it("끝 이름은 서로 겹치지 않는다(15 이상 떨어짐) · 그림 안", () => {
    const ys = g.lines.map((l) => l.end.labelY).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i += 1) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(15);
    for (const y of ys) {
      expect(y).toBeGreaterThan(10);
      expect(y).toBeLessThan(g.height);
    }
  });
  it("모든 점이 그림 위아래 안 · 값이 모두 같아도 · 0 이어도", () => {
    for (const ln of [line, { ...line, series: [{ label: "x", values: [5, 5, 5, 5, 5] }] }, { ...line, series: [{ label: "x", values: [0, 0, 0, 0, 0] }] }] as InfographicBlock[]) {
      const gg = lineGeometry(ln as LineInfographic, 548);
      for (const l of gg.lines) for (const p of l.points) {
        expect(p.y).toBeGreaterThanOrEqual(40);
        expect(p.y).toBeLessThanOrEqual(170);
      }
    }
  });
  it("범위가 눈금을 크게 넘으면 눈금 간격을 넓힌다(380 ~ 780)", () => {
    const gg = lineGeometry({ ...line, series: [{ label: "x", values: [380, 500, 600, 700, 780] }] } as LineInfographic, 548);
    const top = gg.ticks[2];
    expect(Number(top.text)).toBeGreaterThanOrEqual(780 * 0.97);
  });
  it("좁은 폭(320)도 같은 계산 · 오른쪽 끝이 폭 안", () => {
    const gg = lineGeometry(line as LineInfographic, 320);
    expect(gg.width).toBe(320);
    expect(gg.plotRight).toBeLessThan(320);
    expect(gg.plotRight).toBeGreaterThan(40 + 120);
  });
});

describe("검사가 읽는 숫자 · 글자", () => {
  it("보이는 숫자 — 값 그림 = 값 · 꺾은선 = 선 끝 마지막 값 · 목록 = 없음", () => {
    expect(figureShownNumbers(val("ribbon"))).toEqual([812, 640, 590]);
    expect(figureShownNumbers(val("donut"))).toEqual([812, 640, 590]);
    expect(figureShownNumbers(line)).toEqual([640, 590, 812]);
    expect(figureShownNumbers(list)).toEqual([]);
  });
  it("세 언어 맞대기 숫자 — 꺾은선은 모든 점", () => {
    expect(figureDataNumbers(line)).toHaveLength(15);
    expect(figureDataNumbers(val("column"))).toEqual([812, 640, 590]);
    expect(figureDataNumbers(list)).toEqual([]);
  });
  it("글자 — 목록 제목 · 덧붙이는 글은 본문 글(prose) · 꺾은선 가로 칸 · 선 이름은 이름(labels)", () => {
    expect(figureTexts(list).prose).toEqual(
      expect.arrayContaining(["엔트리 A가 1위에 올랐습니다", "Crown Score 812점", "2위와의 차이는 172점입니다"]),
    );
    expect(figureTexts(line).labels).toEqual(["1주", "2주", "3주", "4주", "5주", "엔트리 B", "엔트리 C", "엔트리 A"]);
    expect(figureTexts(val("ribbon")).labels).toEqual(["엔트리 A", "엔트리 B", "엔트리 C"]);
  });
  it("mapFigureText — 글자만 바꾸고 숫자 · 종류 · 강조는 그대로", () => {
    const up = (s: string) => s.replace("엔트리", "Entry").replace("주", "w");
    const l = mapFigureText(line, up) as LineInfographic;
    expect(l.points[0]).toBe("1w");
    expect(l.series[2]).toEqual({ label: "Entry A", values: [520, 565, 605, 640, 812], highlight: true });
    const li = mapFigureText(list, up) as ListInfographic;
    expect(li.items[0]).toEqual({ label: "Entry A가 1위에 올랐습니다", text: "Crown Score 812점", highlight: true });
    const r = mapFigureText(val("ribbon"), up) as ValueInfographic;
    expect(r.items[0]).toEqual({ label: "Entry A", value: 812, highlight: true });
  });
});
