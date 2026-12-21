/**
 * seed-official-names.lib.mjs — 우리 이름 사전(official_names) 첫 채우기의 계획 (ENTRY-NAME-2 · 원장 D-170).
 *
 * 재료 = 발행된 대회(초안 아님) 엔트리 중 영어 칸이 찬 것 — 대표가 확인해 넣었거나(백필 검수표 · 이름 언어 창)
 * 발행 때 받은 뒤 검수를 거친 이름이다. 같은 한글 이름 + 소속인데 영어가 엇갈리면 어느 쪽도 넣지 않고 알린다.
 * 이미 로마자인 이름(IVE)은 사전에 두지 않는다 — 찾기가 그대로 쓴다.
 */
const HANGUL = /[가-힣]/;
const str = (v) => (typeof v === "string" ? v.trim() : "");
const norm = (s) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function planDictionaryRows(tournaments, contestants) {
  const published = new Set(tournaments.filter((t) => t.status && t.status !== "draft").map((t) => t.id));
  const byKey = new Map();
  for (const c of contestants) {
    if (!published.has(c.tournamentId)) continue;
    const ko = str(c.name);
    const en = str(c.nameI18n?.en);
    if (!ko || !en || !HANGUL.test(ko) || HANGUL.test(en)) continue;
    const affiliation = str(c.affiliation);
    const key = `${norm(ko)}|${norm(affiliation)}`;
    const cur = byKey.get(key) ?? { ko, affiliation, ens: [] };
    if (!cur.ens.some((x) => norm(x) === norm(en))) cur.ens.push(en);
    byKey.set(key, cur);
  }
  const rows = [];
  const conflicts = [];
  for (const v of byKey.values()) {
    if (v.ens.length === 1) rows.push({ ko: v.ko, en: v.ens[0], affiliation: v.affiliation });
    else conflicts.push(v);
  }
  return { rows, conflicts };
}
