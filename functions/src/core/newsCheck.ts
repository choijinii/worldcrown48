/**
 * newsCheck — 5층 생성 뒤 검사 (NEWS-1 · 결정 G · 대표 승인 목록 2026-11-27). 순수 모듈.
 *
 * 초안이 저장되기 직전에 ko · en · es 의 제목 · 부제 · 본문을 본다. 걸린 것은 초안 문서의 checkWarnings[] 에
 * 적는다 — **발행을 막지 않는다, 경고만.** 경고 표시(카드 위 글자)는 A줄 newsdesk 탭이 만든다.
 *
 *   검사 1 forbidden_word — 사실표 30 · 31번 낱말과 그 영어 · 스페인어 낱말
 *   검사 2 wrong_number   — 라운드와 Match 수가 맞지 않는 짝("48개 팀이 16경기") · 16강 · ROUND OF 16 · 48명(엔트리가 사람인 대회의 기사는 빼고 — NEWS-16)
 *   검사 3 rate_name      — 순위를 정하는 세 비율을 정본이 아닌 이름(선택 비율 · 점유율 · 승률 · 득표율 · 1등 비율 등)으로 쓴 것
 *   검사 4 win_loss       — 승패 낱말(결정 N · 대표 2026-11-29) — winLossWords.ts 목록
 *          rate_claim     — 세 비율이 아닌 비율을 순위나 Crown Score를 정하거나 영향을 주는 것처럼 쓴 것("순위를 결정한 화제율")
 *   검사 6 other_tournament(원장 D-178) — 주간 차트 초안에 다른 진행 중 대회의 제목 · 1위 이름(WEEKLY-1 · 목록은 draftSeed.foreign)
 *   검사 7 crown_card(NEWS-15 · 대표 2027-01-01) — 잠긴 동안 크라운 카드 언급(newsCrownLock.ts · 풀리면 보지 않는다)
 *   (대표 2026-11-28 · D-108: 옛 "허용 목록 밖 퍼센트는 모두 경고"는 잘못 만든 규칙이라 없앴다 — 외신 인용 "수익 25%" 같은
 *    순위와 관계없는 퍼센트는 경고하지 않는다. 모든 기사(외신 포함)에 같은 검사.)
 *
 * 잘못 걸리지 않게: 한국어 "표"는 낱말로 따로 쓰였을 때만("대표 · 발표 · 표시" ×) · "Official / Oficial" 은
 * 대문자로 시작할 때만 · "이상형 월드컵" 은 통과 · "경기도" 는 통과.
 */
import type { ArticleBlock, ArticlePhoto, ForeignNames, Lang, LocalizedBlocks, LocalizedText } from "../_news/articleDoc";
import { photoCredited } from "../_news/articlePhoto";
import {
  CHART_RATE_TERMS,
  NON_CANONICAL_RATE_NAMES_EN,
  NON_CANONICAL_RATE_NAMES_ES,
  NON_CANONICAL_RATE_NAMES_KO,
  sameRateSpelling,
} from "./displayTerms";
import { EXTRA_WAR_WORDS, FORBIDDEN_WAR_WORDS } from "./tioKnowledge";
import { findForeignNames } from "./newsForeignNames";
import { findCrownCard } from "./newsCrownLock";
import { PERSON_COUNT } from "./newsPersonEntries";
import { figureDataNumbers, figureDateNumbers, figureShownNumbers, figureTexts, type FigureTextNumbers } from "../_news/infographic";

export type CheckRule = "forbidden_word" | "wrong_number" | "rate_name" | "rate_claim" | "win_loss" | "lang_mismatch" | "photo" | "other_tournament" | "crown_card";

/** 초안 문서 checkWarnings[] 한 칸 — A줄 newsdesk 탭이 이 모양을 읽는다. */
export interface CheckWarning {
  rule: CheckRule;
  lang: Lang;
  /** "title" · "subhead" · "body.N"(N = 본문 블록 순서, 0부터) */
  field: string;
  /** 걸린 말 그대로 */
  match: string;
}

const L = "\\p{L}";
/** 글자(낱말 속)가 아닌 곳에서만 — \b 는 ó · ñ · 한글을 모른다. */
const word = (src: string, flags = "iu") => new RegExp(`(?<![${L}])(?:${src})(?![${L}])`, flags);

const KO: RegExp[] = [
  // "표" — 앞이 한글이 아니고, 뒤가 조사 · 한글 아님일 때만(1표 · 표를 · 표가 ○ / 대표 · 발표 · 표시 ×)
  /(?<![가-힣])표(?=[를가는의로와도]|[^가-힣]|$)/u,
  /투표/u,
  /득표율|득표/u,
  /참가자/u,
  /후보자/u,
  /48명/u,
  /경기(?!도)/u,
  /배틀/u,
  /FIFA/u,
  /(?<![A-Za-z])Official(?![A-Za-z])/u,
  /(?<!이상형\s?)월드컵/u,
  /예측/u,
  /배당/u,
  ...[...FORBIDDEN_WAR_WORDS, ...EXTRA_WAR_WORDS].map((w) => new RegExp(w, "u")),
];

const EN: RegExp[] = [
  word("vot(?:e|es|ed|ing|er|ers)"),
  word("candidates?"),
  word("participants?"),
  word("battles?"),
  word("wars?"),
  word("clash(?:es)?"),
  word("thrones?"),
  word("survival"),
  word("FIFA"),
  word("Official", "u"),
  word("World Cup"),
  word("predictions?"),
  word("betting|bets?"),
  word("odds"),
];

const ES: RegExp[] = [
  word("votos?|votar|votación|votaciones|votantes?"),
  word("candidat[oa]s?"),
  word("participantes?"),
  word("batallas?"),
  word("guerras?"),
  word("tronos?"),
  word("supervivencia"),
  word("FIFA"),
  word("Oficial", "u"),
  word("Mundial", "u"),
  word("predicci(?:ón|ones)|pronósticos?"),
  word("apuestas?"),
];

const BY_LANG: Record<Lang, RegExp[]> = { ko: KO, en: EN, es: ES };

/** 여러 규칙이 같은 자리를 잡으면(득표율 ⊃ 득표) 가장 긴 것만. */
function collect(text: string, patterns: RegExp[]): string[] {
  const hits: { at: number; end: number; s: string }[] = [];
  for (const p of patterns) {
    const g = new RegExp(p.source, p.flags.includes("g") ? p.flags : p.flags + "g");
    for (const m of text.matchAll(g)) {
      const at = m.index ?? 0;
      hits.push({ at, end: at + m[0].length, s: m[0] });
    }
  }
  const kept = hits.filter((h) => !hits.some((o) => o !== h && o.at <= h.at && o.end >= h.end && o.end - o.at > h.end - h.at));
  return [...new Set(kept.sort((a, b) => a.at - b.at).map((h) => h.s))];
}

/** NEWS-16(쪽지 D-191) — 엔트리가 사람인 대회의 기사에서는 "48명"을 잡지 않는다(금지 낱말 · 틀린 숫자 모두). */
const exceptPersonCount = (hits: string[], personEntries: boolean) => (personEntries ? hits.filter((h) => h !== PERSON_COUNT) : hits);

/** 검사 1 — 그 언어의 금지 낱말. */
export function findForbidden(lang: Lang, text: string, personEntries = false): string[] {
  return exceptPersonCount(collect(text, BY_LANG[lang]), personEntries);
}

const WRONG_ROUND_NAMES = [
  /(?<!\d)(?:16|8|4)강/u,
  word("ROUND OF 16"),
  word("QUARTER-?FINALS?"),
  word("SEMI-?FINAL(?:S|ES)?"),
  word("cuartos de final|octavos de final"),
  /48명/u,
];

/** 라운드 엔트리 수 → 그 라운드의 Match 수(사실표 9번). */
const MATCHES_OF: Record<string, number> = { "48": 24, "24": 12, "12": 6, "6": 3 };
const PAIR =
  /(?<!\d)(48|24|12|6)(?!\d)[^.!?。\n]{0,25}?(?:Match(?:es)?\s*(\d+)|(\d+)\s*(?:개의?\s*)?(?:Match(?:es)?|경기|matches|partidos|duelos))/giu;

/** 검사 2 — 사실과 다른 숫자 · 라운드 이름. */
export function findWrongNumbers(text: string, personEntries = false): string[] {
  const out = exceptPersonCount(collect(text, WRONG_ROUND_NAMES), personEntries);
  for (const m of text.matchAll(PAIR)) {
    const r = m[1];
    const n = Number(m[2] ?? m[3]);
    if (n !== MATCHES_OF[r]) out.push(m[0]);
  }
  return out;
}

/** 퍼센트 숫자(31.0% · 64,2 % · 40 %). */
const PCT = "\\d+(?:[.,]\\d+)?\\s?%";
/**
 * 영어 · 스페인어 비정본 이름(결정 L)이 **비율 자리**에 있을 때 — 퍼센트 바로 앞(12자 안) 또는 바로 뒤(6자 안).
 * 첫 글자가 대문자일 때만(보통 낱말 "fans' picks" · "las elecciones de los fans" · "a 25% share of revenue" 는 통과).
 */
const atRate = (names: readonly string[]): RegExp[] => {
  const alt = names.flatMap((n) => [n, n.toUpperCase()]).join("|");
  const name = `(?<![${L}])(?:${alt})(?![${L}])`;
  return [
    new RegExp(`${name}(?=[^.!?\\n]{0,12}?${PCT})`, "u"),
    new RegExp(`(?<=${PCT}[^.!?\\n\\d]{0,6})${name}`, "u"),
  ];
};

/** 검사 3(가) — 세 비율을 정본이 아닌 이름으로. */
const RATE_NAMES: Record<Lang, RegExp[]> = {
  ko: [
    // "선택률 · 우승률 · 순위점수률"은 정본과 같은 이름이다(쪽지 D-192) — "우승률" 안의 "승률"은 잡지 않는다.
    ...NON_CANONICAL_RATE_NAMES_KO.map((w) => new RegExp(w.replace(" ", "\\s?").replace(/율$/, "[율률]").replace(/^승률$/, "(?<!우)승률"), "u")),
  ],
  // 결정 L — "Win rate"는 승 · 패 개념이라 정본 아님(Champion rate).
  en: [word("vot(?:e|ing) rates?|win rates?|share rates?"), ...atRate(NON_CANONICAL_RATE_NAMES_EN)],
  es: [word("(?:tasa|porcentaje|índice) de votos?|tasas? de victorias?"), ...atRate(NON_CANONICAL_RATE_NAMES_ES)],
};

export function findRateNames(lang: Lang, text: string): string[] {
  return collect(text, RATE_NAMES[lang]);
}

/** 숫자 칸 라벨(stats.l)이 비정본 이름 그 자체 — 라벨은 늘 비율 자리라 퍼센트 없이도 잡는다. */
const LABEL_NAMES: Record<Lang, Set<string>> = {
  ko: new Set<string>(),
  en: new Set(NON_CANONICAL_RATE_NAMES_EN.map((n) => n.toLowerCase())),
  es: new Set(NON_CANONICAL_RATE_NAMES_ES.map((n) => n.toLowerCase())),
};
function findRateNameLabel(lang: Lang, label: string): string[] {
  const t = label.trim();
  return LABEL_NAMES[lang].has(t.toLowerCase()) ? [t] : [];
}

/** 순위 · Crown Score 를 정하거나 움직였다는 말(한 문장 안). */
const RANK_CAUSE: Record<Lang, RegExp> = {
  ko: /(순위|Crown Score|1위|차트)[^.!?。\n]{0,24}(결정|좌우|정하|정했|정한|영향|끌어올|이끌|이끈|가르|갈랐|만들|만든)|(결정|좌우|정하|정한|영향|끌어올|이끈|가른|만든)[^.!?。\n]{0,24}(순위|Crown Score|1위)/u,
  en: /\b(rank|ranking|rankings|Crown Score|No\. ?1|chart)\b[^.!?\n]{0,40}\b(determin|decid|driv|shap|boost|push|lift|set)\w*|\b(determin|decid|driv|shap|boost|push|lift|set)\w*\b[^.!?\n]{0,40}\b(rank|ranking|rankings|Crown Score|No\. ?1|chart)\b/iu,
  es: /(clasificación|ranking|Crown Score|n\.º ?1|puesto)[^.!?\n]{0,40}(determin|decid|impuls|defin)\w*|(determin|decid|impuls|defin)\w*[^.!?\n]{0,40}(clasificación|ranking|Crown Score|n\.º ?1|puesto)/iu,
};
/** 비율 낱말(이름이 붙은 비율). */
const RATE_TOKEN: Record<Lang, RegExp> = {
  ko: /[가-힣]{1,6}(?:율|률|\s?비율)/gu,
  en: /\b[A-Za-z-]+ (?:rate|ratio)s?\b/giu,
  es: /\b(?:tasa|índice|porcentaje) de [a-záéíóúñ]+/giu,
};
const CANONICAL_PHRASES = Object.values(CHART_RATE_TERMS)
  .flatMap((t) => [t.en, t.es])
  .map((p) => new RegExp(p.replace(/ /g, "\\s+"), "giu"));
const CANONICAL = new Set(Object.values(CHART_RATE_TERMS).flatMap((t) => [t.ko, t.en.toLowerCase(), t.es.toLowerCase()]));

/** 검사 3(나) — 세 비율이 아닌 비율을 순위 · Crown Score 를 정하는 것처럼 쓴 것. */
export function findRateClaims(lang: Lang, text: string): string[] {
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?。])\s+/u)) {
    if (!RANK_CAUSE[lang].test(sentence)) continue;
    // 여러 낱말 정본 이름(Placement score rate · Tasa de puntuación por posición)은 먼저 지운다 — 낱말 하나만 보는
    // RATE_TOKEN 이 "score rate" · "tasa de puntuación" 을 정본 아닌 비율로 잘못 읽지 않게.
    const rest = CANONICAL_PHRASES.reduce((acc, re) => acc.replace(re, " "), sentence);
    for (const m of rest.matchAll(RATE_TOKEN[lang])) {
      const tok = m[0];
      if (CANONICAL.has(sameRateSpelling(tok)) || CANONICAL.has(tok.toLowerCase())) continue;
      if (findRateNames(lang, tok).length > 0) continue; // 비정본 이름은 (가) rate_name 이 잡는다 — 두 번 적지 않는다
      out.push(tok);
    }
  }
  return [...new Set(out)];
}

/**
 * 검사 4 win_loss(결정 N · 빨강) — 승패 낱말. 잘못 걸리지 않게: "졌다"는 낱말로 따로 쓰였을 때만
 * ("높아졌다 · 만들어졌다 · 가졌다" ×) · 영어 "beat"는 뒤에 이긴 상대(대문자로 시작하는 이름)가 올 때만("a catchy beat" ×).
 */
const WIN_LOSS: Record<Lang, RegExp[]> = {
  ko: [/이겼다/u, /(?<![가-힣])졌다/u, /꺾었다/u, /패배/u, /패했다/u, /탈락/u, /고배/u, /완패/u, /압승/u, /굴욕/u],
  en: [/\bbeat(?=\s+(?:out\s+)?(?:the\s+)?[A-Z0-9])/u, word("defeated"), word("lost to"), word("eliminated"), word("knocked out")],
  es: [word("venció"), word("derrotó"), word("perdió ante"), word("eliminad[oa]s?")],
};

export function findWinLoss(lang: Lang, text: string): string[] {
  return collect(text, WIN_LOSS[lang]).map((m) => (lang === "es" && /^eliminad/i.test(m) ? "eliminado" : m));
}

/**
 * 검사 5 lang_mismatch(결정 Q · 빨강 · NEWS-3 PR 3b) — 세 언어 판을 코드가 맞대 본다.
 *   숫자: 한국어 판에 있는 수가 영어 · 스페인어 판에도 있어야 한다(천 단위 · 소수점 표기 차이는 같은 수로 본다).
 *   이름: 한국어 판에 영문 그대로 쓴 이름(엔트리 · 대회 · 고유명사)이 다른 판에도 있어야 한다.
 * 한국어로만 쓴 이름(방탄소년단 등)의 영어 대응은 여기서 보지 않는다 — 노랑(AI 번역 감사)이 본다.
 */
function normNum(s: string): string {
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return s.replace(/[.,]/g, "");
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? String(n) : s;
}
/**
 * 꼭 같아야 하는 수만 — 소수(64.2) · 퍼센트(62%) · 세 자리 이상(812 · 1,204). 한국어 수 단위(만 · 억 · 천 · 조)가 붙은 수
 * ("41만 장" ↔ "410,000") · 두 자리 이하 순위 · 횟수("1위" ↔ "leads")는 언어마다 다르게 쓰여 여기서 맞대지 않는다(노랑이 뜻을 본다).
 */
function numbersOf(text: string, onlyExact: boolean): Map<string, string> {
  const out = new Map<string, string>();
  // 수 바로 뒤의 쉼표 · 마침표는 문장 부호다("2, 2027, at" · "No. 178.") — 그 뒤에 숫자가 더 이어질 때만 한 수로 묶는다.
  for (const m of text.matchAll(/\d+(?:[.,]\d+)*(?![.,]?\d)(\s?[%만억천조])?/gu)) {
    const raw = m[0].replace(/\s?[%만억천조]$/u, "");
    const unit = (m[1] ?? "").trim();
    if (onlyExact) {
      if (/[만억천조]/u.test(unit)) continue;
      const exact = unit === "%" || /[.,]\d+$/.test(raw) && !/^\d{1,3}([.,]\d{3})+$/.test(raw) || raw.replace(/[.,]/g, "").length >= 3;
      if (!exact) continue;
    }
    out.set(normNum(raw), raw);
  }
  return out;
}
/** 낱말 끝의 따옴표 · 하이픈 · & 는 이름이 아니라 문장 부호다('coming soon' → soon · 'RUN IT'은 → IT) — 떼고 맞댄다. */
function latinNamesOf(text: string): string[] {
  const names = [...text.matchAll(/(?<![A-Za-z])[A-Za-z][A-Za-z0-9'&-]+/gu)].map((m) => m[0].replace(/['&-]+$/u, ""));
  return [...new Set(names.filter((n) => n.length >= 2))];
}
function allText(d: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }, lang: Lang): string {
  const parts = [d.title?.[lang] ?? "", d.subhead?.[lang] ?? ""];
  for (const b of d.body?.[lang] ?? []) {
    const { prose, labels } = blockTexts(b);
    parts.push(...prose, ...labels);
    if (b.type === "stats") parts.push(...b.items.map((i) => i.n));
    // NEWS-6 — 그림 자료 숫자도 세 언어가 같아야 한다(꺾은선은 모든 점).
    if (b.type === "infographic") parts.push(figureDataNumbers(b).map(String).join(" "));
  }
  return parts.join("\n");
}

export function findLangMismatch(d: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }): CheckWarning[] {
  const ko = allText(d, "ko");
  const koNums = numbersOf(ko, true);
  const koNames = latinNamesOf(ko);
  const out: CheckWarning[] = [];
  for (const lang of ["en", "es"] as const) {
    const t = allText(d, lang);
    if (!t.trim()) continue;
    const nums = numbersOf(t, false);
    for (const [n, raw] of koNums) if (!nums.has(n)) out.push({ rule: "lang_mismatch", lang, field: "article", match: raw });
    const lower = t.toLowerCase();
    for (const name of koNames) if (!lower.includes(name.toLowerCase())) out.push({ rule: "lang_mismatch", lang, field: "article", match: name });
  }
  return out;
}

/** 블록에서 읽을 글(고유명사 칸 matchups group · title 과 숫자 칸 stats.n 은 데이터라 빼고, 퍼센트는 문장만). */
function blockTexts(b: ArticleBlock): { prose: string[]; labels: string[] } {
  switch (b.type) {
    case "hero":
      return { prose: [b.kicker, b.title, b.subtitle], labels: [] };
    case "lead":
    case "paragraph":
    case "closer":
      return { prose: [b.text], labels: [] };
    case "stats":
      return { prose: [], labels: b.items.map((i) => i.l) };
    case "matchups":
      return { prose: [b.note], labels: [] };
    case "infographic":
      // 그림 조각의 글자(제목 · 설명 · 아래 설명 · 항목 이름 · NEWS-6 가로 칸 · 선 이름 · 번호 목록 글은 문장).
      // 자료 숫자는 데이터 — findFigureNumbers · findLangMismatch 가 따로 본다.
      return figureTexts(b);
    default:
      return { prose: [], labels: [] };
  }
}

const LANGS: Lang[] = ["ko", "en", "es"];

/**
 * NEWS-4 PR 4a(원장 D-137) — 그림 숫자 = 글 숫자. 그림 조각의 숫자가 그 언어 기사 글(제목 · 부제 · 그림이 아닌 조각)에
 * 없으면 틀린 숫자(wrong_number)로 적는다. field = 그 그림 조각 자리(body.N) · match = 그 숫자.
 * "1,204" 와 1204 · "31.0%" 와 31 은 같은 수로 본다(normNum).
 */
/**
 * 그림 숫자를 맞댈 근거 글 — 제목 · 부제 · 그림이 아닌 조각(번호 목록 그림은 지면에 보이는 글이라 근거 글로 센다).
 * NEWS-13 — 거름(newsDraftAssembly netAiFigures)도 이 범위 · 이 맞대기를 그대로 쓴다(거름을 지난 그림은 빨강이 나지 않게).
 *   number = 그림에 보이는 숫자(normNum 으로 같은 수) · date = 타임라인 연 · 월 · 일(글의 숫자 덩어리 — "2026년 12월 3일" · "12.3").
 */
export function figureTextNumbers(title: string, subhead: string, blocks: readonly ArticleBlock[]): FigureTextNumbers {
  const parts = [title, subhead];
  for (const b of blocks) {
    // 숫자 그림은 근거 글이 아니다 · 번호 목록(NEWS-6)은 지면에 보이는 글이라 근거 글로 센다.
    if (!b || (b.type === "infographic" && b.chart !== "list")) continue;
    const { prose, labels } = blockTexts(b);
    parts.push(...prose.map((x) => x ?? ""), ...labels.map((x) => x ?? ""));
    if (b.type === "stats") parts.push(...b.items.map((i) => i.n));
  }
  const text = parts.join("\n");
  const inText = numbersOf(text, false);
  const ints = new Set([...text.matchAll(/\d+/g)].map((m) => Number(m[0])));
  return { number: (n) => inText.has(normNum(String(n))), date: (n) => ints.has(n) };
}

export function findFigureNumbers(d: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }, lang: Lang): CheckWarning[] {
  const blocks = d.body?.[lang] ?? [];
  if (!blocks.some((b) => b.type === "infographic")) return [];
  const has = figureTextNumbers(d.title?.[lang] ?? "", d.subhead?.[lang] ?? "", blocks);
  const out: CheckWarning[] = [];
  blocks.forEach((b, i) => {
    if (b.type !== "infographic") return;
    // 그림에 글자로 보이는 숫자만(꺾은선 = 선 끝 마지막 값 · 번호 목록 = 없음 — NEWS-6 §5).
    for (const v of figureShownNumbers(b)) {
      const shown = String(v);
      if (!has.number(v)) out.push({ rule: "wrong_number", lang, field: `body.${i}`, match: shown });
    }
    // NEWS-13(쪽지 D-183) — 타임라인 날짜는 한국어 판에서만 글과 맞댄다(영어 · 스페인어는 월 이름에 숫자 글자가 없어 거짓 빨강).
    if (lang === "ko") {
      for (const v of new Set(figureDateNumbers(b))) if (!has.date(v)) out.push({ rule: "wrong_number", lang, field: `body.${i}`, match: String(v) });
    }
  });
  return out;
}

/** personEntries = 이어진 대회의 엔트리가 사람이다(NEWS-16). */
export function checkDraftText(d: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }, personEntries = false): CheckWarning[] {
  const out: CheckWarning[] = [];
  const seen = new Set<string>();
  const push = (w: CheckWarning) => {
    const k = `${w.rule}|${w.lang}|${w.field}|${w.match}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(w);
    }
  };
  const scan = (lang: Lang, field: string, prose: string[], labels: string[] = []) => {
    for (const l of labels) {
      for (const match of findRateNameLabel(lang, l ?? "")) push({ rule: "rate_name", lang, field, match });
    }
    for (const t of [...prose, ...labels]) {
      for (const match of findForbidden(lang, t ?? "", personEntries)) push({ rule: "forbidden_word", lang, field, match });
      for (const match of findWrongNumbers(t ?? "", personEntries)) push({ rule: "wrong_number", lang, field, match });
      for (const match of findRateNames(lang, t ?? "")) push({ rule: "rate_name", lang, field, match });
      for (const match of findRateClaims(lang, t ?? "")) push({ rule: "rate_claim", lang, field, match });
      for (const match of findWinLoss(lang, t ?? "")) push({ rule: "win_loss", lang, field, match });
    }
  };
  for (const w of findLangMismatch(d)) push(w);
  for (const lang of LANGS) {
    for (const w of findFigureNumbers(d, lang)) push(w);
    scan(lang, "title", [d.title?.[lang] ?? ""]);
    scan(lang, "subhead", [d.subhead?.[lang] ?? ""]);
    (d.body?.[lang] ?? []).forEach((b, i) => {
      const { prose, labels } = blockTexts(b);
      scan(lang, `body.${i}`, prose, labels);
    });
  }
  return out;
}

/** 글 전체를 자리마다 본다(제목 · 부제 · 본문 · 그림 글자) — 조각의 글은 한 줄씩(이어 붙이면 없던 말이 생길 수 있다). */
function scanFields(d: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }, rule: CheckRule, find: (text: string) => string[]): CheckWarning[] {
  const out: CheckWarning[] = [];
  for (const lang of LANGS) {
    const scan = (field: string, texts: string[]) => {
      for (const match of new Set(texts.flatMap((t) => find(t ?? "")))) out.push({ rule, lang, field, match });
    };
    scan("title", [d.title?.[lang] ?? ""]);
    scan("subhead", [d.subhead?.[lang] ?? ""]);
    (d.body?.[lang] ?? []).forEach((b, i) => {
      const { prose, labels } = blockTexts(b);
      scan(`body.${i}`, [...prose, ...labels]);
    });
  }
  return out;
}

/**
 * 검사 6 other_tournament(WEEKLY-1 · 대표 결정 2026-12-28 · 빨강) — 주간 차트 기사는 대회 하나만 다룬다. 글과 그림 글자(항목 이름)에
 * 다른 진행 중 대회의 제목 · 차트 1위 이름이 있으면 자리마다 적는다. 목록이 없는 초안(다른 종류 · 옛 초안)은 보지 않는다.
 */
export function checkForeignNames(d: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }, foreign: ForeignNames | undefined): CheckWarning[] {
  if (!foreign || !Array.isArray(foreign.titles) || !Array.isArray(foreign.names)) return [];
  return scanFields(d, "other_tournament", (t) => findForeignNames(t, foreign));
}

/** 검사 7 crown_card(NEWS-15 · 빨강) — 잠긴 동안만 부른다. */
export function checkCrownCard(d: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }): CheckWarning[] {
  return scanFields(d, "crown_card", findCrownCard);
}

// ── NEWS-11 본문 사진(원장 D-167) — 빨강 rule "photo" · [경고 풀기]로 풀리지 않는다(newsCheckState) ──

/** 편집기 빨강 줄의 걸린 말 = 기존 승인 문구 "사진 출처 칸" 이름(newsdesk.photo.creditLabel ko · 새 문구 없음). */
export const PHOTO_WARNING_MATCH = "사진 출처 (작가 · 사이트)";

/** 공개 주소(`…/v0/b/{bucket}/o/{경로}?alt=media`)의 Storage 경로. 그 모양이 아니면 null. */
function storagePathOf(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const m = /^https?:\/\/[^/]+\/v0\/b\/[^/]+\/o\/([^?#]+)/.exec(url.trim());
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

type BodyPhoto = { url?: unknown; kind?: unknown; licenseName?: unknown; credit?: unknown; photoId?: unknown };
/** 출처가 채워졌나 — 공용 판단 photoCredited(직접 넣은 사진 = credit · 폴더 사진 = credit 또는 CC 라이선스 이름). */
const credited = (p: BodyPhoto) => photoCredited({ kind: p.kind as ArticlePhoto["kind"], licenseName: String(p.licenseName ?? ""), credit: typeof p.credit === "string" ? p.credit : undefined });

function photoOk(slug: string, p: BodyPhoto, missing: ReadonlySet<string>): boolean {
  const path = storagePathOf(p.url);
  if (!path || path.includes("..")) return false;
  const ours = path.startsWith("news-default/") || path.startsWith(`news-photos/articles/${slug}/`);
  if (!ours) return false;
  // 출처 — 직접 넣은 사진 · 출처 글 폴더 사진 = credit · CC 폴더 사진 = 라이선스 이름.
  if (!credited(p)) return false;
  if (typeof p.photoId === "string" && missing.has(p.photoId)) return false;
  return true;
}

/**
 * 대표 2026-12-21 — 기사 첫 사진의 출처가 비면 빨강 한 줄(한국어 · field "photo" · 걸린 말 = 출처 칸 이름 · [경고 풀기]로 안 풀림).
 * 첫 사진은 세 판이 함께 쓰는 한 장이라 한 줄이다. 사진이 없으면 0.
 */
export function checkFirstPhoto(photo: unknown): CheckWarning[] {
  if (!photo || typeof photo !== "object") return [];
  return credited(photo as BodyPhoto) ? [] : [{ rule: "photo", lang: "ko", field: "photo", match: PHOTO_WARNING_MATCH }];
}

/** 세 판 본문 사진 가운데 폴더 사진의 id(겹침 없이) — 검사 트리거가 내린 사진인지 Firestore 에서 한 번에 읽는다. */
export function bodyFolderPhotoIds(body: LocalizedBlocks): string[] {
  const out = new Set<string>();
  for (const lang of LANGS) {
    for (const b of body?.[lang] ?? []) {
      const p = (b as { type?: string; photo?: BodyPhoto }).type === "photo" ? (b as { photo?: BodyPhoto }).photo : undefined;
      if (p && p.kind === "folder" && typeof p.photoId === "string") out.add(p.photoId);
    }
  }
  return [...out];
}

/** 본문 사진마다 — 출처 빈칸 · 우리 Storage(폴더 사진 자리 · 이 기사 자리) 밖 · 내린 사진이면 판마다 빨강 한 줄. */
export function checkBodyPhotos(d: { slug: string; body: LocalizedBlocks }, missingPhotoIds: ReadonlySet<string>): CheckWarning[] {
  const out: CheckWarning[] = [];
  for (const lang of LANGS) {
    (d.body?.[lang] ?? []).forEach((b, i) => {
      if ((b as { type?: string }).type !== "photo") return;
      const p = ((b as { photo?: BodyPhoto }).photo ?? {}) as BodyPhoto;
      if (!photoOk(d.slug, p, missingPhotoIds)) out.push({ rule: "photo", lang, field: `body.${i}`, match: PHOTO_WARNING_MATCH });
    });
  }
  return out;
}
