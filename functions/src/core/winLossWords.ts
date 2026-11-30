/**
 * 승패 낱말 — 결정 N(대표 2026-11-29 · NEWS-3): 매치를 소재로 한 기사 · '승 · 패'가 들어 있는 기사는 만들지 않는다.
 * 목록은 여기 한 곳. 2층 문체 스킬(지시문)과 생성 뒤 검사(newsCheck · win_loss · 빨강)가 함께 쓴다.
 * 시험(newsCheck.test.ts)이 목록을 글자 그대로 지킨다.
 */
export const WIN_LOSS_WORDS = {
  ko: ["이겼다", "졌다", "꺾었다", "패배", "패했다", "탈락", "고배", "완패", "압승", "굴욕"],
  en: ["beat", "defeated", "lost to", "eliminated", "knocked out"],
  es: ["venció", "derrotó", "perdió ante", "eliminado"],
} as const;
