/**
 * nameEvidence — 공식 이름 찾기(원장 D-170)의 글자 비교.
 *
 * "근거 글에 글자 그대로 있다"를 판정한다 — 대소문자 · 띄어쓰기 · 기호만 무시하고 글자는 그대로.
 * AI 가 고른 이름이 검색 결과 글에 없으면 지어낸 것으로 보고 쓰지 않는다.
 */
export interface EntryLike {
  name: string;
  affiliation?: string;
  imageSearchKeyword?: string;
}

/** 비교용 — 호환 글자 정리 · 소문자 · 글자와 숫자만. */
export function normName(s: string | undefined | null): string {
  return (s ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function sameName(a: string | undefined, b: string | undefined): boolean {
  const x = normName(a);
  return x !== "" && x === normName(b);
}

export function appearsIn(text: string, name: string): boolean {
  const n = normName(name);
  return n !== "" && normName(text).includes(n);
}

/** 그림 검색어에 붙는 군말(사람을 가리키지 않는 낱말). */
const NOISE = new Set([
  "stage", "performance", "live", "fancam", "facecam", "mv", "dance", "cover", "concert", "official",
  "video", "music", "show", "focus", "practice", "choreography", "solo", "special", "직캠", "무대", "공연",
]);

/** 그림 검색어 → 사람 · 그룹 낱말만("IVE Leeseo stage performance" → "IVE Leeseo"). */
export function personWords(keyword: string | undefined): string {
  return (keyword ?? "")
    .split(/\s+/)
    .filter((w) => w && !NOISE.has(w.toLowerCase()))
    .join(" ")
    .trim();
}

/** 칸 하나의 웹 검색어. 그림 검색어가 맞는 사람을 가리켰다(2026-12-21 네 칸) — 그것을 먼저 쓴다. */
export function personQuery(e: EntryLike): string {
  const pw = personWords(e.imageSearchKeyword);
  const base = pw || `${e.name ?? ""} ${e.affiliation ?? ""}`;
  return `${base.replace(/\s+/g, " ").trim()} 프로필`;
}
