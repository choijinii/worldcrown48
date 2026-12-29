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

const isPhoto = (b: ArticleBlock) => b.type === "photo";
type Labelled = { label?: unknown; text?: unknown };
/**
 * 그림 조각은 글자만 — 제목 · 설명 · 주석 · 항목 이름과 글 · 가로 칸 이름 · 선 이름. 숫자 · 강조 · 기준값은 편집기가 세 판에 함께
 * 맞추는 데이터라 번역 사유가 아니다(TIOZ-CHECK-2 · 2026-12-22: 영어 그림만 고쳤는데 한국어 그림의 highlight:false 가 빠져
 * 다시 번역되고 대표가 고친 영어가 덮였다 · 20261221-d80ba3).
 */
function figureWords(b: ArticleBlock): unknown {
  if (b.type !== "infographic") return b;
  const f = b as unknown as {
    title?: unknown;
    desc?: unknown;
    note?: unknown;
    items?: (Labelled & { unit?: unknown; note?: unknown })[];
    points?: unknown[];
    series?: Labelled[];
    events?: { title?: unknown; note?: unknown }[];
  };
  return {
    type: b.type,
    title: f.title,
    desc: f.desc,
    note: f.note,
    // NEWS-13 — 요약 카드 단위 · 덧붙이는 글(unit · note) · 타임라인 사건 제목 · 덧붙이는 글(날짜는 데이터).
    items: f.items?.map((it) => ({ label: it.label, text: it.text, unit: it.unit, note: it.note })),
    points: f.points,
    series: f.series?.map((s) => s.label),
    events: f.events?.map((e) => ({ title: e.title, note: e.note })),
  };
}
/** 번역 대상 글만 — 사진 조각(데이터 · 번역하지 않음)은 빼고 · 그림 조각은 글자만. */
const wordsOf = (t: KoText) => ({ title: t.title, subhead: t.subhead, body: t.body.filter((b) => !isPhoto(b)).map(figureWords) });

/**
 * 다른 언어 판을 한국어 판의 사진 자리에 맞춘다 — 그 판의 글 조각은 차례 그대로 두고, 사진 조각은 한국어 판의 자리 · 값으로.
 * 글 조각의 수 · 종류가 한국어 판과 어긋나면 null(맞출 수 없음 → 번역해야 한다).
 */
export function photoSynced(ko: ArticleBlock[], other: ArticleBlock[]): ArticleBlock[] | null {
  const words = other.filter((b) => !isPhoto(b));
  const koWords = ko.filter((b) => !isPhoto(b));
  if (words.length !== koWords.length || words.some((b, i) => b.type !== koWords[i].type)) return null;
  let i = 0;
  return ko.map((b) => (isPhoto(b) ? b : words[i++]));
}

/**
 * 번역할지 — 기준이 없거나 · 지금 한국어 글자가 기준과 다르거나 · 영어 · 스페인어 제목이 비었거나(빈 판으로 나가지 않게) ·
 * 영어 · 스페인어 판을 한국어 판에 맞출 수 없으면. 사진만 넣고 · 바꾸고 · 뺀 것은 번역 사유가 아니다(2026-12-19 실측 — 원장 D-168 보충).
 */
export function needsTranslation(work: Doc, base: KoText | null): boolean {
  const t = (work.title ?? {}) as Partial<LocalizedText>;
  if (!(t.en ?? "").trim() || !(t.es ?? "").trim()) return true;
  if (!base || !same(wordsOf(koText(work)), wordsOf(base))) return true;
  const body = (work.body ?? {}) as Partial<LocalizedBlocks>;
  const ko = body.ko ?? [];
  return photoSynced(ko, body.en ?? []) === null || photoSynced(ko, body.es ?? []) === null;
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
