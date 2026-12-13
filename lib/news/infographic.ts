/**
 * infographic — 기사 본문 그림 블록(막대 · 원)의 자료 모양과 계산 (NEWS-4 PR 3 · 원장 D-136 캔버스 ② ·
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

export type InfographicChart = "bar" | "pie";

export interface InfographicItem {
  /** 항목 이름 — 언어마다 옮긴다(고유 이름은 그대로). */
  label: string;
  /** 숫자 — 세 언어가 같은 값. 0 이상. */
  value: number;
  /** 막대 그림에서 금색으로 칠할 항목. */
  highlight?: boolean;
}

export interface InfographicBlock {
  type: "infographic";
  chart: InfographicChart;
  title: string;
  /** 제목 아래 설명 한 줄(범위 · 발표 시각 등). */
  desc?: string;
  items: InfographicItem[];
  /** 그림 아래 설명 한 줄. */
  note?: string;
  /** 막대의 기준값(예: Crown Score 1000). 없으면 가장 큰 항목이 가득 찬 막대. */
  max?: number;
}

const filled = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const optionalText = (v: unknown): boolean => v === undefined || typeof v === "string";
const amount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

export function isInfographicBlock(v: unknown): v is InfographicBlock {
  if (!v || typeof v !== "object") return false;
  const b = v as Partial<InfographicBlock>;
  if (b.type !== "infographic" || (b.chart !== "bar" && b.chart !== "pie")) return false;
  if (!filled(b.title) || !optionalText(b.desc) || !optionalText(b.note)) return false;
  if (!Array.isArray(b.items) || b.items.length === 0 || b.items.length > INFOGRAPHIC_MAX_ITEMS) return false;
  if (!b.items.every((it) => it && typeof it === "object" && filled(it.label) && amount(it.value))) return false;
  if (b.max !== undefined && !(amount(b.max) && b.max > 0)) return false;
  if (b.chart === "pie" && (b.items.length < 2 || b.items.reduce((s, it) => s + it.value, 0) <= 0)) return false;
  return true;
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

export function barRows(block: InfographicBlock): BarRow[] {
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
export function pieSlices(block: InfographicBlock): PieSlice[] {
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
