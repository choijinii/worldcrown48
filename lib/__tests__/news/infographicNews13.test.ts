/**
 * NEWS-13(원장 쪽지 D-183) — 새 그릇 요약 카드(summary) · 타임라인(timeline)의 형식 · 날짜 · 거름 규칙.
 * 보탬(코워크 대조 2026-12-29): ① 글에 없는 숫자는 모양에 따라 — 항목만 빼기(막대 · 기둥 · 순위 리본 · 요약 카드 · 타임라인 · 번호 목록)
 * · 통째로 빼기(원 · 도넛 · 꺾은선) · 빼고 나서 최소 개수 미만이면 통째로 ② 타임라인 날짜 모양이 섞이면 틀린 모양.
 */
import { describe, expect, it } from "vitest";
import {
  AI_INFOGRAPHIC_CHARTS,
  INFOGRAPHIC_CHARTS,
  aiFigureAllowed,
  figureDataNumbers,
  figureDateNumbers,
  figureShownNumbers,
  figureTexts,
  formatTimelineDate,
  isInfographicBlock,
  itemLimit,
  mapFigureText,
  parseTimelineDate,
  pruneFigureToText,
  sortedTimelineEvents,
  timelineDateInput,
  type InfographicBlock,
  type SummaryInfographic,
  type TimelineInfographic,
} from "@/lib/news/infographic";

const summary = (over: Partial<SummaryInfographic> = {}): SummaryInfographic => ({
  type: "infographic",
  chart: "summary",
  title: "메모리즈크루 한눈에",
  items: [
    { value: 1, unit: "위", label: "이번 주 차트", highlight: true },
    { value: 11, unit: "회", label: "연속 1위", note: "발표 기준" },
    { value: 5, unit: "년", label: "만의 기록" },
  ],
  ...over,
});

const timeline = (over: Partial<TimelineInfographic> = {}): TimelineInfographic => ({
  type: "infographic",
  chart: "timeline",
  title: "대회 흐름",
  events: [
    { date: { y: 2026, m: 11, d: 26 }, title: "런칭" },
    { date: { y: 2026, m: 12, d: 3 }, title: "첫 발표", note: "48강" },
    { date: { y: 2026, m: 12, d: 31 }, title: "마감" },
  ],
  ...over,
});

describe("9가지 그릇", () => {
  it("종류 줄은 지금 7가지 뒤에 요약 카드 · 타임라인을 더한다 · AI 도 9가지", () => {
    expect(INFOGRAPHIC_CHARTS).toEqual(["bar", "pie", "ribbon", "column", "line", "donut", "list", "summary", "timeline"]);
    expect(AI_INFOGRAPHIC_CHARTS).toEqual(INFOGRAPHIC_CHARTS);
  });
  it("항목 수 — 요약 카드 2~4 · 타임라인 3~6", () => {
    expect(itemLimit("summary")).toEqual({ min: 2, max: 4 });
    expect(itemLimit("timeline")).toEqual({ min: 3, max: 6 });
  });
});

describe("요약 카드 형식", () => {
  it("맞는 것", () => expect(isInfographicBlock(summary())).toBe(true));
  it("항목 1개 · 5개는 틀림(2~4)", () => {
    const it5 = Array.from({ length: 5 }, (_, i) => ({ value: i + 1, unit: "회", label: `항목 ${i}` }));
    expect(isInfographicBlock(summary({ items: summary().items.slice(0, 1) }))).toBe(false);
    expect(isInfographicBlock(summary({ items: it5 }))).toBe(false);
    expect(isInfographicBlock(summary({ items: it5.slice(0, 4) }))).toBe(true);
  });
  it("강조는 하나까지", () => {
    const items = summary().items.map((x) => ({ ...x, highlight: true }));
    expect(isInfographicBlock(summary({ items }))).toBe(false);
  });
  it("숫자가 아니거나 · 이름이 비면 틀림 · 단위는 글자(빈 글자 허용)", () => {
    expect(isInfographicBlock(summary({ items: [{ value: Number.NaN, unit: "위", label: "a" }, summary().items[1]] }))).toBe(false);
    expect(isInfographicBlock(summary({ items: [{ value: 1, unit: "위", label: " " }, summary().items[1]] }))).toBe(false);
    expect(isInfographicBlock(summary({ items: [{ value: 1, unit: "", label: "a" }, summary().items[1]] }))).toBe(true);
    expect(isInfographicBlock(summary({ items: [{ value: 1, label: "a" } as never, summary().items[1]] }))).toBe(false);
  });
});

describe("타임라인 형식", () => {
  it("맞는 것 · 연도 없는 날짜끼리도 맞다", () => {
    expect(isInfographicBlock(timeline())).toBe(true);
    const noYear = timeline().events.map((e) => ({ ...e, date: { m: e.date.m, d: e.date.d } }));
    expect(isInfographicBlock(timeline({ events: noYear }))).toBe(true);
  });
  it("사건 2개 · 7개는 틀림(3~6)", () => {
    const ev = (i: number) => ({ date: { y: 2026, m: 1 + i }, title: `사건 ${i}` });
    expect(isInfographicBlock(timeline({ events: [ev(0), ev(1)] }))).toBe(false);
    expect(isInfographicBlock(timeline({ events: [0, 1, 2, 3, 4, 5, 6].map(ev) }))).toBe(false);
    expect(isInfographicBlock(timeline({ events: [0, 1, 2, 3, 4, 5].map(ev) }))).toBe(true);
  });
  it("보탬 ② — 날짜 모양이 섞이면(연도 있음 · 없음) 틀림", () => {
    const events = timeline().events.map((e, i) => (i === 1 ? { ...e, date: { m: 12, d: 3 } } : e));
    expect(isInfographicBlock(timeline({ events }))).toBe(false);
  });
  it("날짜 범위 — 월 1~12 · 일은 그 달 안 · 일만 있거나 빈 날짜는 틀림 · 2월 30일 틀림", () => {
    const at = (date: Record<string, number>) => timeline({ events: [{ date, title: "x" }, ...timeline().events.slice(1)] });
    expect(isInfographicBlock(at({ y: 2026, m: 13 }))).toBe(false);
    expect(isInfographicBlock(at({ y: 2026, m: 2, d: 30 }))).toBe(false);
    expect(isInfographicBlock(at({ y: 2026, d: 3 }))).toBe(false);
    expect(isInfographicBlock(at({}))).toBe(false);
    expect(isInfographicBlock(at({ y: 2026 }))).toBe(true);
    expect(isInfographicBlock(at({ y: 2026, m: 2, d: 28 }))).toBe(true);
  });
});

describe("타임라인 날짜", () => {
  it("시간 순서로 정렬(넣은 차례가 거꾸로여도)", () => {
    const rev = timeline({ events: [...timeline().events].reverse() });
    expect(sortedTimelineEvents(rev).map((e) => e.title)).toEqual(["런칭", "첫 발표", "마감"]);
    const noYear = [
      { date: { m: 12, d: 3 }, title: "b" },
      { date: { m: 1 }, title: "a" },
      { date: { m: 12, d: 31 }, title: "c" },
    ];
    expect(sortedTimelineEvents(timeline({ events: noYear })).map((e) => e.title)).toEqual(["a", "b", "c"]);
  });
  it("언어마다 날짜 글자 — 지면이 적는다", () => {
    expect(formatTimelineDate({ y: 2026, m: 12, d: 3 }, "ko")).toBe("2026년 12월 3일");
    expect(formatTimelineDate({ y: 2026, m: 12, d: 3 }, "en")).toBe("December 3, 2026");
    expect(formatTimelineDate({ y: 2026, m: 12, d: 3 }, "es")).toBe("3 de diciembre de 2026");
    expect(formatTimelineDate({ m: 12, d: 3 }, "en")).toBe("December 3");
    expect(formatTimelineDate({ y: 2026, m: 12 }, "es")).toBe("diciembre de 2026");
    expect(formatTimelineDate({ y: 2026 }, "ko")).toBe("2026년");
    expect(formatTimelineDate({ m: 12 }, "ko")).toBe("12월");
  });
  it("편집기 '날짜' 칸 — 2026.12.3 · 2026.12 · 12.3 · 앞 숫자 네 자리 = 연도", () => {
    expect(parseTimelineDate("2026.12.3")).toEqual({ y: 2026, m: 12, d: 3 });
    expect(parseTimelineDate(" 2026.12 ")).toEqual({ y: 2026, m: 12 });
    expect(parseTimelineDate("12.3")).toEqual({ m: 12, d: 3 });
    expect(parseTimelineDate("2026")).toEqual({ y: 2026 });
    expect(parseTimelineDate("12")).toEqual({ m: 12 });
    expect(parseTimelineDate("2026.13")).toBeNull();
    expect(parseTimelineDate("12월 3일")).toBeNull();
    expect(parseTimelineDate("")).toBeNull();
    expect(timelineDateInput({ y: 2026, m: 12, d: 3 })).toBe("2026.12.3");
    expect(timelineDateInput({ m: 12, d: 3 })).toBe("12.3");
  });
});

describe("검사 · 번역이 읽는 숫자와 글자", () => {
  it("요약 카드 — 보이는 숫자 = 값 · 글자 = 이름 · 단위 · 덧붙이는 글", () => {
    expect(figureShownNumbers(summary())).toEqual([1, 11, 5]);
    expect(figureDataNumbers(summary())).toEqual([1, 11, 5]);
    expect(figureDateNumbers(summary())).toEqual([]);
    const t = figureTexts(summary());
    expect(t.labels).toEqual(expect.arrayContaining(["이번 주 차트", "위", "회"]));
    expect(t.prose).toEqual(expect.arrayContaining(["발표 기준"]));
  });
  it("타임라인 — 보이는 숫자 없음(날짜는 따로) · 날짜 숫자 · 글자 = 사건 제목 · 덧붙이는 글", () => {
    expect(figureShownNumbers(timeline())).toEqual([]);
    expect(figureDateNumbers(timeline())).toEqual([2026, 11, 26, 2026, 12, 3, 2026, 12, 31]);
    expect(figureTexts(timeline()).prose).toEqual(expect.arrayContaining(["런칭", "첫 발표", "48강"]));
  });
  it("글자만 바꾼다 — 숫자 · 날짜 · 강조는 그대로", () => {
    const s = mapFigureText(summary(), (x) => `[${x}]`) as SummaryInfographic;
    expect(s.items[0]).toEqual({ value: 1, unit: "[위]", label: "[이번 주 차트]", highlight: true });
    expect(s.items[1].note).toBe("[발표 기준]");
    const tl = mapFigureText(timeline(), (x) => `[${x}]`) as TimelineInfographic;
    expect(tl.events[1]).toEqual({ date: { y: 2026, m: 12, d: 3 }, title: "[첫 발표]", note: "[48강]" });
  });
});

describe("AI 최소 개수", () => {
  it("요약 카드 2 · 타임라인 3", () => {
    expect(aiFigureAllowed(summary({ items: summary().items.slice(0, 2) }))).toBe(true);
    expect(aiFigureAllowed(timeline())).toBe(true);
  });
});

describe("보탬 ① 거름 — 글에 없는 숫자는 모양에 따라", () => {
  const inText = (nums: number[]) => ({ number: (n: number) => nums.includes(n), date: (n: number) => nums.includes(n) });
  const value = (chart: string, values: number[]) =>
    ({ type: "infographic", chart, title: "t", items: values.map((v, i) => ({ label: `L${i}`, value: v })) }) as InfographicBlock;

  it("막대 · 기둥 — 그 항목만 뺀다", () => {
    for (const chart of ["bar", "column"]) {
      const out = pruneFigureToText(value(chart, [812, 655, 602]), inText([812, 602]));
      expect(out && "items" in out ? out.items.map((x) => (x as { value: number }).value) : null).toEqual([812, 602]);
    }
  });
  it("순위 리본 — 등수가 밀리지 않게 처음 빠진 항목부터 뒤는 함께 뺀다(4 · 5위 빨강 고침)", () => {
    const out = pruneFigureToText(value("ribbon", [812, 760, 701, 655, 602]), inText([812, 760, 701, 602]));
    expect(out && "items" in out ? out.items.map((x) => (x as { value: number }).value) : null).toEqual([812, 760, 701]);
  });
  it("원 · 도넛 · 꺾은선 — 하나라도 글에 없으면 통째로 넣지 않는다", () => {
    expect(pruneFigureToText(value("pie", [60, 30, 10]), inText([60, 30]))).toBeNull();
    expect(pruneFigureToText(value("donut", [60, 30, 10]), inText([60, 30]))).toBeNull();
    expect(pruneFigureToText(value("pie", [60, 30, 10]), inText([60, 30, 10]))).not.toBeNull();
    const line = {
      type: "infographic",
      chart: "line",
      title: "t",
      points: ["1주", "2주"],
      series: [
        { label: "A", values: [700, 812] },
        { label: "B", values: [500, 640] },
      ],
    } as InfographicBlock;
    expect(pruneFigureToText(line, inText([812]))).toBeNull();
    expect(pruneFigureToText(line, inText([812, 640]))).not.toBeNull();
  });
  it("요약 카드 — 그 카드만 · 남은 카드가 2개 미만이면 통째로", () => {
    const out = pruneFigureToText(summary(), inText([1, 11])) as SummaryInfographic;
    expect(out.items.map((x) => x.value)).toEqual([1, 11]);
    expect(pruneFigureToText(summary(), inText([1]))).toBeNull();
  });
  it("타임라인 — 연 · 월 · 일 숫자가 모두 글에 있는 사건만 · 남은 사건이 3개 미만이면 통째로", () => {
    const four = timeline({ events: [...timeline().events, { date: { y: 2027, m: 1, d: 9 }, title: "다음" }] });
    const out = pruneFigureToText(four, inText([2026, 11, 26, 12, 3, 31])) as TimelineInfographic;
    expect(out.events.map((e) => e.title)).toEqual(["런칭", "첫 발표", "마감"]);
    expect(pruneFigureToText(timeline(), inText([2026, 11, 26, 12, 3]))).toBeNull();
  });
  it("타임라인 — 거름이 시간 순서로 맞춘다", () => {
    const rev = timeline({ events: [...timeline().events].reverse() });
    const out = pruneFigureToText(rev, inText([2026, 11, 26, 12, 3, 31])) as TimelineInfographic;
    expect(out.events.map((e) => e.title)).toEqual(["런칭", "첫 발표", "마감"]);
  });
  it("번호 목록 — 숫자 칸이 없어 그대로(요점 3개 미만이면 지금처럼 뺀다)", () => {
    const list = { type: "infographic", chart: "list", title: "t", items: [{ label: "a" }, { label: "b" }, { label: "c" }] } as InfographicBlock;
    expect(pruneFigureToText(list, inText([]))).toEqual(list);
    expect(pruneFigureToText({ ...list, items: (list as { items: unknown[] }).items.slice(0, 2) } as InfographicBlock, inText([]))).toBeNull();
  });
  it("막대 — 빼고 나서 1개면 통째로(지금 규칙 2)", () => {
    expect(pruneFigureToText(value("bar", [812, 655]), inText([812]))).toBeNull();
  });
});
