/**
 * articlePage — 기사 페이지 `/news/[slug]` 머리 · 꼬리의 작은 규칙 (NEWS-4 PR 3 · 원장 D-136 · 캔버스 ②). 순수 모듈.
 *
 *   머리 한 줄   "분야 · 분류 · 발표 날짜" 만(서명 · 데이터 기준 · 고친 시각은 꼬리로)
 *   차트 단추    대회가 이어진 기사에만 [이 대회 차트 보기]
 */

/** 발표 날짜 — 한국 날짜 "YYYY-MM-DD". */
export function formatAnnouncedDate(ms: number | null): string {
  if (ms === null) return "";
  return new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 머리 한 줄 — 없는 조각은 뺀다. */
export function articleKicker(area: string | null, sectionName: string, announced: string): string {
  return [area, sectionName, announced].filter(Boolean).join(" · ");
}

/** [이 대회 차트 보기]가 가는 곳 — 대회가 없는 기사는 null(단추를 그리지 않는다). */
export function articleChartHref(a: { tournamentId?: string; evidence: { tournamentId?: string } }): string | null {
  const id = a.tournamentId || a.evidence.tournamentId;
  return id ? `/arena/${encodeURIComponent(id)}/ranking` : null;
}
