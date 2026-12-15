/**
 * newsTextHistoryCore — 저장 기록 (NEWS-8 PR 2 ③ · 원장 D-162). 주입식 deps · Firestore 무의존.
 *
 * news/{slug} 의 글(제목 · 부제 · 본문 세 언어)이 바뀌면 — 편집기 [저장]이든 서버가 같은 문서의 글을 바꾸는 길
 * ([템플릿 다시 적용] · [제안대로 고치기] 등)이든 — 바뀌기 직전 글을 news/{slug}/textHistory 에 남기고, 기사마다
 * 최근 TEXT_HISTORY_MAX(20)번만 둔다(넘으면 가장 오래된 것부터 지운다). 사진 · 출처 · 근거 · 검사 칸은 남기지 않는다.
 * 서버의 그림 · 요약 띠 글자 번역 쓰기(NEWS-7 ② · figureAuto 가 바뀌는 쓰기)는 남기지 않는다 — 대표의 저장 한 번에
 * 기록 한 줄(번역 전 중간 글이 따로 한 줄 차지하지 않게).
 * 트리거 어댑터 = functions/src/newsTextHistory.ts.
 */
import { historyOverflow, textChanged, textOf } from "../_news/textHistory";

type Doc = Record<string, unknown>;

const stable = (v: unknown): string => JSON.stringify(v ?? null);

export interface TextHistoryDeps {
  now: () => number;
  add: (slug: string, data: Doc) => Promise<void>;
  /** 그 기사의 기록 id — 최신(savedAtMs 큰 것)이 앞. */
  listIdsNewestFirst: (slug: string) => Promise<string[]>;
  remove: (slug: string, ids: string[]) => Promise<void>;
}

/** 남겼으면 true. 새로 생긴 문서 · 지운 문서 · 글이 그대로인 바뀜은 남기지 않는다. */
export async function recordTextHistoryCore(slug: string, before: Doc | null, after: Doc | null, deps: TextHistoryDeps): Promise<boolean> {
  if (before && !after) {
    // 기사가 지워졌다 — 그 기사의 기록도 남기지 않는다(옛 글이 주인 없이 남지 않게).
    const all = await deps.listIdsNewestFirst(slug);
    if (all.length > 0) await deps.remove(slug, all);
    return false;
  }
  if (!before || !after || !textChanged(before, after)) return false;
  if (stable(before.figureAuto) !== stable(after.figureAuto)) return false;
  await deps.add(slug, { ...textOf(before), savedAtMs: deps.now(), status: before.status ?? null });
  const extra = historyOverflow(await deps.listIdsNewestFirst(slug));
  if (extra.length > 0) await deps.remove(slug, extra);
  return true;
}
