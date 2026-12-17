/**
 * deskRevision — 뉴스데스크 편집기가 보는 기사 = 지면 기사 위에 글 고친 판을 얹은 것 (NEWS-7 ③ · 원장 D-133 남은 몫).
 *
 * 발행된 기사의 [저장]은 고친 판(news_revisions/{slug})에 적히고 지면은 [다시 발행] 전까지 옛 판 그대로다.
 * 편집기는 고친 글과 그 글의 검사(빨강 · 노랑)를 보여 줘야 하므로, 고친 판에 있는 칸만 기사 기록 위에 얹는다.
 * 고친 판에 아직 없는 검사 칸(저장 직후 · 서버 검사 전)은 지면 기사 값 그대로 — 그 사이 [다시 발행]은 서버가 막는다.
 */
import { REVISION_CHECK_FIELDS, REVISION_TEXT_FIELDS, hasTextRevision } from "./articleRevision";
import { toArticleRecord, type ArticleRecord } from "./articleRecord";

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function withTextRevision(record: ArticleRecord, revision: Record<string, unknown> | null): { record: ArticleRecord; textPending: boolean } {
  if (record.status !== "published" || !revision || !hasTextRevision(revision)) return { record, textPending: false };
  const mapped = toArticleRecord(record.slug, { ...revision, status: record.status, template: record.template });
  const out = { ...record } as Record<string, unknown>;
  for (const f of [...REVISION_TEXT_FIELDS, ...REVISION_CHECK_FIELDS]) {
    if (own(revision, f) && own(mapped, f)) out[f] = (mapped as unknown as Record<string, unknown>)[f];
  }
  return { record: out as unknown as ArticleRecord, textPending: true };
}
