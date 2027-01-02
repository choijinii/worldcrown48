/**
 * newsKoTable — NEWS-15 가(대표 2027-01-01): 기사 한 건의 이름표(한글 ↔ 영어 · 한글을 확인하지 못한 이름). 순수 모듈.
 * 이름표는 초안의 draftSeed.names · koMissing 에 남아 바로잡기 · 노랑 · 번역 · 다시 쓰기 · 다시 적용이 같은 것을 본다.
 */
import type { ArticleBlock, DraftSeed, LocalizedBlocks } from "../_news/articleDoc";
import { figureTexts, mapFigureText } from "../_news/infographic";
import { englishInKo, hasHangul, koPairs, nameUsed, toKoreanNames, type KoPair } from "./koNames";
import type { KoName } from "./officialNames/koNameCore";
import type { ProofFinding } from "./newsProofCore";

type Doc = Record<string, unknown>;
export interface KoTable {
  names: KoPair[];
  /** 한글 이름을 확인하지 못한 엔트리(영어 그대로 쓴다). */
  koMissing: string[];
}

export function koTableOf(rows: readonly KoName[]): KoTable {
  return {
    names: rows.filter((r) => r.ko && r.en && r.en !== r.ko).map((r) => ({ ko: r.ko, en: r.en })),
    koMissing: rows.filter((r) => r.name && !r.ko).map((r) => r.name),
  };
}

/** 재료 줄의 이름 옆 한마디 — 한글 이름과 영어 이름을 나란히 싣는다. */
export function koNameNote(name: string, nameEn?: string): string {
  if (!hasHangul(name)) return name ? " (한글 이름 확인 안 됨 — 영어 그대로)" : "";
  return nameEn && nameEn !== name ? ` (영어 · 스페인어 기사 이름: ${nameEn})` : "";
}

/** 다시 쓰기 · 다시 적용 · 사설 · 기획의 지시문에 붙이는 이름표. */
export function koTableLines(t: KoTable): string[] {
  if (t.names.length === 0 && t.koMissing.length === 0) return [];
  return [
    "",
    "엔트리 이름(한국어판에는 맨 앞 이름만 쓴다 — 지금 초안이 영어 이름으로 썼어도 한글 이름으로 고쳐 쓴다):",
    ...t.names.map((n) => `  - ${n.ko}${koNameNote(n.ko, n.en)}`),
    ...t.koMissing.map((n) => `  - ${n}${koNameNote(n)}`),
  ];
}

/** 그 기사의 이름표 — 처음 재료 + 외신 이름표. */
export function koTableFromDoc(d: Doc): KoTable {
  const seed = (d.draftSeed ?? {}) as { names?: unknown; koMissing?: unknown };
  return {
    names: koPairs([...(Array.isArray(seed.names) ? seed.names : []), ...(Array.isArray(d.sourceNames) ? d.sourceNames : [])]),
    koMissing: Array.isArray(seed.koMissing) ? seed.koMissing.filter((n): n is string => typeof n === "string" && n.trim() !== "") : [],
  };
}

/** 새로 찾은 이름표를 처음 재료 칸에 합친다(이미 있던 짝이 먼저 · 이제 한글을 찾은 이름은 koMissing 에서 빠진다). */
export function withKoTable(d: Doc, t: KoTable): Doc {
  const seed = d.draftSeed as DraftSeed | undefined;
  const had = Array.isArray(seed?.names) ? seed!.names! : [];
  const names = [...had, ...t.names.filter((n) => !had.some((h) => h.ko === n.ko))];
  const koMissing = [...new Set([...(seed?.koMissing ?? []), ...t.koMissing])].filter((m) => !names.some((n) => n.en === m));
  if (names.length === 0 && koMissing.length === 0) return d;
  const { koMissing: _old, ...rest } = seed ?? { kind: String(d.template ?? ""), data: "" };
  return { ...d, draftSeed: { ...rest, ...(names.length > 0 ? { names } : {}), ...(koMissing.length > 0 ? { koMissing } : {}) } };
}

function mapBlock(b: ArticleBlock, fn: (s: string) => string): ArticleBlock {
  if ("text" in b) return { ...b, text: fn(b.text) };
  if (b.type === "hero") return { ...b, kicker: fn(b.kicker), title: fn(b.title), subtitle: fn(b.subtitle) };
  return b.type === "infographic" ? mapFigureText(b, fn) : b;
}

/** AI 가 쓴 한국어 글의 영어 이름을 확인된 한글 이름으로(제목 · 부제 · 본문 · 그림 글자). 대회 제목 안은 그대로. */
export function koreanNamesIn<T extends { title: string; subhead: string; body: ArticleBlock[] }>(t: T, names: readonly KoPair[], protect: readonly string[] = []): T {
  if (koPairs(names).length === 0) return t;
  const fn = (s: string) => toKoreanNames(s, names, protect);
  return { ...t, title: fn(t.title), subhead: fn(t.subhead), body: t.body.map((b) => mapBlock(b, fn)) };
}

const blockText = (b: ArticleBlock): string[] => {
  if ("text" in b) return [b.text];
  if (b.type === "hero") return [b.kicker, b.title, b.subtitle];
  if (b.type !== "infographic") return [];
  const { prose, labels } = figureTexts(b);
  return [...prose, ...labels];
};

/** 노랑 — 한국어판에 남은 영어 이름 · 한글을 확인하지 못한 이름. 화면 문구는 name 칸으로 그 언어에 맞게 만든다(reason = 한국어). */
export function findKoNameIssues(d: Doc): ProofFinding[] {
  const t = koTableFromDoc(d);
  if (t.names.length === 0 && t.koMissing.length === 0) return [];
  const ko = (v: unknown) => String((v as { ko?: unknown } | undefined)?.ko ?? "");
  const body = (d.body as LocalizedBlocks | undefined)?.ko ?? [];
  const fields: [string, string[]][] = [["title", [ko(d.title)]], ["subhead", [ko(d.subhead)]], ...body.map((b, i): [string, string[]] => [`body.${i}`, blockText(b)])];
  return fields.flatMap(([field, texts]) => {
    // 줄바꿈으로 이어 본다 — 이웃한 글이 한 낱말로 붙지 않는다.
    const text = texts.map((x) => x ?? "").join("\n");
    return [
      ...englishInKo(text, t.names).map((h): ProofFinding => ({
        lang: "ko", field, original: h.original, suggestion: h.suggestion, reason: `한국어판에 영어 이름이 쓰였습니다: ${h.en} → ${h.ko}`, name: { en: h.en, ko: h.ko },
      })),
      ...t.koMissing.filter((n) => nameUsed(text, n)).map((n): ProofFinding => ({
        lang: "ko", field, original: n, suggestion: n, reason: `한글 이름을 확인하지 못했습니다: ${n}`, name: { en: n, ko: "" },
      })),
    ];
  });
}
