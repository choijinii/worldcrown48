/**
 * newsCheckState — 결정 J(대표 2026-11-27): 경고가 남은 초안은 발행하지 못한다. 순수 모듈.
 *
 * 기사 문서에 서버만 쓰는 칸 넷(브라우저는 관리자도 못 바꾼다 — firestore.rules):
 *   checkWarnings   — 지금 글의 생성 뒤 검사 경고(newsCheck.checkDraftText)
 *   checkedText     — 그 검사를 한 글 { title, subhead, body } 의 사본
 *   checkBlocked    — 풀리지 않은 경고가 하나라도 있으면 true
 *   clearedWarnings — [경고 풀기]로 푼 경고 { rule, lang, field, match, by, at }(지우지 않고 쌓인다)
 *
 * 발행(초안 → 발행) 규칙: checkBlocked == false 이고, 발행하는 글 == checkedText(검사한 글 그대로)일 때만.
 * 저장 뒤 다시 검사는 onNewsCheck 트리거 — 글이 checkedText 와 다를 때만 쓴다(조회 수 같은 다른 칸 · 자기 쓰기는 그냥 지나감).
 * "같은 경고" = 검사 종류 · 언어 · 자리 · 걸린 말이 모두 같은 것(warningKey). 이미 푼 같은 경고로는 다시 잠그지 않는다.
 */
import type { DraftSeed, LocalizedBlocks, LocalizedText } from "../_news/articleDoc";
import { checkBodyPhotos, checkCrownCard, checkDraftText, checkFirstPhoto, checkForeignNames, findRateNames, type CheckWarning } from "./newsCheck";
import { PERSON_COUNT } from "./newsPersonEntries";
import { koOnly } from "../_news/translateOnPublish";

/** NEWS-10(D-168) — koOnly = 저장 뒤 검사: 경고는 한국어 판만 본다(옛 번역이 [발행]을 잠그지 않게). 검사한 글(checkedText)은 세 판 그대로. */
export interface CheckOptions {
  koOnly?: boolean;
  /** NEWS-15 — 크라운 카드 언급 잠금. false 일 때만 풀림(모르면 잠김으로 본다). */
  crownLocked?: boolean;
  /** NEWS-16 — 이어진 대회의 엔트리가 사람이다("48명"을 잡지 않는다). 모르면 아니다. */
  personEntries?: boolean;
}

export interface CheckedText {
  title: LocalizedText;
  subhead: LocalizedText;
  body: LocalizedBlocks;
}

export interface ClearedWarning extends CheckWarning {
  /** 푼 관리자 uid */
  by: string;
  /** 푼 시각(ms) */
  at: number;
}

export interface CheckPatch {
  checkWarnings: CheckWarning[];
  checkedText: CheckedText;
  checkBlocked: boolean;
}

type Doc = Record<string, unknown>;

export function warningKey(w: CheckWarning): string {
  return `${w.rule}|${w.lang}|${w.field}|${w.match}`;
}

function textOf(d: Doc): CheckedText {
  return {
    title: d.title as LocalizedText,
    subhead: d.subhead as LocalizedText,
    body: d.body as LocalizedBlocks,
  };
}

/** 키 순서와 상관없이 같은 값인가(Firestore 가 돌려주는 맵은 키 순서를 보장하지 않는다). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a as Doc).filter((k) => (a as Doc)[k] !== undefined);
    const kb = Object.keys(b as Doc).filter((k) => (b as Doc)[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => sameValue((a as Doc)[k], (b as Doc)[k]));
  }
  return false;
}

function clearedKeys(d: Doc): Set<string> {
  const list = Array.isArray(d.clearedWarnings) ? (d.clearedWarnings as CheckWarning[]) : [];
  return new Set(list.map(warningKey));
}

/** NEWS-11 — 사진 빨강(rule "photo")은 [경고 풀기]로 풀리지 않는다: 출처 없는 · 남의 · 내린 사진은 발행되지 않는다. */
const unclearable = (w: CheckWarning) => w.rule === "photo";

/**
 * 지금 글을 검사한 결과 칸(풀린 경고는 잠그지 않는다 · 사진 빨강은 늘 잠근다).
 * missingPhotoIds = 본문 사진 가운데 폴더 기록이 없는(내린) 사진 id — 트리거가 Firestore 에서 읽어 넘긴다(없으면 빈 것).
 */
export function checkPatchFor(d: Doc, missingPhotoIds: ReadonlySet<string> = new Set(), opts: CheckOptions = {}): CheckPatch {
  const text = textOf(d);
  const seen = opts.koOnly ? koOnly(text) : text;
  const checkWarnings = [
    ...checkDraftText(seen, opts.personEntries),
    // WEEKLY-1 — 주간 차트 초안에 다른 대회 이름(목록은 만들 때 정한 draftSeed.foreign).
    ...checkForeignNames(seen, (d.draftSeed as DraftSeed | undefined)?.foreign),
    ...(opts.crownLocked === false ? [] : checkCrownCard(seen)),
    ...checkBodyPhotos({ slug: String(d.slug ?? ""), body: seen.body }, missingPhotoIds),
    // 대표 2026-12-21 — 첫 사진 출처 빈칸(세 판이 함께 쓰는 한 장 · 한국어 한 줄).
    ...checkFirstPhoto(d.photo),
  ];
  const cleared = clearedKeys(d);
  return { checkWarnings, checkedText: text, checkBlocked: checkWarnings.some((w) => unclearable(w) || !cleared.has(warningKey(w))) };
}

/** 저장된 경고에 첫 사진 빨강이 있나. */
const hasFirstPhotoWarning = (d: Doc) => Array.isArray(d.checkWarnings) && (d.checkWarnings as CheckWarning[]).some((w) => w.rule === "photo" && w.field === "photo");

/** 글은 그대로인데 지금 규칙으로는 경고가 아닌 것이 남아 있나 — 풀린 크라운 카드 · 사람 대회의 "48명" · "…률"(NEWS-16). */
const staleWarning = (d: Doc, opts: CheckOptions) =>
  Array.isArray(d.checkWarnings) &&
  (d.checkWarnings as CheckWarning[]).some(
    (w) =>
      (w.rule === "crown_card" && opts.crownLocked === false) ||
      (w.match === PERSON_COUNT && opts.personEntries === true) ||
      (w.rule === "rate_name" && w.lang === "ko" && findRateNames("ko", w.match).length === 0),
  );

/**
 * 저장 뒤 다시 검사 — 글이 검사한 글과 같고 첫 사진 빨강 여부도 저장된 경고와 같으면 null(쓰지 않음).
 * 사진만 바꿔도(출처를 비우거나 채움) 다시 검사한다(대표 2026-12-21). 상태(status)는 절대 건드리지 않는다.
 */
export function recheckPatch(d: Doc, missingPhotoIds?: ReadonlySet<string>, opts: CheckOptions = {}): CheckPatch | null {
  const photoSame = checkFirstPhoto(d.photo).length > 0 === hasFirstPhotoWarning(d);
  if (d.checkedText !== undefined && sameValue(textOf(d), d.checkedText) && photoSame && !staleWarning(d, opts)) return null;
  return checkPatchFor(d, missingPhotoIds, opts);
}

export type ClearPlan =
  | { ok: true; cleared: CheckWarning[]; patch: { clearedWarnings: ClearedWarning[]; checkBlocked: boolean } }
  | { ok: false; code: "not-found" | "check-pending" };

/**
 * [경고 풀기] — 그 초안의 지금 경고를 모두 "풀림"으로 적는다. 글을 고친 뒤 아직 다시 검사하지 않았으면 거절
 * (관리자가 본 적 없는 경고를 풀지 않게 — 몇 초 뒤 다시 누르면 된다).
 */
export function planClearWarnings(d: Doc | undefined, uid: string, nowMs: number): ClearPlan {
  if (!d) return { ok: false, code: "not-found" };
  if (d.checkedText === undefined || !sameValue(textOf(d), d.checkedText)) return { ok: false, code: "check-pending" };
  const before = Array.isArray(d.clearedWarnings) ? (d.clearedWarnings as ClearedWarning[]) : [];
  const have = new Set(before.map(warningKey));
  const current = Array.isArray(d.checkWarnings) ? (d.checkWarnings as CheckWarning[]) : [];
  const cleared = current.filter((w) => !unclearable(w) && !have.has(warningKey(w)));
  const strip = (w: CheckWarning): CheckWarning => ({ rule: w.rule, lang: w.lang, field: w.field, match: w.match });
  return {
    ok: true,
    cleared: cleared.map(strip),
    patch: { clearedWarnings: [...before, ...cleared.map((w) => ({ ...strip(w), by: uid, at: nowMs }))], checkBlocked: current.some(unclearable) },
  };
}
