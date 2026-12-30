/**
 * seed-categories.lib.mjs — the canonical `categories` collection payload (TX-0).
 *
 * Pure data (no firebase-admin / no I/O) so it unit-tests in the repo's node-env
 * Vitest — matching seed-preview.lib.mjs. The runnable seeder
 * (seed-categories.mjs) imports SEED_CATEGORIES and writes one doc per id.
 *
 * The 11 categories + their status/phase are the 대표-confirmed 3-phase launch
 * plan (§3 item 2 · §4 매핑표, 2026-07-10). Category ids are UPPER_SNAKE; the
 * display name is name.{ko,en,es}. `phase` is the 순차 런칭 단계 (0 = hidden 보존,
 * 1·2·3 = 1·2·3차); `order` is the display sort order.
 *
 *   1차 (live)      : KPOP · CREATOR
 *   1차 (scheduled) : CELEB — 아이돌 · 배우 · 방송인이 섞인 대회(쪽지 D-184). 첫 셀럽 대회를 발행하는 날 live
 *   2차 (scheduled) : KDRAMA · ESPORTS
 *   3차 (scheduled) : ANIME_WEBTOON · GLOBAL_POP · HOLLYWOOD
 *   보존 (hidden)   : FOOTBALL · GAMING · OTHER
 *
 * CELEB 을 CREATOR 바로 다음에 두려고 KPOP · CREATOR 의 order 를 0 · 1 로 당겼다 — 뒤 8개를 하나씩 미는 대신
 * 둘만 바뀐다(보이는 순서는 같다). 이미 채워진 DB 에 하나를 더할 때는 seed-categories.mjs 가 아니라 set-category.mjs.
 *
 * NOTE: Voter-facing surfacing (which statuses show where) is the Pitch/Arena
 * 개편 모듈 몫 — TX-0 seeds DATA only (§3 item 2). Changing a launch date later =
 * a data edit (status/phase), never a deploy.
 */

/** @typedef {{ id: string, name: { ko: string, en: string, es: string }, status: 'hidden'|'scheduled'|'live', phase: number, order: number }} SeedCategory */

/** @type {SeedCategory[]} */
export const SEED_CATEGORIES = [
  { id: "KPOP", name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 0 },
  { id: "CREATOR", name: { ko: "크리에이터", en: "Creator", es: "Creador" }, status: "live", phase: 1, order: 1 },
  { id: "CELEB", name: { ko: "셀럽", en: "CELEB", es: "CELEB" }, status: "scheduled", phase: 1, order: 2 },
  { id: "KDRAMA", name: { ko: "K-드라마", en: "K-Drama", es: "K-Drama" }, status: "scheduled", phase: 2, order: 3 },
  { id: "ESPORTS", name: { ko: "e스포츠", en: "Esports", es: "Esports" }, status: "scheduled", phase: 2, order: 4 },
  { id: "ANIME_WEBTOON", name: { ko: "애니 & 웹툰", en: "Anime & Webtoon", es: "Anime y Webtoon" }, status: "scheduled", phase: 3, order: 5 },
  { id: "GLOBAL_POP", name: { ko: "글로벌 팝", en: "Global Pop", es: "Pop Global" }, status: "scheduled", phase: 3, order: 6 },
  { id: "HOLLYWOOD", name: { ko: "할리우드", en: "Hollywood", es: "Hollywood" }, status: "scheduled", phase: 3, order: 7 },
  { id: "FOOTBALL", name: { ko: "축구", en: "Football", es: "Fútbol" }, status: "hidden", phase: 0, order: 8 },
  { id: "GAMING", name: { ko: "게임", en: "Gaming", es: "Gaming" }, status: "hidden", phase: 0, order: 9 },
  { id: "OTHER", name: { ko: "기타", en: "Other", es: "Otros" }, status: "hidden", phase: 0, order: 10 },
];

/** 카테고리 하나를 더하며 함께 바꿀 수 있는 다른 카테고리 order 의 수(지시서 CELEB-1B §12). */
const MAX_REORDER = 3;
const STATUSES = ["hidden", "scheduled", "live"];

/**
 * 이미 채워진 `categories` 에 씨앗 목록의 카테고리 하나를 더하는 계획(순수). 이미 있으면 빈 계획 — 운영자가 바꾼
 * 이름 · 상태 · 순서를 덮지 않는다. 순서가 겹치거나 다른 카테고리를 3개 넘게 바꿔야 하면 던진다.
 * @param {{ id: string, order: number }[]} current
 * @param {string} id
 * @returns {{ exists: boolean, create: SeedCategory | null, reorder: { id: string, from: number, to: number }[] }}
 */
export function planAddCategory(current, id) {
  const seed = SEED_CATEGORIES.find((c) => c.id === id);
  if (!seed) throw new Error(`${id}: 씨앗 목록에 없는 카테고리`);
  if (current.some((c) => c.id === id)) return { exists: true, create: null, reorder: [] };
  const want = new Map(SEED_CATEGORIES.map((c) => [c.id, c.order]));
  const reorder = current
    .filter((c) => want.has(c.id) && want.get(c.id) !== c.order)
    .map((c) => ({ id: c.id, from: c.order, to: want.get(c.id) }));
  if (reorder.length > MAX_REORDER) throw new Error(`다른 카테고리 순서를 ${reorder.length}개 바꿔야 한다(3개까지) — 멈춘다`);
  const after = [...current.map((c) => want.get(c.id) ?? c.order), seed.order];
  if (new Set(after).size !== after.length) throw new Error(`order 가 겹친다 — 멈춘다: ${after.join(", ")}`);
  return { exists: false, create: seed, reorder };
}

/**
 * 상태 바꾸기 계획(순수) — 그 카테고리의 status 하나만.
 * @param {{ id: string, status: string }[]} current
 * @param {string} id
 * @param {string} status
 */
export function planSetStatus(current, id, status) {
  if (!STATUSES.includes(status)) throw new Error(`${status}: 없는 상태(${STATUSES.join(" · ")})`);
  const doc = current.find((c) => c.id === id);
  if (!doc) throw new Error(`${id}: DB 에 없는 카테고리 — 먼저 --add`);
  return { id, from: doc.status, to: status, changed: doc.status !== status };
}
