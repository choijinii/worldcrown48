/**
 * translateOnPublish — NEWS-10(원장 D-168): 번역은 발행 직전에 한 번. 순수 모듈.
 *
 * 초안은 한국어만 쓰고, 영어 · 스페인어는 [발행] · [다시 발행] 때 그 순간의 한국어로 서버가 만든다.
 * 서버 전용 칸 `translatedKo` = 마지막 번역에 쓴 한국어 { title, subhead, body }. 지금 한국어가 이것과 글자 단위로 다르면
 * 다시 번역하고, 같으면 번역하지 않는다(영어 · 스페인어만 고친 것은 그대로 둔다).
 *
 * import 는 "./articleDoc" 타입만(copy-news.mjs 가 functions `_news/` 로 그대로 복사).
 */
import type { ArticleBlock, LocalizedBlocks, LocalizedText } from "./articleDoc";

export interface KoText {
  title: string;
  subhead: string;
  body: ArticleBlock[];
}
type Doc = Record<string, unknown>;

/** 키 순서와 상관없이 같은 값인가(Firestore 맵은 키 순서를 보장하지 않는다 · undefined 칸 무시). */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = (x: object) => Object.keys(x).filter((k) => (x as Doc)[k] !== undefined);
    const ka = keys(a);
    return ka.length === keys(b).length && ka.every((k) => same((a as Doc)[k], (b as Doc)[k]));
  }
  return false;
}

/** 문서의 한국어 판. */
export function koText(d: Doc): KoText {
  return {
    title: (d.title as LocalizedText | undefined)?.ko ?? "",
    subhead: (d.subhead as LocalizedText | undefined)?.ko ?? "",
    body: (d.body as LocalizedBlocks | undefined)?.ko ?? [],
  };
}

const own = (o: Doc | null | undefined, k: string) => !!o && Object.prototype.hasOwnProperty.call(o, k);

/**
 * 비교 기준 — 고친 판의 기록 → 기사의 기록 → (발행된 기사면) 지면 한국어(옛 기사는 그 한국어로 번역해 발행됐다) → 없음.
 */
export function translationBase(article: Doc, revision?: Doc | null): KoText | null {
  if (own(revision, "translatedKo") && revision!.translatedKo) return revision!.translatedKo as KoText;
  if (article.translatedKo) return article.translatedKo as KoText;
  if (article.status === "published") return koText(article);
  return null;
}

/** 번역할지 — 기준이 없거나 · 지금 한국어가 기준과 다르거나 · 영어 · 스페인어 제목이 비었으면(빈 판으로 나가지 않게). */
export function needsTranslation(work: Doc, base: KoText | null): boolean {
  const t = (work.title ?? {}) as Partial<LocalizedText>;
  if (!(t.en ?? "").trim() || !(t.es ?? "").trim()) return true;
  return !base || !same(koText(work), base);
}

/** 한국어만 — 영어 · 스페인어는 빈 글 · 빈 본문(초안 만드는 길). */
export function koOnly(t: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }): {
  title: LocalizedText;
  subhead: LocalizedText;
  body: LocalizedBlocks;
} {
  return {
    title: { ko: t.title?.ko ?? "", en: "", es: "" },
    subhead: { ko: t.subhead?.ko ?? "", en: "", es: "" },
    body: { ko: t.body?.ko ?? [], en: [], es: [] },
  };
}

/** 검사용 사본 — 다른 칸은 그대로 · 글은 한국어 판만(저장 뒤 검사는 한국어만 본다 · 옛 번역이 단추를 잠그지 않게). */
export function koOnlyView(d: Doc): Doc {
  return { ...d, ...koOnly(d as { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }) };
}
