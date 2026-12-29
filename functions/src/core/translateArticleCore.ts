/**
 * translateArticleCore — Option A (per-language) translation for a news article,
 * extended from translateTournamentMetaCore to the block body (ND-1 §3 #5, AC 8).
 *
 * ONE Haiku call per target language returns the whole article {title, subhead,
 * body}. A per-language failure — throw, unparseable reply, empty title, or a
 * STRUCTURAL mismatch (block count or type sequence differs from source) — falls
 * that WHOLE language back to the source AND logs. A working language is never
 * lost to a sibling's failure (the prod es-slot regression this pattern guards).
 *
 * Data integrity: even on a valid reply we take only TEXT from the model and keep
 * data fields (stats.n numbers · matchup group/title proper nouns) from the source
 * — the §5.5/OUTPUT_SPEC "수치·고유명사 원문 유지" rule enforced in code, not trust.
 *
 * Block types MUST stay structurally in sync with lib/news/articleDoc.ts (functions
 * cannot import root lib/ — rootDir=src; duplicated by project precedent, like
 * voteErrorCodes / Category / cors).
 *
 * 표시 용어 (2026-08-08 대표 결정 B): the prompt carries TRANSLATION_GLOSSARY. Fixing
 * newsPrompts alone was not enough — the ko source said "팬" and the translator turned
 * it into es "aficionados", because a display term is a per-target decision, not a
 * property of the source text. See core/displayTerms.ts for why the counter-examples
 * in that glossary are load-bearing.
 */

import type { InfographicBlock } from "../_news/infographic";
import type { ArticlePhoto } from "../_news/articleDoc";
import { CHART_RATE_TERMS, TRANSLATION_GLOSSARY } from "./displayTerms";

export type Lang = "ko" | "en" | "es";
const LANGS: Lang[] = ["ko", "en", "es"];

export interface HeroBlock {
  type: "hero";
  kicker: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  embed?: { videoId: string; start?: number; end?: number };
}
export interface LeadBlock {
  type: "lead";
  text: string;
}
export interface ParagraphBlock {
  type: "paragraph";
  text: string;
}
export interface StatsBlock {
  type: "stats";
  items: { n: string; l: string }[];
}
export interface MatchupsBlock {
  type: "matchups";
  pairs: {
    left: { group: string; title: string };
    right: { group: string; title: string };
  }[];
  note: string;
}
export interface CloserBlock {
  type: "closer";
  text: string;
}
/** NEWS-4 PR 4a — 그림 조각(lib/news/infographic.ts 그대로 · NEWS-6 새 모양 포함). 글자만 옮기고 숫자 · 종류 · 강조 · 기준값은 데이터. */
export type { InfographicBlock };
export type ArticleBlock =
  | HeroBlock
  | LeadBlock
  | ParagraphBlock
  | StatsBlock
  | MatchupsBlock
  | CloserBlock
  | InfographicBlock
  | PhotoBlock;
/** NEWS-11 본문 사진 — 데이터 칸(번역하지 않는다 · 원문 그대로). AI 가 만든 글에는 없다(대표가 ＋로 넣는다). */
export interface PhotoBlock {
  type: "photo";
  photo: ArticlePhoto;
}

export interface LocalizedText {
  ko: string;
  en: string;
  es: string;
}
export type LocalizedBlocks = {
  ko: ArticleBlock[];
  en: ArticleBlock[];
  es: ArticleBlock[];
};

export interface TranslateArticleInput {
  title: string;
  subhead: string;
  body: ArticleBlock[];
  sourceLang: Lang;
  /**
   * NAME-I18N-1 (원장 D-61) — 엔트리 이름 표(한글 → 공식 영어). en·es 번역문이 이름을
   * 발음 옮겨 적기 대신 공식 철자로 쓰게 한다. 없거나 비면 프롬프트는 지금과 같다.
   */
  names?: { ko: string; en: string; es?: string }[];
  /**
   * 직전 판(2026-12-19 이름 고침) — 다시 번역할 때 이름 철자를 이 판에 맞춘다. 대상 언어 판이 없으면 영어 판.
   * 글자만 싣는다(사진 · 숫자 칸 없음).
   */
  previous?: Partial<Record<"en" | "es", { title: string; subhead: string; body: ArticleBlock[] }>>;
}

export interface TranslateArticleDeps {
  createMessage: (prompt: string) => Promise<string>;
  logError?: (message: string, err: unknown) => void;
  /** 그 언어 번역이 실패해 원문으로 채웠다는 신호(NEWS-4 PR 4a — [템플릿 다시 적용]은 이때 저장하지 않는다). */
  onFallback?: (lang: Lang) => void;
}

export interface TranslateArticleResult {
  title: LocalizedText;
  subhead: LocalizedText;
  body: LocalizedBlocks;
}

const LANG_NAME: Record<Lang, string> = {
  ko: "Korean(한국어)",
  en: "English",
  es: "Spanish(español)",
};

/** 이름 표 줄 — ko 로 옮길 때는 싣지 않는다(한글이 정본). 끝에 빈 줄 하나. */
function nameGlossaryLines(names: TranslateArticleInput["names"], target: Lang): string[] {
  if (target === "ko" || !names || names.length === 0) return [];
  return [
    "이름 표기(엔트리 · 기사에 나온 이름) — 번역문에서는 오른쪽 공식 철자를 그대로 쓴다:",
    // TIOZ-CHECK-1 — 스페인어 공식 이름이 있으면 스페인어 판은 그것(대회 titleI18n.es) · 없으면 영어 공식 이름.
    ...names.map((n) => `  - ${n.ko} → ${target === "es" && n.es?.trim() ? n.es : n.en}`),
    "",
  ];
}

/**
 * 고유명사 규칙(2026-12-19 실측 — 리센느 → Lisenne · 원이 → Wonyi · 채널 이름을 뜻으로 풀어 "Hola, soy Wonyi").
 * en · es 로 옮길 때 언제나. 끝에 빈 줄 하나.
 */
export const PROPER_NOUN_RULE = "고유명사를 소리 나는 대로 옮기거나 뜻으로 풀지 않는다";
function properNounLines(target: Lang): string[] {
  if (target === "ko") return [];
  return [
    `고유명사(사람 · 그룹 · 채널 · 작품 · 매체 이름) — ${PROPER_NOUN_RULE}.`,
    "  이름 표의 철자 → 직전 판의 철자 → 원문 글자 그대로, 이 차례로 쓴다.",
    "  한글 이름을 들리는 대로 로마자로 적지 않고, 채널 이름 · 작품 제목을 번역하지 않는다.",
    "",
  ];
}

/**
 * TIOZ-CHECK-1(2026-12-22) — 20261221-d80ba3: 차트 발표 14번(7일)이 "14 Consecutive Weeks" · "14 semanas" 로 옮겨졌다.
 * en · es 로 옮길 때 언제나. 끝에 빈 줄 하나.
 */
export const UNIT_RULE = "횟수와 기간의 단위를 바꾸지 않는다(발표 14회는 14주가 아니다)";
function unitLines(target: Lang): string[] {
  // 진짜 AI 측정(2026-12-22 · Haiku 4.5 · ULINE 글 3번씩) — 위 규칙만으로는 제목 "14회 연속"이 영어 2/3 · 스페인어 3/3 "weeks · semanas".
  // 횟수 낱말(times · veces)을 함께 적으면 6/6 지켜졌다.
  return target === "ko" ? [] : [`숫자 — ${UNIT_RULE}. '회 · 번'은 횟수로 옮긴다(times · veces) — 원문에 없는 주 · 달 · 일로 바꾸지 않는다.`, ""];
}

/**
 * NEWS-13(쪽지 D-183) — 요약 카드가 있는 기사만. 카드 숫자(1위 · 11회)를 번역 글이 "first · primero"처럼 낱말로 쓰면 그 언어 판의
 * 그림 숫자 검사가 빨강이다 → 기사 글에서도 숫자 글자로 쓰게 한다.
 */
function summaryDigitLines(body: readonly ArticleBlock[]): string[] {
  if (!body.some((b) => b.type === "infographic" && (b as InfographicBlock).chart === "summary")) return [];
  return ["요약 카드(chart summary)의 숫자는 번역한 제목 · 문단에서도 숫자 글자로 쓴다(1위 → No. 1 · n.º 1 — first · primero 처럼 낱말로 쓰지 않는다)."];
}

/** 직전 판 글자만 — 사진 · 숫자 칸은 빼고 글 조각의 글자. */
function previousTexts(b: ArticleBlock): string[] {
  switch (b.type) {
    case "lead":
    case "paragraph":
    case "closer":
      return [b.text];
    case "hero":
      return [b.kicker, b.title, b.subtitle];
    case "stats":
      return b.items.map((i) => i.l);
    case "matchups":
      return [b.note];
    case "infographic":
      return [b.title, b.desc ?? "", b.note ?? ""];
    default:
      return [];
  }
}

/**
 * TIOZ-CHECK-2(2026-12-22) — 직전 판은 이름 철자만 싣는다. 글 전체를 실었더니 AI 가 한국어가 바뀐 문단에서도 옛 문장을
 * 베꼈다(20261221-d80ba3: "14 Consecutive Weeks" · "For over two weeks" · 'Love Conditions' — 진짜 AI 10번 중 10번).
 *
 * 뽑는 것(로마자 이름이 한국어 원문에 글자 그대로 있으면 도울 것이 없어 뺀다 · 한글 이름은 '그대로 쓰라'는 신호라 남긴다):
 *   ① 한글이 든 따옴표 안 글 — 원문 글자 그대로 쓰는 이름('안녕하세요원이입니다잘부탁드립니다'). 뜻으로 옮긴 따옴표 글
 *      ('Love Conditions' · 'Condiciones del amor')은 이름 철자가 아니라 번역이라 뺀다.
 *   ② 리드 · 문단 · 맺음 문장 속의 이름 낱말 — 대문자가 둘 이상이거나 숫자 · 붙임표가 든 낱말(RESCENE · Won-i) ·
 *      문장 첫머리가 아닌 대문자 낱말(Kim Sun-tae), 이어진 것은 한 이름으로. 제목 · 부제 · 그림 제목은 낱말마다 대문자라 보지 않는다.
 * 빼는 것: 기간 낱말(week · day · month · semana · día · mes)이 든 것 · 차트 낱말 · 공식 이름표 철자 안에 이미 있는 것 ·
 *   공식 이름표 철자와 4글자 넘는 낱말을 함께 쓰면서 그 철자와 다른 것("Bestie Cover Dance" — 공식 이름표가 이긴다).
 */
const TIME_WORD = /\b(weeks?|days?|months?|years?|semanas?|d[ií]as?|mes(es)?|años?)\b/i;
const COMMON = new Set([
  "chart", "charts", "tournament", "tournaments", "contestant", "contestants", "champion", "crown", "score", "crown score", "fan", "fans",
  "pick", "rate", "placement", "match", "matches", "round", "no", "i", "the", "a", "an", "tasa", "puntuación", "ronda",
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december",
  "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]);
const QUOTED = /'([^']{2,60})'|"([^"]{2,60})"|‘([^’]{2,60})’|“([^”]{2,60})”|«([^»]{2,60})»/g;
const HANGUL = /[\u3131-\uD79D]/;
const wordsOf4 = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4);
const strip = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const nameLike = (w: string, first: boolean) =>
  (w.match(/\p{Lu}/gu)?.length ?? 0) >= 2 || (/\p{Lu}/u.test(w) && /[\d-]/.test(w)) || (!first && /^\p{Lu}/u.test(w));

export function previousNameSpellings(
  p: { title: string; subhead: string; body: ArticleBlock[] },
  official: readonly string[],
  source = "",
): string[] {
  // 소유격 's 는 따옴표가 아니다(BESTIE's 'Love Conditions').
  const unS = (t: unknown) => String(t ?? "").replace(/(\p{L}|\p{N})['’]s\b/gu, "$1");
  const sentences = (p.body ?? []).filter((b) => b.type === "lead" || b.type === "paragraph" || b.type === "closer").flatMap(previousTexts).map(unS);
  const quotedFrom = [unS(p.title), unS(p.subhead), ...(p.body ?? []).flatMap(previousTexts).map(unS)];
  const src = source.toLowerCase();
  const off = official.map((o) => o.toLowerCase());
  const out: string[] = [];
  const add = (c: string, shown = c) => {
    const v = c.trim();
    const lv = v.toLowerCase();
    if (!v || TIME_WORD.test(v) || COMMON.has(lv) || out.includes(shown) || (!HANGUL.test(v) && src.includes(lv))) return;
    if (off.some((o) => o.includes(lv) || (wordsOf4(v).some((w) => wordsOf4(o).includes(w)) && !o.includes(lv)))) return;
    out.push(shown);
  };
  for (const t of quotedFrom) {
    for (const m of t.matchAll(QUOTED)) {
      const q = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5] ?? "").trim();
      if (HANGUL.test(q)) add(q, `'${q}'`);
    }
  }
  for (const t of sentences) {
    for (const sentence of t.replace(QUOTED, " ").split(/(?<=[.!?¡¿])\s+|[·,;:()]/)) {
      let run: string[] = [];
      const flush = () => {
        if (run.length) add(run.join(" "));
        run = [];
      };
      // 문장 첫 낱말은 대문자여도 이름인지 모른다 — 바로 뒤 낱말이 이름이면 함께 한 이름으로(Kim Sun-tae).
      let opener = "";
      sentence
        .split(/\s+/)
        .filter(Boolean)
        .forEach((raw, i) => {
          const w = strip(raw);
          const ok = !!w && !HANGUL.test(w) && !COMMON.has(w.toLowerCase());
          if (ok && nameLike(w, i === 0)) {
            if (i === 1 && opener) run.push(opener);
            run.push(w);
            if (/[^\p{L}\p{N}]$/u.test(raw)) flush();
          } else {
            if (i === 0 && ok && /^\p{Lu}/u.test(w) && !/[^\p{L}\p{N}]$/u.test(raw)) opener = w;
            flush();
          }
        });
      flush();
    }
  }
  return out.slice(0, 40);
}

const sourceText = (input: TranslateArticleInput) =>
  [input.title, input.subhead, ...(input.body ?? []).flatMap(previousTexts)].map((t) => String(t ?? "")).join("\n");

function previousLines(input: TranslateArticleInput, target: Lang): string[] {
  const previous = input.previous;
  if (target === "ko" || !previous) return [];
  const p = (target === "es" ? previous.es : undefined) ?? previous.en;
  if (!p || !String(p.title ?? "").trim()) return [];
  const official = (input.names ?? []).map((n) => (target === "es" && n.es?.trim() ? n.es : n.en));
  const spellings = previousNameSpellings(p, official, sourceText(input));
  if (spellings.length === 0) return [];
  const hangul = spellings.some((n) => HANGUL.test(n));
  return [
    "직전 판에 쓰인 이름 철자(문장은 싣지 않는다 — 글은 새 원문대로 옮긴다 · 원문에 그 이름이 있을 때만 이 철자를 쓴다 · 이름 표와 다르면 이름 표):",
    `  ${spellings.join(" · ")}`,
    // 2026-12-22 실측(20261210-d138a6) — 한국어 제목에 채널 이름이 따옴표 없이 앞부분만 나오자 인사말로 읽고 뜻으로 옮겼다(영어 제목 5번 중 4~5번).
    ...(hangul ? ["  한글로 적힌 이름은 번역문에서도 한글 그대로 쓴다 — 원문에 따옴표 없이 나오거나 · 띄어 쓰거나 · 앞부분만 나와도 같은 이름이니 뜻으로 옮기지 않는다."] : []),
    "",
  ];
}

/**
 * 차트 낱말 목록 — en·es 로 옮길 때만(기사 숫자 허용 목록 · 2026-11-25). 낱말은 차트
 * 설명창(chart.score.help)과 같다. 다른 두 언어의 낱말 → 대상 언어 낱말. 끝에 빈 줄 하나.
 */
function chartTermLines(target: Lang): string[] {
  if (target === "ko") return [];
  const row = (t: { ko: string; en: string; es: string }) =>
    target === "en" ? `  - ${t.ko} · ${t.es} → ${t.en}` : `  - ${t.ko} · ${t.en} → ${t.es}`;
  return [
    "차트 낱말 — 번역문에서는 오른쪽 낱말을 그대로 쓴다:",
    row(CHART_RATE_TERMS.place),
    row(CHART_RATE_TERMS.win),
    row(CHART_RATE_TERMS.pick),
    "  - Crown Score → Crown Score",
    "",
  ];
}

export function buildArticleTranslatePrompt(
  input: TranslateArticleInput,
  target: Lang,
): string {
  return [
    `다음 뉴스 기사를 ${LANG_NAME[target]}(${target})로 자연스럽게 번역해줘.`,
    "블록 구조(type·순서·개수)를 그대로 유지하고, 텍스트 필드만 번역한다.",
    "수치(stats.n)와 고유명사(matchups group/title)는 원문 데이터 그대로 둔다.",
    // NEWS-12(원장 D-172) — 꺾은선 가로 칸(points) · 선 이름(series[].label) · 번호 목록 덧붙이는 글(items[].text)도 옮긴다.
    // NEWS-13(쪽지 D-183) — 요약 카드 단위 · 덧붙이는 글(items[].unit · items[].note) · 타임라인 사건 제목 · 덧붙이는 글(events[].title · events[].note).
    "그림 조각(infographic)은 title · desc · note · items[].label · items[].text · items[].unit · items[].note · events[].title · events[].note · points · series[].label 글자만 번역하고, chart · items[].value · events[].date · series[].values · highlight · max 는 원문 그대로 둔다.",
    ...summaryDigitLines(input.body),
    "",
    // 표시 용어는 소스 언어에서만 정해지지 않는다 — 번역문에서도 고정해야 한다.
    // 이 블록이 없으면 ko "팬"이 es 에서 "aficionados"로 흐른다 (2026-08-08 실측).
    TRANSLATION_GLOSSARY,
    "",
    ...properNounLines(target),
    ...unitLines(target),
    ...nameGlossaryLines(input.names, target),
    ...previousLines(input, target),
    ...chartTermLines(target),
    `제목: ${JSON.stringify(input.title)}`,
    `부제: ${JSON.stringify(input.subhead)}`,
    `본문 블록: ${JSON.stringify(input.body)}`,
    "",
    'JSON 객체 하나로만 반환: { "title": string, "subhead": string, "body": Block[] }',
    "JSON 외 텍스트 금지.",
  ].join("\n");
}

function toStr(v: unknown): string {
  return typeof v === "string" ? v : "";
}

interface Parsed {
  title: string;
  subhead: string;
  body: unknown[];
}

/**
 * Merge a reply block onto its source block: keep the source's structure + data
 * fields, take only translated TEXT. Returns null if the reply block's type does
 * not match the source (structural mismatch → caller falls the whole lang back).
 */
function mergeBlock(src: ArticleBlock, reply: unknown): ArticleBlock | null {
  const r = (reply ?? {}) as Record<string, unknown>;
  if (r.type !== src.type) return null;
  switch (src.type) {
    case "lead":
    case "paragraph":
    case "closer":
      return { type: src.type, text: toStr(r.text).trim() || src.text };
    case "photo":
      return src; // data — kept verbatim
    case "hero":
      return {
        type: "hero",
        kicker: toStr(r.kicker).trim() || src.kicker,
        title: toStr(r.title).trim() || src.title,
        subtitle: toStr(r.subtitle).trim() || src.subtitle,
        ...(src.imageUrl ? { imageUrl: src.imageUrl } : {}),
        ...(src.embed ? { embed: src.embed } : {}), // data — kept verbatim
      };
    case "stats": {
      const rItems = Array.isArray(r.items) ? (r.items as Record<string, unknown>[]) : [];
      return {
        type: "stats",
        items: src.items.map((it, i) => ({
          n: it.n, // data — kept verbatim
          l: toStr(rItems[i]?.l).trim() || it.l,
        })),
      };
    }
    case "matchups": {
      return {
        type: "matchups",
        pairs: src.pairs, // proper nouns — kept verbatim
        note: toStr(r.note).trim() || src.note,
      };
    }
    case "infographic": {
      const rItems = Array.isArray(r.items) ? (r.items as Record<string, unknown>[]) : [];
      const head = {
        title: toStr(r.title).trim() || src.title,
        ...(src.desc !== undefined ? { desc: toStr(r.desc).trim() || src.desc } : {}),
        ...(src.note !== undefined ? { note: toStr(r.note).trim() || src.note } : {}),
      };
      // chart · max · 숫자 · 강조 — data, kept verbatim. 글자만 답에서(비면 원문).
      if (src.chart === "line") {
        const rPoints = Array.isArray(r.points) ? (r.points as unknown[]) : [];
        const rSeries = Array.isArray(r.series) ? (r.series as Record<string, unknown>[]) : [];
        return {
          ...src,
          ...head,
          points: src.points.map((p, i) => toStr(rPoints[i]).trim() || p),
          series: src.series.map((ser, i) => ({ ...ser, label: toStr(rSeries[i]?.label).trim() || ser.label })),
        };
      }
      if (src.chart === "summary") {
        return {
          ...src,
          ...head,
          items: src.items.map((it, i) => ({
            ...it,
            label: toStr(rItems[i]?.label).trim() || it.label,
            unit: toStr(rItems[i]?.unit).trim() || it.unit,
            ...(it.note !== undefined ? { note: toStr(rItems[i]?.note).trim() || it.note } : {}),
          })),
        };
      }
      if (src.chart === "timeline") {
        const rEvents = Array.isArray(r.events) ? (r.events as Record<string, unknown>[]) : [];
        return {
          ...src,
          ...head,
          events: src.events.map((e, i) => ({
            date: { ...e.date },
            title: toStr(rEvents[i]?.title).trim() || e.title,
            ...(e.note !== undefined ? { note: toStr(rEvents[i]?.note).trim() || e.note } : {}),
          })),
        };
      }
      if (src.chart === "list") {
        return {
          ...src,
          ...head,
          items: src.items.map((it, i) => ({
            ...it,
            label: toStr(rItems[i]?.label).trim() || it.label,
            ...(it.text !== undefined ? { text: toStr(rItems[i]?.text).trim() || it.text } : {}),
          })),
        };
      }
      return { ...src, ...head, items: src.items.map((it, i) => ({ ...it, label: toStr(rItems[i]?.label).trim() || it.label })) };
    }
    default:
      return null;
  }
}

/** Translate the whole article into ONE target language. Resilient (see header). */
async function translateOneLang(
  input: TranslateArticleInput,
  target: Lang,
  deps: TranslateArticleDeps,
): Promise<{ title: string; subhead: string; body: ArticleBlock[] } | null> {
  let text: string;
  try {
    text = await deps.createMessage(buildArticleTranslatePrompt(input, target));
  } catch (e) {
    deps.logError?.(`translateArticle: ${target} model call failed`, e);
    return null;
  }
  const match = text.match(/\{[\s\S]*\}/);
  let parsed: Parsed;
  try {
    const obj = JSON.parse(match ? match[0] : text) as Record<string, unknown>;
    parsed = {
      title: toStr(obj.title).trim(),
      subhead: toStr(obj.subhead).trim(),
      body: Array.isArray(obj.body) ? obj.body : [],
    };
  } catch {
    deps.logError?.(`translateArticle: ${target} reply unparseable`, text.slice(0, 200));
    return null;
  }
  if (!parsed.title) {
    deps.logError?.(`translateArticle: ${target} empty title — source fallback`, {
      title: input.title,
    });
    return null;
  }
  if (parsed.body.length !== input.body.length) {
    deps.logError?.(
      `translateArticle: ${target} block count mismatch — source fallback`,
      { got: parsed.body.length, want: input.body.length },
    );
    return null;
  }
  const merged: ArticleBlock[] = [];
  for (let i = 0; i < input.body.length; i++) {
    const m = mergeBlock(input.body[i], parsed.body[i]);
    if (!m) {
      deps.logError?.(
        `translateArticle: ${target} block[${i}] type mismatch — source fallback`,
        { want: input.body[i].type },
      );
      return null;
    }
    merged.push(m);
  }
  return { title: parsed.title, subhead: parsed.subhead || input.subhead, body: merged };
}

export async function translateArticleCore(
  input: TranslateArticleInput,
  deps: TranslateArticleDeps,
): Promise<TranslateArticleResult> {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) throw new Error("source title is required");
  if (!LANGS.includes(input.sourceLang)) {
    throw new Error(`invalid sourceLang: ${input.sourceLang}`);
  }
  const subhead = typeof input.subhead === "string" ? input.subhead.trim() : "";
  const source = { ...input, title, subhead };

  const titleI18n: LocalizedText = { ko: "", en: "", es: "" };
  const subheadI18n: LocalizedText = { ko: "", en: "", es: "" };
  const bodyI18n: LocalizedBlocks = { ko: [], en: [], es: [] };
  titleI18n[input.sourceLang] = title;
  subheadI18n[input.sourceLang] = subhead;
  bodyI18n[input.sourceLang] = input.body;

  const targets = LANGS.filter((l) => l !== input.sourceLang);
  const results = await Promise.all(
    targets.map((l) => translateOneLang(source, l, deps)),
  );
  targets.forEach((l, i) => {
    const got = results[i];
    // Whole-language fallback to source on any failure — never a partial slot.
    if (!got) deps.onFallback?.(l);
    titleI18n[l] = got ? got.title : title;
    subheadI18n[l] = got ? got.subhead : subhead;
    bodyI18n[l] = got ? got.body : input.body;
  });

  return { title: titleI18n, subhead: subheadI18n, body: bodyI18n };
}
