/**
 * infographic — 기사 본문 그림 블록(막대 · 원 · NEWS-6 순위 리본 · 기둥 · 꺾은선 · 도넛 · 번호 목록)의 자료 모양과 계산 (NEWS-4 PR 3 · 원장 D-136 캔버스 ② ·
 * 대표 결정 2026-12-10 "가"). 순수 모듈.
 *
 * 그림 하나 = 종류(막대 · 원) + 제목 + 설명 한 줄 + 항목(이름 · 숫자 · 강조) + 그림 아래 설명 한 줄.
 * 글자(제목 · 설명 · 항목 이름)는 언어마다 그 언어 본문 블록에 따로 담기고, 숫자는 세 언어가 같다.
 * 막대 길이 · 원 조각 크기는 숫자에서 여기가 계산한다 — 기사에 길이 · 각도를 적지 않는다.
 *
 * NEWS-4 PR 4a 에서 `ArticleBlock` 묶음(lib/news/articleDoc.ts)에 들어갔다 — 저장 검사 · 번역(숫자는 그대로) ·
 * 발행 전 검사(그림 숫자 = 글 숫자)가 이 모양을 읽는다. 이 파일은 서버 쪽으로 함께 복사된다(import 없이 둔다).
 */

export const INFOGRAPHIC_MAX_ITEMS = 8;

/** 한 기사의 그림 조각 상한(원장 D-137 · 둘째 · 셋째 그림). AI 지시문(functions tioKnowledge)과 편집기가 이 값 하나를 쓴다. */
export const INFOGRAPHIC_MAX_PER_ARTICLE = 2;
/** 한 기사의 요약 띠(hero 조각) 상한 — NEWS-5 · 대표가 편집기에서만 넣는다(AI 는 만들지 않는다). */
export const SUMMARY_BAND_MAX_PER_ARTICLE = 1;
/** NEWS-11 — 한 기사(판마다)의 본문 사진 상한(원장 D-167 · 자동 진행 3장). */
export const BODY_PHOTO_MAX_PER_ARTICLE = 3;

/** 값 그림 — 항목(이름 · 숫자 · 강조) 모양이 같은 종류. 종류를 바꿔도 항목이 남는다(NEWS-6 §4). */
export type ValueChart = "bar" | "pie" | "ribbon" | "column" | "donut";
/** NEWS-6 — 순위 리본(ribbon) · 기둥(column) · 꺾은선(line) · 도넛(donut) · 번호 목록(list)을 더함. NEWS-13 — 요약 카드(summary) · 타임라인(timeline). */
export type InfographicChart = ValueChart | "line" | "list" | "summary" | "timeline";

/** 편집기 종류 줄 차례(§6 문구 차례 · NEWS-13 은 7가지 뒤에). */
export const INFOGRAPHIC_CHARTS: readonly InfographicChart[] = ["bar", "pie", "ribbon", "column", "line", "donut", "list", "summary", "timeline"];
const VALUE_CHARTS: readonly InfographicChart[] = ["bar", "pie", "ribbon", "column", "donut"];
/** AI(TIO)가 만드는 종류 — NEWS-12(원장 D-172)부터 전부(D-159 의 "막대 · 원만"이 바뀜) · NEWS-13(쪽지 D-183) 9가지. */
export const AI_INFOGRAPHIC_CHARTS: readonly InfographicChart[] = INFOGRAPHIC_CHARTS;

export const INFOGRAPHIC_LIST_MAX_ITEMS = 5;
/** 기둥 — 390 폭에서 8개면 "812.5" 같은 숫자가 칸을 넘는다(E2E ⑤ 실측) → 6(지시서 §3 · 자동 진행). */
export const INFOGRAPHIC_COLUMN_MAX_ITEMS = 6;
export const INFOGRAPHIC_LINE_MAX_POINTS = 8;
export const INFOGRAPHIC_LINE_MAX_SERIES = 3;
/** NEWS-13 — 요약 카드 2~4 · 타임라인 3~6(지시서 §3 ② ③). */
export const INFOGRAPHIC_SUMMARY_MIN_ITEMS = 2;
export const INFOGRAPHIC_SUMMARY_MAX_ITEMS = 4;
export const INFOGRAPHIC_TIMELINE_MIN_EVENTS = 3;
export const INFOGRAPHIC_TIMELINE_MAX_EVENTS = 6;

export function isValueChart(c: unknown): c is ValueChart {
  return VALUE_CHARTS.includes(c as InfographicChart);
}

/** 편집기에서 넣을 수 있는 줄 수(값 그림 · 목록 = 항목 · 꺾은선 = 가로 칸). */
export function itemLimit(chart: InfographicChart): { min: number; max: number } {
  if (chart === "list") return { min: 2, max: INFOGRAPHIC_LIST_MAX_ITEMS };
  if (chart === "line") return { min: 2, max: INFOGRAPHIC_LINE_MAX_POINTS };
  if (chart === "column") return { min: 2, max: INFOGRAPHIC_COLUMN_MAX_ITEMS };
  if (chart === "summary") return { min: INFOGRAPHIC_SUMMARY_MIN_ITEMS, max: INFOGRAPHIC_SUMMARY_MAX_ITEMS };
  if (chart === "timeline") return { min: INFOGRAPHIC_TIMELINE_MIN_EVENTS, max: INFOGRAPHIC_TIMELINE_MAX_EVENTS };
  return { min: 2, max: INFOGRAPHIC_MAX_ITEMS };
}

export interface InfographicItem {
  /** 항목 이름 — 언어마다 옮긴다(고유 이름은 그대로). */
  label: string;
  /** 숫자 — 세 언어가 같은 값. 0 이상. */
  value: number;
  /** 금색으로 칠할 항목. */
  highlight?: boolean;
}

interface FigureBase {
  type: "infographic";
  title: string;
  /** 제목 아래 설명 한 줄(범위 · 발표 시각 등). */
  desc?: string;
  /** 그림 아래 설명 한 줄. */
  note?: string;
}

/** 막대 · 원 · 순위 리본 · 기둥 · 도넛. */
export interface ValueInfographic extends FigureBase {
  chart: ValueChart;
  items: InfographicItem[];
  /** 막대 · 리본 · 기둥의 기준값(예: Crown Score 1000). 없으면 가장 큰 항목이 가득 참. */
  max?: number;
}

export interface LineSeries {
  /** 선 이름 — 언어마다 옮긴다. */
  label: string;
  /** 가로 칸마다 숫자 — 세 언어가 같은 값. */
  values: number[];
  highlight?: boolean;
}
/** 꺾은선 — 가로 칸 이름(2~8) + 선 1~3개. */
export interface LineInfographic extends FigureBase {
  chart: "line";
  points: string[];
  series: LineSeries[];
}

export interface ListItem {
  /** 항목 제목. */
  label: string;
  /** 덧붙이는 글. */
  text?: string;
  highlight?: boolean;
}
/** 번호 목록 — 항목 2~5개 · 숫자 칸 없음. */
export interface ListInfographic extends FigureBase {
  chart: "list";
  items: ListItem[];
}

export interface SummaryItem {
  /** 큰 숫자 — 세 언어가 같은 값. 0 이상. */
  value: number;
  /** 단위(위 · 회 · 년) — 글자라 언어마다 옮긴다. 빈 글자 허용. */
  unit: string;
  /** 칸 이름 — 언어마다 옮긴다. */
  label: string;
  /** 덧붙이는 글. */
  note?: string;
  /** 진한 남색 칸 — 한 그림에 하나까지. */
  highlight?: boolean;
}
/** NEWS-13 요약 카드 — 단위가 서로 다른 핵심 숫자 2~4개(시안 8번). */
export interface SummaryInfographic extends FigureBase {
  chart: "summary";
  items: SummaryItem[];
}

/** 날짜 — 글자가 아니라 연 · 월 · 일 숫자(지면이 언어마다 적는다). 연 또는 월은 있어야 하고, 일은 월이 있을 때만. */
export interface TimelineDate {
  y?: number;
  m?: number;
  d?: number;
}
export interface TimelineEvent {
  date: TimelineDate;
  /** 사건 제목 — 언어마다 옮긴다. */
  title: string;
  note?: string;
}
/** NEWS-13 타임라인 — 날짜가 붙은 사건 3~6개 · 시간 순서(시안 9번). 사건마다 날짜 모양이 같다(모두 연도가 있거나 모두 없거나). */
export interface TimelineInfographic extends FigureBase {
  chart: "timeline";
  events: TimelineEvent[];
}

export type InfographicBlock = ValueInfographic | LineInfographic | ListInfographic | SummaryInfographic | TimelineInfographic;

const filled = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const optionalText = (v: unknown): boolean => v === undefined || typeof v === "string";
const amount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const optionalFlag = (v: unknown): boolean => v === undefined || typeof v === "boolean";
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";

const int = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
/** 그 달의 마지막 날 — 연도가 없으면 윤년(2월 29일 허용). */
const lastDay = (m: number, y?: number) => new Date(Date.UTC(y ?? 2024, m, 0)).getUTCDate();

export function isTimelineDate(v: unknown): v is TimelineDate {
  if (!obj(v)) return false;
  const { y, m, d } = v as Record<string, unknown>;
  if (Object.keys(v).some((k) => k !== "y" && k !== "m" && k !== "d")) return false;
  if (y !== undefined && !int(y, 1000, 9999)) return false;
  if (m !== undefined && !int(m, 1, 12)) return false;
  if (d !== undefined && (m === undefined || !int(d, 1, lastDay(m as number, y as number | undefined)))) return false;
  return y !== undefined || m !== undefined;
}

function summaryOk(items: unknown): boolean {
  if (!Array.isArray(items) || items.length < INFOGRAPHIC_SUMMARY_MIN_ITEMS || items.length > INFOGRAPHIC_SUMMARY_MAX_ITEMS) return false;
  const ok = items.every(
    (it) => obj(it) && amount(it.value) && typeof it.unit === "string" && filled(it.label) && optionalText(it.note) && optionalFlag(it.highlight),
  );
  return ok && items.filter((it) => (it as SummaryItem).highlight === true).length <= 1;
}

function timelineOk(events: unknown): boolean {
  if (!Array.isArray(events) || events.length < INFOGRAPHIC_TIMELINE_MIN_EVENTS || events.length > INFOGRAPHIC_TIMELINE_MAX_EVENTS) return false;
  if (!events.every((e) => obj(e) && isTimelineDate(e.date) && filled(e.title) && optionalText(e.note))) return false;
  // 보탬 ②(2026-12-29) — 날짜 모양이 같아야 한다: 모두 연도가 있거나 모두 없거나.
  const withYear = events.filter((e) => (e as TimelineEvent).date.y !== undefined).length;
  return withYear === 0 || withYear === events.length;
}

export function isInfographicBlock(v: unknown): v is InfographicBlock {
  if (!obj(v)) return false;
  const b = v as Record<string, unknown>;
  if (b.type !== "infographic" || !INFOGRAPHIC_CHARTS.includes(b.chart as InfographicChart)) return false;
  if (!filled(b.title) || !optionalText(b.desc) || !optionalText(b.note)) return false;
  if (b.chart === "line") {
    const points = b.points;
    const series = b.series;
    if (!Array.isArray(points) || points.length < 2 || points.length > INFOGRAPHIC_LINE_MAX_POINTS || !points.every(filled)) return false;
    if (!Array.isArray(series) || series.length === 0 || series.length > INFOGRAPHIC_LINE_MAX_SERIES) return false;
    return series.every(
      (s) =>
        obj(s) &&
        filled(s.label) &&
        optionalFlag(s.highlight) &&
        Array.isArray(s.values) &&
        s.values.length === points.length &&
        s.values.every(amount),
    );
  }
  if (b.chart === "summary") return summaryOk(b.items);
  if (b.chart === "timeline") return timelineOk(b.events);
  const items = b.items;
  if (b.chart === "list") {
    if (!Array.isArray(items) || items.length === 0 || items.length > INFOGRAPHIC_LIST_MAX_ITEMS) return false;
    return items.every((it) => obj(it) && filled(it.label) && optionalText(it.text) && optionalFlag(it.highlight) && it.value === undefined);
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > (b.chart === "column" ? INFOGRAPHIC_COLUMN_MAX_ITEMS : INFOGRAPHIC_MAX_ITEMS)) return false;
  if (!items.every((it) => obj(it) && filled(it.label) && amount(it.value))) return false;
  if (b.max !== undefined && !(amount(b.max) && b.max > 0)) return false;
  if ((b.chart === "pie" || b.chart === "donut") && (items.length < 2 || items.reduce((s, it) => s + (it as InfographicItem).value, 0) <= 0)) return false;
  return true;
}

/**
 * NEWS-12 서버 그물 — AI 가 보낸 그림(모양 검사를 지난 것)을 초안에 남길지. 지시문의 "비교할 숫자가 둘 이상 없으면
 * 숫자 그림을 만들지 않는다 · 번호 목록은 요점이 셋 이상일 때만"을 코드로도 막는다(대표가 편집기에서 넣는 그림에는 쓰지 않는다).
 */
export const AI_LIST_MIN_ITEMS = 3;
/** 모양마다 AI 그림의 최소 개수 — 번호 목록 · 타임라인 3 · 꺾은선 가로 칸 2 · 그 밖 항목 2(보탬 ① 2026-12-29). */
function aiMinCount(chart: InfographicChart): number {
  if (chart === "list") return AI_LIST_MIN_ITEMS;
  if (chart === "timeline") return INFOGRAPHIC_TIMELINE_MIN_EVENTS;
  return 2;
}
function countOf(b: InfographicBlock): number {
  if (b.chart === "line") return b.points.length;
  if (b.chart === "timeline") return b.events.length;
  return b.items.length;
}
export function aiFigureAllowed(b: InfographicBlock): boolean {
  return countOf(b) >= aiMinCount(b.chart);
}

/** 글에 있는 숫자인지 — number = 그림에 보이는 숫자(발행 전 검사와 같은 맞대기) · date = 타임라인 연 · 월 · 일. */
export interface FigureTextNumbers {
  number: (n: number) => boolean;
  date: (n: number) => boolean;
}

/**
 * NEWS-13 거름(쪽지 D-183 · 보탬 ① 2026-12-29) — AI 그림의 숫자가 기사 글에 없으면 모양에 따라:
 *   항목만 뺀다 — 막대 · 기둥 · 요약 카드 · 타임라인(날짜 숫자) · 순위 리본(등수가 밀리지 않게 처음 빠진 항목부터 뒤를 함께) ·
 *                 번호 목록(숫자 칸이 없어 빠지는 항목 없음)
 *   통째로 넣지 않는다 — 원 · 도넛 · 꺾은선(선 끝 숫자): 조각이나 점이 빠지면 뜻이 틀려진다.
 *   빼고 난 개수가 그 모양의 최소(aiFigureAllowed)보다 적으면 통째로 넣지 않는다(null). 타임라인은 시간 순서로 맞춘다.
 */
export function pruneFigureToText(b: InfographicBlock, has: FigureTextNumbers): InfographicBlock | null {
  let out: InfographicBlock;
  switch (b.chart) {
    case "pie":
    case "donut":
    case "line":
      if (!figureShownNumbers(b).every(has.number)) return null;
      out = b;
      break;
    case "list":
      out = b;
      break;
    case "ribbon": {
      const cut = b.items.findIndex((it) => !has.number(it.value));
      out = cut < 0 ? b : { ...b, items: b.items.slice(0, cut) };
      break;
    }
    case "summary":
      out = { ...b, items: b.items.filter((it) => has.number(it.value)) };
      break;
    case "timeline": {
      const kept = b.events.filter((e) => [e.date.y, e.date.m, e.date.d].every((n) => n === undefined || has.date(n)));
      out = { ...b, events: sortedTimelineEvents({ ...b, events: kept }) };
      break;
    }
    default:
      out = { ...b, items: b.items.filter((it) => has.number(it.value)) };
  }
  return aiFigureAllowed(out) ? out : null;
}

/** 보이는 숫자 — 정수는 그대로, 소수는 한 자리. */
export function formatInfographicValue(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export interface BarRow {
  label: string;
  value: number;
  text: string;
  /** 막대 길이 0~100(소수 한 자리). */
  pct: number;
  highlight: boolean;
}

export function barRows(block: ValueInfographic): BarRow[] {
  const base = block.max ?? Math.max(...block.items.map((it) => it.value));
  return block.items.map((it) => ({
    label: it.label,
    value: it.value,
    text: formatInfographicValue(it.value),
    pct: base > 0 ? Math.min(100, Math.round((it.value / base) * 1000) / 10) : 0,
    highlight: it.highlight === true,
  }));
}

export interface PieSlice {
  label: string;
  /** 정수 백분율 — 조각의 합은 언제나 100. */
  pct: number;
  from: number;
  to: number;
  /** 색 차례(0부터). */
  tone: number;
}

/** 합에 대한 백분율. 반올림 나머지는 소수 부분이 큰 조각부터 1씩 준다(합 100 유지). */
export function pieSlices(block: ValueInfographic): PieSlice[] {
  const total = block.items.reduce((s, it) => s + it.value, 0);
  const exact = block.items.map((it) => (total > 0 ? (it.value / total) * 100 : 0));
  const pct = exact.map(Math.floor);
  let left = total > 0 ? 100 - pct.reduce((s, n) => s + n, 0) : 0;
  const byRemainder = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of byRemainder) {
    if (left <= 0) break;
    pct[i] += 1;
    left -= 1;
  }
  let from = 0;
  return block.items.map((it, i) => {
    const slice = { label: it.label, pct: pct[i], from, to: from + pct[i], tone: i };
    from = slice.to;
    return slice;
  });
}

/** 원 그림의 CSS 색 띠. 색은 토큰(`var(--color-…)`)만 넘긴다. */
export function pieGradient(slices: readonly PieSlice[], colors: readonly string[]): string {
  return `conic-gradient(${slices.map((s) => `${colors[s.tone % colors.length]} ${s.from}% ${s.to}%`).join(", ")})`;
}

// ── NEWS-6 새 모양 계산 ───────────────────────────────────────────────────

export interface RibbonRow extends BarRow {
  /** 순위 번호 — 넣은 차례(01, 02 …). */
  rank: string;
}
/** 순위 리본 — 띠 길이는 막대와 같은 계산 · 번호는 넣은 차례. */
export function ribbonRows(block: ValueInfographic): RibbonRow[] {
  return barRows(block).map((r, i) => ({ ...r, rank: String(i + 1).padStart(2, "0") }));
}
/** 기둥 — 높이(pct)는 막대 길이와 같은 계산. */
export function columnRows(block: ValueInfographic): BarRow[] {
  return barRows(block);
}

/** 원 조각 색 차례(지면 Infographic 과 같은 토큰). */
export const PIE_TONE_VARS = [
  "var(--color-royal)",
  "var(--color-turquoise)",
  "var(--color-gold-ink)",
  "var(--color-crimson)",
  "var(--color-ink-soft)",
  "var(--color-border-light)",
] as const;
const GOLD = "var(--color-gold-ink)";
/** 도넛의 강조 아닌 조각 색 차례 — 원 색 차례에서 금색을 빼되, 시안대로 셋째에 옅은 회색(그 외)을 먼저 둔다. */
const DONUT_REST = ["var(--color-royal)", "var(--color-turquoise)", "var(--color-border-light)", "var(--color-ink-soft)", "var(--color-crimson)"] as const;

export const DONUT_RADIUS = 70;
export interface DonutSlice extends PieSlice {
  color: string;
  /** 고리 위 길이(stroke-dasharray 앞 값) · 시작 자리(stroke-dashoffset). */
  dash: number;
  offset: number;
  highlight: boolean;
}
export interface DonutView {
  slices: DonutSlice[];
  circumference: number;
  /** 가운데 — 강조 항목(없으면 가장 큰 항목)의 퍼센트와 이름. */
  center: { label: string; pct: number };
}

export function donutView(block: ValueInfographic): DonutView {
  const pie = pieSlices(block);
  const circumference = 2 * Math.PI * DONUT_RADIUS;
  let rest = 0;
  const slices = pie.map((s, i) => {
    const highlight = block.items[i]?.highlight === true;
    const color = highlight ? GOLD : DONUT_REST[rest++ % DONUT_REST.length];
    return {
      ...s,
      color,
      highlight,
      dash: Math.round((s.pct / 100) * circumference * 100) / 100,
      offset: -Math.round((s.from / 100) * circumference * 100) / 100,
    };
  });
  let at = block.items.findIndex((it) => it.highlight === true);
  if (at < 0) {
    at = 0;
    block.items.forEach((it, i) => {
      if (it.value > block.items[at].value) at = i;
    });
  }
  return { slices, circumference, center: { label: slices[at].label, pct: slices[at].pct } };
}

/** 꺾은선 그림 칸 — 시안 viewBox 548 × 204 의 값. 폭만 바꿔 좁은 화면용을 따로 계산한다. */
export const LINE_HEIGHT = 204;
const LINE_LEFT = 40;
const LINE_BOTTOM = 170;
const LINE_TOP = 50;
const LINE_X_LABEL_Y = 194;
const LABEL_GAP = 15;

export interface LineGeometry {
  width: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  ticks: { value: number; text: string; y: number }[];
  xLabels: { text: string; x: number }[];
  lines: {
    label: string;
    highlight: boolean;
    color: string;
    width: number;
    points: { x: number; y: number }[];
    end: { x: number; y: number; r: number; text: string; labelY: number };
  }[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;
function niceAtLeast(raw: number): number {
  if (!(raw > 0)) return 1;
  const k = Math.floor(Math.log10(raw));
  for (let e = k - 1; e <= k + 1; e += 1) {
    for (const m of [1, 2, 2.5, 5]) {
      const v = m * 10 ** e;
      if (v >= raw - 1e-9) return Number(v.toPrecision(6));
    }
  }
  return 10 ** (k + 1);
}
/** 선 끝 글자 폭 어림(글자 크기 13 · 한중일 글자 13 · 그 밖 8). */
function textWidth(s: string): number {
  let w = 0;
  for (const ch of s) w += /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 13 : 8;
  return w;
}

/** 눈금 3개 — 아래 눈금은 가장 작은 값 아래 · 위 눈금은 가장 큰 값을 덮는다(간격의 10% 넘침까지는 그대로 · 시안 812 > 800). */
function lineTicks(values: number[]): number[] {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  let step = niceAtLeast(hi > lo ? (hi - lo) / 2 : Math.max(Math.abs(hi) / 2, 1));
  for (let guard = 0; guard < 40; guard += 1) {
    const t0 = Math.floor(lo / step) * step;
    if (t0 + 2 * step + 0.1 * step >= hi) return [t0, t0 + step, t0 + 2 * step].map((v) => Number(v.toPrecision(12)));
    step = niceAtLeast(step * 1.0001);
  }
  return [lo, (lo + hi) / 2, hi];
}

export function lineGeometry(block: LineInfographic, width: number): LineGeometry {
  const all = block.series.flatMap((s) => s.values);
  const ticks = lineTicks(all.length ? all : [0]);
  const span = ticks[2] - ticks[0] || 1;
  const yOf = (v: number) => round1(LINE_BOTTOM - ((v - ticks[0]) / span) * (LINE_BOTTOM - LINE_TOP));
  const endText = (s: LineSeries) => `${s.label} ${formatInfographicValue(s.values[s.values.length - 1] ?? 0)}`;
  const labelW = Math.min(Math.max(Math.max(...block.series.map((s) => textWidth(endText(s)))) + 16, 78), Math.round(width * 0.45));
  const plotRight = width - labelW;
  const n = block.points.length;
  const xOf = (i: number) => (n > 1 ? round1(LINE_LEFT + (i * (plotRight - LINE_LEFT)) / (n - 1)) : LINE_LEFT);
  let rest = 0;
  const lines = block.series.map((s) => {
    const highlight = s.highlight === true;
    const color = highlight ? GOLD : (["var(--color-royal)", "var(--color-turquoise)", "var(--color-ink-soft)"] as const)[rest++ % 3];
    const points = s.values.map((v, i) => ({ x: xOf(i), y: yOf(v) }));
    const last = points[points.length - 1] ?? { x: plotRight, y: LINE_BOTTOM };
    return {
      label: s.label,
      highlight,
      color,
      width: highlight ? 4 : 2.5,
      points,
      end: { x: last.x, y: last.y, r: highlight ? 5 : 4, text: endText(s), labelY: last.y + 4 },
    };
  });
  // 끝 이름이 겹치지 않게 — 위에서 아래로 15씩 띄우고, 아래 칸 이름(194)에 닿으면 위로 민다.
  const order = lines.map((l, i) => i).sort((a, b) => lines[a].end.labelY - lines[b].end.labelY);
  for (let k = 1; k < order.length; k += 1) {
    const prev = lines[order[k - 1]].end.labelY;
    if (lines[order[k]].end.labelY < prev + LABEL_GAP) lines[order[k]].end.labelY = prev + LABEL_GAP;
  }
  const floor = LINE_X_LABEL_Y - 12;
  const over = order.length ? lines[order[order.length - 1]].end.labelY - floor : 0;
  if (over > 0) for (const i of order) lines[i].end.labelY = Math.max(14, lines[i].end.labelY - over);
  for (const l of lines) l.end.labelY = round1(l.end.labelY);
  return {
    width,
    height: LINE_HEIGHT,
    plotLeft: LINE_LEFT,
    plotRight,
    ticks: ticks.map((v, i) => ({ value: v, text: formatInfographicValue(v), y: [LINE_BOTTOM, (LINE_BOTTOM + LINE_TOP) / 2, LINE_TOP][i] })),
    xLabels: block.points.map((text, i) => ({ text, x: xOf(i) })),
    lines,
  };
}

// ── 검사 · 번역 · 노랑이 읽는 숫자와 글자 ──────────────────────────────────

/** 그림에 글자로 보이는 숫자 — 발행 전 검사(그 언어 글에 있어야 함). 꺾은선은 선 끝 마지막 값만 · 목록은 숫자 칸이 없다. */
export function figureShownNumbers(b: InfographicBlock): number[] {
  if (b.chart === "line") return b.series.map((s) => s.values[s.values.length - 1]).filter((v) => typeof v === "number");
  if (b.chart === "list" || b.chart === "timeline") return [];
  return b.items.map((it) => it.value);
}
/** NEWS-13 타임라인 날짜 숫자(연 · 월 · 일 차례) — 발행 전 검사는 한국어 판에서만 글과 맞댄다(영어 · 스페인어는 월 이름이라). */
export function figureDateNumbers(b: InfographicBlock): number[] {
  if (b.chart !== "timeline") return [];
  return b.events.flatMap((e) => [e.date.y, e.date.m, e.date.d].filter((n): n is number => typeof n === "number"));
}
/** 그림의 모든 자료 숫자 — 세 언어 맞대기(꺾은선은 모든 점). */
export function figureDataNumbers(b: InfographicBlock): number[] {
  if (b.chart === "line") return b.series.flatMap((s) => s.values);
  if (b.chart === "list") return [];
  if (b.chart === "timeline") return figureDateNumbers(b);
  return b.items.map((it) => it.value);
}
/** 그림 글자 — prose(문장) · labels(이름). 번호 목록의 제목 · 덧붙이는 글은 본문 글과 같이 문장으로 본다. */
export function figureTexts(b: InfographicBlock): { prose: string[]; labels: string[] } {
  const head = [b.title, b.desc ?? "", b.note ?? ""];
  if (b.chart === "line") return { prose: head, labels: [...b.points, ...b.series.map((s) => s.label)] };
  if (b.chart === "list") return { prose: [...head, ...b.items.flatMap((it) => [it.label, it.text ?? ""])], labels: [] };
  // NEWS-13 — 요약 카드: 이름 · 단위는 이름 칸 · 덧붙이는 글은 문장 / 타임라인: 사건 제목 · 덧붙이는 글은 문장.
  if (b.chart === "summary") return { prose: [...head, ...b.items.map((it) => it.note ?? "")], labels: b.items.flatMap((it) => [it.label, it.unit]) };
  if (b.chart === "timeline") return { prose: [...head, ...b.events.flatMap((e) => [e.title, e.note ?? ""])], labels: [] };
  return { prose: head, labels: b.items.map((it) => it.label) };
}
/** 글자만 바꾼 새 조각(숫자 · 종류 · 강조 · 기준값은 그대로). */
export function mapFigureText(b: InfographicBlock, fn: (s: string) => string): InfographicBlock {
  const head = {
    title: fn(b.title),
    ...(b.desc !== undefined ? { desc: fn(b.desc) } : {}),
    ...(b.note !== undefined ? { note: fn(b.note) } : {}),
  };
  if (b.chart === "line") return { ...b, ...head, points: b.points.map(fn), series: b.series.map((s) => ({ ...s, label: fn(s.label) })) };
  if (b.chart === "list") return { ...b, ...head, items: b.items.map((it) => ({ ...it, label: fn(it.label), ...(it.text !== undefined ? { text: fn(it.text) } : {}) })) };
  if (b.chart === "summary")
    return { ...b, ...head, items: b.items.map((it) => ({ ...it, unit: fn(it.unit), label: fn(it.label), ...(it.note !== undefined ? { note: fn(it.note) } : {}) })) };
  if (b.chart === "timeline")
    return { ...b, ...head, events: b.events.map((e) => ({ date: { ...e.date }, title: fn(e.title), ...(e.note !== undefined ? { note: fn(e.note) } : {}) })) };
  return { ...b, ...head, items: b.items.map((it) => ({ ...it, label: fn(it.label) })) };
}

// ── NEWS-13 타임라인 날짜 ────────────────────────────────────────────────────

const dateKey = (d: TimelineDate) => (d.y ?? 0) * 10000 + (d.m ?? 0) * 100 + (d.d ?? 0);
/** 시간 순서(같은 날짜는 넣은 차례). */
export function sortedTimelineEvents(b: TimelineInfographic): TimelineEvent[] {
  return b.events
    .map((e, i) => ({ e, i }))
    .sort((a, c) => dateKey(a.e.date) - dateKey(c.e.date) || a.i - c.i)
    .map((x) => x.e);
}

/** 지면 날짜 글자 — 언어마다(2026년 12월 3일 · December 3, 2026 · 3 de diciembre de 2026). 연도만이면 한국어 "2026년". */
export function formatTimelineDate(d: TimelineDate, lang: "ko" | "en" | "es"): string {
  if (d.m === undefined) return lang === "ko" ? `${d.y}년` : String(d.y);
  const opts: Intl.DateTimeFormatOptions = { month: "long", timeZone: "UTC" };
  if (d.y !== undefined) opts.year = "numeric";
  if (d.d !== undefined) opts.day = "numeric";
  return new Intl.DateTimeFormat(lang, opts).format(new Date(Date.UTC(d.y ?? 2024, d.m - 1, d.d ?? 1)));
}

/** 편집기 "날짜" 칸 — 2026.12.3 · 2026.12 · 12.3 · 2026 · 12(앞 숫자가 네 자리면 연도). 읽을 수 없으면 null. */
export function parseTimelineDate(raw: string): TimelineDate | null {
  const s = raw.trim().replace(/\.$/, "");
  if (!/^\d{1,4}([./-]\d{1,2}){0,2}$/.test(s)) return null;
  const parts = s.split(/[./-]/).map(Number);
  const hasYear = s.split(/[./-]/)[0].length === 4;
  let d: TimelineDate;
  if (hasYear) {
    d = { y: parts[0], ...(parts[1] !== undefined ? { m: parts[1] } : {}), ...(parts[2] !== undefined ? { d: parts[2] } : {}) };
  } else {
    if (parts.length > 2) return null;
    d = { m: parts[0], ...(parts[1] !== undefined ? { d: parts[1] } : {}) };
  }
  return isTimelineDate(d) ? d : null;
}

/** 날짜 → 편집기 칸 글자(2026.12.3). */
export function timelineDateInput(d: TimelineDate): string {
  return [d.y, d.m, d.d].filter((n) => n !== undefined).join(".");
}
