/**
 * deskKeep — [템플릿 다시 적용] · [다시 쓰기] 뒤에도 그림(인포그래픽) · 요약 띠를 남긴다 (NEWS-5 · 지시서 §5). 순수 모듈.
 *
 * AI 는 글을 새로 쓴다. 지금 한국어 판에 그림 · 띠가 하나라도 있으면:
 *   - AI 답의 새 그림은 버리고(AI 가 만든 그림과 대표가 넣은 그림은 저장 모양이 같아 가려낼 수 없다 — 둘 다 대표가 고칠 수 있는 그림이라 함께 남긴다),
 *   - 옛 그림 · 띠를 "그 조각 앞의 글 조각(lead · paragraph · closer) 수" 자리에 다시 꽂는다. 새 글이 짧으면 클로저 앞.
 *   - 언어마다 그 판의 옛 조각(그 판 글자)을 쓰고, 옛 판이 비었거나 순서가 달라 같은 조각을 못 찾으면 한국어 조각을 쓴다.
 * 없으면 새 판 그대로(지금 동작).
 *
 * import 는 "./articleDoc" 만(copy-news.mjs 가 functions `_news/` 로 그대로 복사한다).
 */
import type { ArticleBlock, Lang, LocalizedBlocks } from "./articleDoc";

const LANG_LIST: Lang[] = ["ko", "en", "es"];
const isText = (b: ArticleBlock) => b.type === "lead" || b.type === "paragraph" || b.type === "closer";
// NEWS-11 — 본문 사진도 대표가 넣은 조각이라 남긴다(원장 D-167).
const isKept = (b: ArticleBlock) => b.type === "infographic" || b.type === "hero" || b.type === "photo";

interface Kept {
  /** 옛 한국어 판에서의 자리. */
  at: number;
  /** 이 조각 앞의 글 조각 수. */
  anchor: number;
}

function keptOf(ko: ArticleBlock[]): Kept[] {
  const out: Kept[] = [];
  let texts = 0;
  ko.forEach((b, at) => {
    if (isKept(b)) out.push({ at, anchor: texts });
    else if (isText(b)) texts += 1;
  });
  return out;
}

const sameShape = (a: ArticleBlock[] | undefined, b: ArticleBlock[]) =>
  !!a && a.length === b.length && a.every((x, i) => x?.type === b[i]?.type);

function place(fresh: ArticleBlock[], pieces: { anchor: number; block: ArticleBlock }[]): ArticleBlock[] {
  const base = fresh.filter((b) => !isKept(b));
  const closerAt = base.findIndex((b) => b.type === "closer");
  const textsBeforeCloser = base.slice(0, closerAt < 0 ? base.length : closerAt).filter(isText).length;
  const out: ArticleBlock[] = [];
  let texts = 0;
  let p = 0;
  const flush = () => {
    while (p < pieces.length && Math.min(pieces[p].anchor, textsBeforeCloser) <= texts) out.push(pieces[p++].block);
  };
  flush();
  for (const b of base) {
    if (b.type === "closer") {
      // 남은 조각은 모두 클로저 앞.
      while (p < pieces.length) out.push(pieces[p++].block);
    }
    out.push(b);
    if (isText(b)) {
      texts += 1;
      flush();
    }
  }
  while (p < pieces.length) out.push(pieces[p++].block);
  return out;
}

export function keepDeskFigures(old: LocalizedBlocks, fresh: LocalizedBlocks): LocalizedBlocks {
  const ko = old?.ko ?? [];
  const kept = keptOf(ko);
  if (kept.length === 0) return fresh;
  const out = { ...fresh } as LocalizedBlocks;
  for (const l of LANG_LIST) {
    const f = fresh[l] ?? [];
    if (f.length === 0) continue;
    const own = sameShape(old[l], ko) ? old[l] : ko;
    out[l] = place(
      f,
      kept.map((k) => ({ anchor: k.anchor, block: own[k.at] })),
    );
  }
  return out;
}
