/**
 * articleRevision — 발행된 기사의 "고친 판"과 [다시 발행] 판단 (PRESS-1 PR 3 · 설계 5-3a · 대표 2026-12-08).
 *
 * 발행된 기사를 고치면 지면(`news/{slug}`)은 옛 판 그대로 두고, 고친 것은 `news_revisions/{slug}`(관리자만 읽기 ·
 * 서버만 쓰기)에 따로 둔다. 빨강 0 · 노랑 처리 끝이면 [다시 발행]으로 고친 판의 칸을 지면으로 옮기고 고친 시각을 적는다.
 *
 * 고친 판 문서에 **칸이 있으면** 그 칸이 고쳐진 것이다(값이 null = 비움). 없는 칸은 지면 그대로.
 * 실리는 칸 = 사진 · 제목 · 부제 · 본문(NEWS-7 ③ — 글 · 그림 · 띠 포함 · D-133 남은 몫).
 * 글 고친 판은 검사 칸(빨강 · 노랑 · 서버가 옮긴 그림 글자 목록)도 고친 판에 따로 둔다 — 지면 기사의 검사 칸은 지면 글 것이다.
 * [다시 발행]은 고친 판 글의 검사가 끝났을 때(빨강 0 · 노랑 처리 끝 · 검사한 글 = 지금 글)만 글과 검사 칸을 함께 옮긴다.
 *
 * 대표 2026-12-21 — 지금 보일 첫 사진(고친 판 사진 우선)의 출처가 비면 [다시 발행]은 막힌다(photoCredited · 빨강과 같은 판단).
 *
 * import 는 "./articleDoc" · "./articlePhoto" 만(copy-news.mjs 가 functions `_news/` 로 그대로 복사).
 */
import type { ArticlePhoto } from "./articleDoc";
import { photoCredited } from "./articlePhoto";

export const REVISION_TEXT_FIELDS = ["title", "subhead", "body"] as const;
export const REVISION_FIELDS = ["photo", ...REVISION_TEXT_FIELDS] as const;
/** 글 고친 판의 검사 칸 — 기사 문서의 서버 전용 칸과 같은 이름(다시 발행 때 그대로 옮긴다). */
export const REVISION_CHECK_FIELDS = [
  "checkWarnings",
  "checkedText",
  "checkBlocked",
  "clearedWarnings",
  "proofItems",
  "proofCheckedText",
  "proofKept",
  "proofBlocked",
  "proofStatus",
  "figureAuto",
  // NEWS-10(D-168) — 마지막 번역에 쓴 한국어([다시 발행] 앞 단계가 고친 판에 적고 · 다시 발행 때 지면으로 옮긴다).
  "translatedKo",
] as const;

export type RepublishPlan =
  | { outcome: "not-published" }
  | { outcome: "nothing" }
  | { outcome: "blocked" }
  | {
      outcome: "republish";
      /** 기사 문서에 옮길 칸. 값이 null 이면 그 칸을 지운다(부르는 쪽이 삭제 표시로 바꾼다). */
      patch: Record<string, unknown>;
      /** 지면에서 밀려난 직접 넣은 사진 — 옮긴 뒤 Storage 파일을 지운다. 없으면 null. */
      replacedPhoto: ArticlePhoto | null;
    };

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function hasRevision(revision: Record<string, unknown> | null | undefined): boolean {
  return !!revision && REVISION_FIELDS.some((f) => own(revision, f));
}

export function hasTextRevision(revision: Record<string, unknown> | null | undefined): boolean {
  return !!revision && REVISION_TEXT_FIELDS.some((f) => own(revision, f));
}

/** 키 순서와 상관없이 같은 값인가(Firestore 맵은 키 순서를 보장하지 않는다). */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const o = (x: object) => Object.keys(x).filter((k) => (x as Record<string, unknown>)[k] !== undefined);
    const ka = o(a);
    return ka.length === o(b).length && ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return false;
}
const textOf = (d: Record<string, unknown>) => ({ title: d.title, subhead: d.subhead, body: d.body });

/** 검사할 문서 — 지면 기사 위에 고친 판의 글 · 검사 칸을 얹는다(사진은 얹지 않는다). */
export function revisionWorkDoc(article: Record<string, unknown>, revision: Record<string, unknown> | null): Record<string, unknown> {
  const out: Record<string, unknown> = { ...article };
  if (!revision) return out;
  // 고친 판 사진도 얹는다 — 첫 사진 출처 빨강이 지금 보일 사진을 본다(대표 2026-12-21).
  for (const f of ["photo", ...REVISION_TEXT_FIELDS, ...REVISION_CHECK_FIELDS]) if (own(revision, f)) out[f] = revision[f];
  return out;
}

export type RevisionSavePlan =
  | { outcome: "not-published" }
  /** 고친 판에 글 세 칸을 적는다(검사는 저장 뒤 서버가). */
  | { outcome: "set"; text: { title: unknown; subhead: unknown; body: unknown } }
  /** 지면 글과 같아졌다 — 고친 판의 글 · 검사 칸을 지운다(사진 고친 판은 그대로). */
  | { outcome: "clear" };

/** 발행된 기사의 [저장] — 지면은 그대로 두고 고친 판에. */
export function revisionSavePlan(article: Record<string, unknown> | null, text: { title: unknown; subhead: unknown; body: unknown }): RevisionSavePlan {
  if (!article || article.status !== "published") return { outcome: "not-published" };
  if (same(textOf(article), text)) return { outcome: "clear" };
  return { outcome: "set", text: { title: text.title, subhead: text.subhead, body: text.body } };
}

/**
 * [다시 발행] 판단 — checkBlocked 가 false 일 때만 통과(검사 전 = 칸이 없음 = 막힘).
 * NEWS-10(원장 D-168) — 노랑(proofBlocked)은 막지 않는다. 글 고친 판의 checkBlocked 는 [다시 발행] 앞 단계
 * (prepareRepublishCore)가 번역 뒤 세 판으로 검사해 적은 것이다.
 */
export function republishPlan(article: Record<string, unknown> | null, revision: Record<string, unknown> | null): RepublishPlan {
  if (!article || article.status !== "published") return { outcome: "not-published" };
  if (!revision || !hasRevision(revision)) return { outcome: "nothing" };
  // 글 고친 판이면 그 글의 검사(고친 판 칸)를 본다 — 검사한 글이 지금 글과 같아야 한다(저장 직후 · 다시 검사 전이면 막힘).
  const gate = hasTextRevision(revision) ? revisionWorkDoc(article, revision) : article;
  if (gate.checkBlocked !== false) return { outcome: "blocked" };
  if (hasTextRevision(revision) && !same(gate.checkedText, textOf(gate))) return { outcome: "blocked" };
  // 지금 보일 첫 사진의 출처가 비었다 — 사진만 고친 고친 판도 막는다(저장 뒤 검사를 기다리지 않는다).
  const shown = (own(revision, "photo") ? revision.photo : article.photo) as ArticlePhoto | null | undefined;
  if (shown && !photoCredited(shown)) return { outcome: "blocked" };

  const patch: Record<string, unknown> = {};
  for (const f of REVISION_FIELDS) if (own(revision, f)) patch[f] = revision[f] ?? null;
  if (hasTextRevision(revision)) for (const f of REVISION_CHECK_FIELDS) if (own(revision, f)) patch[f] = revision[f];

  let replacedPhoto: ArticlePhoto | null = null;
  if (own(patch, "photo")) {
    const old = article.photo as ArticlePhoto | undefined;
    const next = patch.photo as ArticlePhoto | null;
    if (old && old.kind === "upload" && old.storagePath && old.storagePath !== next?.storagePath) replacedPhoto = old;
  }
  return { outcome: "republish", patch, replacedPhoto };
}

const KST_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 지면 "고친 시각 {시각}" 의 {시각} — "2026-12-08 14:30 KST"(세 언어 같은 모양). */
export function formatRevisedAt(ms: number): string {
  const p: Record<string, string> = {};
  for (const x of KST_FMT.formatToParts(new Date(ms))) p[x.type] = x.value;
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} KST`;
}
