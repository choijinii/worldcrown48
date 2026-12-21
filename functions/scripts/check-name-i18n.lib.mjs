/**
 * check-name-i18n.lib.mjs — 열린 대회 엔트리의 영어·스페인어 이름 검사 (ENTRY-NAME-1 · 원장 D-61).
 *
 * 읽기만 한다. 열린 대회(status "active")의 엔트리마다 `nameI18n.en`·`nameI18n.es` 가
 * 비었거나 한글이 들었는지 센다. 빈칸이면 영어·스페인어 화면과 차트에 한글 이름이 그대로 나온다.
 *
 * 빈칸 자체는 허락된 상태다(원장 D-61 · 대표 2026-10-24 A안 — 틀린 이름보다 빈칸). 이 검사는
 * 저장을 막지 않고, 사람이 고칠 것이 몇 개 남았는지만 보여 준다. 고치는 길 =
 * The Lab "내 Tournament" 이름 언어 칸 또는 backfill-name-i18n.mjs --write.
 */
const HANGUL_RE = /[가-힣ᄀ-ᇿ㄰-㆏]/;

function str(v) {
  return typeof v === "string" ? v.trim() : "";
}

/** 엔트리 하나의 문제 — 없으면 null. 순서: en 빈칸 → en 한글 → es 빈칸 → es 한글. */
export function nameI18nProblem(c) {
  const en = str(c?.nameI18n?.en);
  const es = str(c?.nameI18n?.es);
  if (!en) return "empty-en";
  if (HANGUL_RE.test(en)) return "hangul-en";
  if (!es) return "empty-es";
  if (HANGUL_RE.test(es)) return "hangul-es";
  return null;
}

/** 열린 대회 전체 검사(순수). problems 는 대회 순서 → 엔트리 순서. */
export function checkNameI18n(tournaments, contestants) {
  const open = tournaments.filter((t) => t?.status === "active");
  const openIds = new Set(open.map((t) => t.id));
  const list = contestants
    .filter((c) => openIds.has(c?.tournamentId))
    .slice()
    .sort((a, b) => {
      const ta = open.findIndex((t) => t.id === a.tournamentId);
      const tb = open.findIndex((t) => t.id === b.tournamentId);
      return ta - tb || (a.order ?? 0) - (b.order ?? 0);
    });
  const problems = [];
  for (const c of list) {
    const problem = nameI18nProblem(c);
    if (problem) problems.push({ tournamentId: c.tournamentId, id: c.id, order: c.order ?? 0, name: str(c.name), problem });
  }
  return { tournaments: open.length, checked: list.length, problems };
}
