/**
 * 표시 이름 예시 표 (LOCKER-FIX-2) — 화면 검사(lib/locker/profile.ts)와 서버 규칙(firestore.rules users)이
 * 같은 기준인지, 유닛 시험과 규칙 시험이 이 표 하나로 확인한다.
 *
 *   기준 = 한글 · 로마자 · 숫자 낱말을 빈칸 한 칸으로 이은 것 · 공백을 포함해 2~24자.
 */

/** 정리된 꼴 — 화면도 규칙도 받는다. */
export const DISPLAY_NAME_OK: string[] = [
  "Jinii Choi",
  "Hyunjin Choi",
  "최 현진",
  "가나",
  "a b",
  "Haneul7",
  "ÁNGELa",
  "Star 7 별",
  "a".repeat(24),
  "가".repeat(24),
  "가나다 ".repeat(6).trim(), // 23자 · 빈칸 5개
];

/** 화면도 규칙도 막는다. */
export const DISPLAY_NAME_BAD: string[] = ["", "가", "a".repeat(25), "가".repeat(25), "Jinii!", "hi!", "별⭐", "a_b", "a.b", "<b>", "가😀"];

/** 화면이 저장 전에 정리하는 꼴 — [넣은 글자, 저장되는 글자]. */
export const DISPLAY_NAME_NORMALIZE: [raw: string, saved: string][] = [
  ["  Jinii   Choi  ", "Jinii Choi"],
  ["최\t현진", "최 현진"],
  [" 새벽별 ", "새벽별"],
  ["가\n나", "가 나"],
];

/** 정리되지 않은 꼴 — 화면은 정리해서 보내므로, 규칙은 그대로 오면 막는다. */
export const DISPLAY_NAME_RAW_ONLY_BAD: string[] = [" Jinii", "Jinii ", "Jinii  Choi", "최\t현진", " ", "  "];
