/**
 * articleRevision — 발행된 기사의 "고친 판"과 [다시 발행] 판단 (PRESS-1 PR 3 · 설계 5-3a · 대표 2026-12-08).
 *
 * 발행된 기사를 고치면 지면(`news/{slug}`)은 옛 판 그대로 두고, 고친 것은 `news_revisions/{slug}`(관리자만 읽기 ·
 * 서버만 쓰기)에 따로 둔다. 빨강 0 · 노랑 처리 끝이면 [다시 발행]으로 고친 판의 칸을 지면으로 옮기고 고친 시각을 적는다.
 *
 * 고친 판 문서에 **칸이 있으면** 그 칸이 고쳐진 것이다(값이 null = 비움). 없는 칸은 지면 그대로.
 * 이번에 실리는 칸은 photo 하나 — 글(제목 · 부제 · 본문)은 NEWS-4 에서 REVISION_FIELDS 에 더한다.
 *
 * import 는 "./articleDoc" 만(copy-news.mjs 가 functions `_news/` 로 그대로 복사).
 */
import type { ArticlePhoto } from "./articleDoc";

export const REVISION_FIELDS = ["photo"] as const;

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

/**
 * [다시 발행] 판단. 막는 조건은 firestore.rules `newsPublishPassed()` 와 같다 —
 * checkBlocked · proofBlocked 가 둘 다 false 일 때만 통과(검사 전 = 칸이 없음 = 막힘).
 */
export function republishPlan(article: Record<string, unknown> | null, revision: Record<string, unknown> | null): RepublishPlan {
  if (!article || article.status !== "published") return { outcome: "not-published" };
  if (!revision || !hasRevision(revision)) return { outcome: "nothing" };
  if (article.checkBlocked !== false || article.proofBlocked !== false) return { outcome: "blocked" };

  const patch: Record<string, unknown> = {};
  for (const f of REVISION_FIELDS) if (own(revision, f)) patch[f] = revision[f] ?? null;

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
