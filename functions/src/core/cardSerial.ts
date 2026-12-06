/**
 * cardSerial — 크라운 카드 일련번호 순수 규칙 (CARD-NO-1 · 대표 결정 2026-12-03 ~ 12-04).
 *
 *   표기 = `No. 26-0000001` — 카드를 만든 한국 시각 연도 끝 두 자리 + 7자리 숫자(9,999,999 를 넘으면 자리 수가 늘어난다).
 *   연도마다 1번부터 · 번호는 등급과 상관없이 한 줄로 이어 센다.
 *   등급 글자 = 그 순간 그 계정이 가진 가장 높은 배지 — T 터쿼이즈 < C 크림슨 < A 앰버 < N 네이비. 없으면 글자 없음.
 *   받은 시각 = badges.{turquoise|crimson|amber}.earnedAt · badges.navy.grantedAt. 시각이 안 적힌 배지는 치지 않는다
 *   (앰버 배지를 켜는 작업 때 earnedAt 도 함께 적어야 A 가 붙는다).
 * 저장(카운터 트랜잭션)은 cardSerialStore.
 */

export type SerialGrade = "" | "T" | "C" | "A" | "N";

export interface SerialFields {
  serialYear: number;
  serialNo: number;
  serialGrade: SerialGrade;
  serialLabel: string;
}

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function serialYearKST(at: Date): { full: number; yy: number } {
  const full = new Date(at.getTime() + KST_OFFSET_MS).getUTCFullYear();
  return { full, yy: full % 100 };
}

export function formatSerialLabel(yy: number, grade: SerialGrade, no: number): string {
  return `No. ${String(yy).padStart(2, "0")}${grade}-${String(no).padStart(7, "0")}`;
}

/** Date · Firestore Timestamp · {seconds} · 숫자(ms) → ms. 못 읽으면 null. */
function toMs(v: unknown): number | null {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v && typeof v === "object") {
    const o = v as { toMillis?: unknown; seconds?: unknown; nanoseconds?: unknown };
    if (typeof o.toMillis === "function") return Number((o.toMillis as () => number).call(v));
    if (typeof o.seconds === "number") return o.seconds * 1000 + (typeof o.nanoseconds === "number" ? o.nanoseconds / 1e6 : 0);
  }
  return null;
}

/** 높은 것부터 — [배지 id, 받은 시각 칸, 글자] */
const GRADES = [
  ["navy", "grantedAt", "N"],
  ["amber", "earnedAt", "A"],
  ["crimson", "earnedAt", "C"],
  ["turquoise", "earnedAt", "T"],
] as const;

export function pickSerialGrade(badges: unknown, atMs: number): SerialGrade {
  if (!badges || typeof badges !== "object") return "";
  const b = badges as Record<string, unknown>;
  for (const [id, field, letter] of GRADES) {
    const slot = b[id];
    if (!slot || typeof slot !== "object") continue;
    const got = toMs((slot as Record<string, unknown>)[field]);
    if (got != null && got <= atMs) return letter;
  }
  return "";
}

/** at = 카드 시각(연도). gradeAtMs = 등급 기준 시각(기본 at — 새 카드는 매기는 순간을 넘긴다). */
export function buildSerialFields(at: Date, badges: unknown, no: number, gradeAtMs: number = at.getTime()): SerialFields {
  const { yy } = serialYearKST(at);
  const serialGrade = pickSerialGrade(badges, gradeAtMs);
  return { serialYear: yy, serialNo: no, serialGrade, serialLabel: formatSerialLabel(yy, serialGrade, no) };
}
