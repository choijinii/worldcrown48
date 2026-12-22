/**
 * newsFacts — TIOZ-CHECK-1(2026-12-22): 노랑 검사가 맞대 볼 사실 줄. 초안의 서버 칸 draftSeed.facts 에 남는다(화면 없음).
 *
 *   대회가 있는 기사: 대회 공식 이름(ko · en · es — titleI18n) · 시작일(대회 문서 createdAt = Lab 발행 시각) · 마감일(KST).
 *   (TIOZ 스킬 "대회가 열린 날보다 긴 기간은 있을 수 없다" — 시작일이 그 확인의 재료다.)
 *   장기 1위 · 1위 독주: 연속 발표 횟수 · 그것을 날로 바꾼 값(차트는 하루 2번 발표) · 1위 이름 · 독주면 점수 차이.
 *   순위와 점수는 draftSeed.data(근거 줄)에 이미 있어 여기서 다시 만들지 않는다.
 *
 * 왜: 공개 기사 20261221-d80ba3 — 발표 14번(= 7일)이 "2주 · 14주 · 14 Consecutive Weeks" 로 나갔고 노랑 검사는 그 사실을 몰랐다.
 * 순수 모듈.
 */
import type { LocalizedText } from "../_news/articleDoc";

/** 연속 발표 횟수 → 날(하루 2번). 홀수는 .5 */
export function streakDays(count: number): string {
  const d = count / 2;
  return Number.isInteger(d) ? String(d) : d.toFixed(1);
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** 대회 문서 → 공식 이름 세 언어. 빈 언어는 비워 둔다(지어내지 않는다) · ko 가 비면 제목. 제목도 없으면 null. */
export function tournamentNames(doc: { title?: unknown; titleI18n?: unknown } | undefined | null): LocalizedText | null {
  if (!doc) return null;
  const i18n = (doc.titleI18n ?? {}) as Partial<Record<keyof LocalizedText, unknown>>;
  const ko = str(i18n.ko) || str(doc.title);
  if (!ko) return null;
  return { ko, en: str(i18n.en), es: str(i18n.es) };
}

function kstDay(ms: number): string {
  return new Date(ms + 9 * 3_600_000).toISOString().slice(0, 10);
}

/** 숫자 ms 또는 Firestore Timestamp(toMillis) → ms. 그 밖은 null. */
function msOf(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const f = (v as { toMillis?: () => number } | null | undefined)?.toMillis;
  return typeof f === "function" ? f.call(v) : null;
}

export interface DraftFactsArgs {
  tournament?: { title?: unknown; titleI18n?: unknown; deadlineMs?: number | null; createdAt?: unknown };
  /** atLeast = 읽어 온 차트 사진 모두에서 이어졌다(상한에 닿음) — 실제 연속은 더 길 수 있어 "이상"으로 적는다. */
  streak?: { name: string; count: number; atLeast?: boolean };
  runaway?: { name: string; count: number; gap: number; threshold: number; atLeast?: boolean };
}

export function buildDraftFacts(args: DraftFactsArgs): string[] {
  const out: string[] = [];
  const names = tournamentNames(args.tournament);
  if (names) {
    const parts = [`한국어 "${names.ko}"`, ...(names.en ? [`영어 "${names.en}"`] : []), ...(names.es ? [`스페인어 "${names.es}"`] : [])];
    out.push(`대회 공식 이름: ${parts.join(" · ")}`);
  }
  const start = msOf(args.tournament?.createdAt);
  if (start !== null) out.push(`대회 시작일(KST): ${kstDay(start)}`);
  const deadline = args.tournament?.deadlineMs;
  if (typeof deadline === "number" && Number.isFinite(deadline)) out.push(`대회 마감일(KST): ${kstDay(deadline)}`);
  if (args.streak) {
    const { name, count, atLeast } = args.streak;
    const more = atLeast ? " 이상" : "";
    out.push(`장기 1위: "${name}" — 차트 발표 ${count}번${more} 연속 1위 = ${streakDays(count)}일${more}(차트는 하루 2번 발표한다 · 발표 횟수는 주 · 달이 아니다)`);
  }
  if (args.runaway) {
    const { name, count, gap, threshold, atLeast } = args.runaway;
    const more = atLeast ? " 이상" : "";
    out.push(`1위 독주: "${name}" — 2위와 Crown Score ${threshold}점 이상 차이를 차트 발표 ${count}번${more} 연속 = ${streakDays(count)}일${more} · 지금 차이 ${gap}점`);
  }
  return out;
}
