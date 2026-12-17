/**
 * newsFigureTranslateCore — 그림(인포그래픽 일곱 모양) · 요약 띠 글자 자동 번역 (NEWS-7 ② · 대표 승인 2026-12-14).
 *
 * 편집기에서 그림 · 띠를 넣으면 세 언어 판에 같은 한국어 글자가 들어간다(deskInsert). 저장 뒤 onNewsCheck 가 이 모듈로
 * 영어 · 스페인어 판의 그 글자만 옮겨 적는다. 숫자 · 종류 · 강조 · 기준값은 손대지 않는다(글자 자리만 바꾼다).
 *
 * 옮길 글자(언어 판 L · 같은 자리의 한국어 글자 ko):
 *   ① L 글자 = ko 글자이고 한글이 들어 있다 — 넣은 그대로(아직 옮기지 않음). EN · ES 탭에서 고친 글자는 ko 와 달라 건드리지 않는다.
 *   ② 이번 저장에서 ko 글자가 바뀌었고 L 글자는 이번 저장에서 그대로이며 서버가 옮겨 적은 글자(figureAuto 목록에 있음) — 한국어 칸을 고쳐 저장한 것 ·
 *      그 칸만 다시 옮긴다. L 글자를 사람이 고쳤으면(목록에 없음) 언제든 그대로 둔다. 한글이 없는 새 글자(BTS 같은 이름)는
 *      AI 없이 그대로 옮겨 적는다.
 * figureAuto = { en: string[], es: string[] } — 서버가 옮겨 적은 글자 목록(서버만 쓴다 · 최근 FIGURE_AUTO_MAX 개).
 * 세 언어 조각 차례 · 그 그림의 종류와 줄 수가 같을 때만 그 판을 맞춘다(엉뚱한 그림을 덮지 않게 — deskInsert 와 같은 규칙).
 *
 * 한 번 저장에 언어마다 Haiku 한 번(글자 배열 → 같은 길이의 배열). 하루 상한 FIGURE_TRANSLATE_DAILY_LIMIT(노랑 검사와 같은
 * 하루 기록 문서의 다른 칸). 실패(상한 · 던짐 · 답 모양이 틀림)면 그 언어는 한국어 글자 그대로 — 노랑(번역 감사)이 잡는다.
 */
import type { InfographicBlock } from "../_news/infographic";
import type { ArticleBlock, HeroBlock, Lang, LocalizedBlocks } from "./translateArticleCore";
import { CHART_RATE_TERMS, TRANSLATION_GLOSSARY } from "./displayTerms";

type Doc = Record<string, unknown>;

export const FIGURE_TRANSLATE_DAILY_LIMIT = 100;
/** news_proof_usage/{KST 날짜} 문서의 칸 이름(노랑 검사 count 와 따로 센다). */
export const FIGURE_TRANSLATE_USAGE_FIELD = "figureTranslateCount";
/** 서버가 옮겨 적은 글자 목록 칸 · 언어마다 최근 몇 개까지. */
export const FIGURE_AUTO_FIELD = "figureAuto";
export const FIGURE_AUTO_MAX = 200;
export type FigureAuto = { en: string[]; es: string[] };

export function figureAutoOf(d: Doc | undefined): FigureAuto {
  const a = (d?.[FIGURE_AUTO_FIELD] ?? {}) as Partial<Record<"en" | "es", unknown>>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return { en: list(a.en), es: list(a.es) };
}

const TARGETS: Exclude<Lang, "ko">[] = ["en", "es"];
const HANGUL = /[ㄱ-ㆎ가-힣]/;

export type FieldPath = (string | number)[];
export interface FigureJob {
  lang: Exclude<Lang, "ko">;
  block: number;
  path: FieldPath;
  src: string;
}

/** 한 조각의 글자 칸 — [자리, 글자]. 그림 · 띠가 아니면 빈 목록. */
function textFields(b: ArticleBlock | undefined): [FieldPath, string][] {
  if (!b) return [];
  if (b.type === "hero") {
    const h = b as HeroBlock;
    return [
      [["kicker"], h.kicker ?? ""],
      [["title"], h.title ?? ""],
      [["subtitle"], h.subtitle ?? ""],
    ];
  }
  if (b.type !== "infographic") return [];
  const f = b as InfographicBlock;
  const out: [FieldPath, string][] = [[["title"], f.title]];
  if (f.desc !== undefined) out.push([["desc"], f.desc]);
  if (f.note !== undefined) out.push([["note"], f.note]);
  if (f.chart === "line") {
    f.points.forEach((p, i) => out.push([["points", i], p]));
    f.series.forEach((s, i) => out.push([["series", i, "label"], s.label]));
  } else if (f.chart === "list") {
    f.items.forEach((it, i) => {
      out.push([["items", i, "label"], it.label]);
      if (it.text !== undefined) out.push([["items", i, "text"], it.text]);
    });
  } else {
    f.items.forEach((it, i) => out.push([["items", i, "label"], it.label]));
  }
  return out;
}

/** 조각 모양 열쇠 — 종류 · 그림 종류 · 글자 칸 자리. 같으면 칸끼리 짝지을 수 있다. */
function shapeKey(b: ArticleBlock | undefined): string {
  if (!b) return "";
  const chart = b.type === "infographic" ? (b as InfographicBlock).chart : "";
  return `${b.type}:${chart}:${textFields(b)
    .map(([p]) => p.join("."))
    .join(",")}`;
}

const typesOf = (bs: readonly ArticleBlock[] | undefined) => (bs ?? []).map((b) => b.type).join(",");

function bodyOf(d: Doc | undefined): LocalizedBlocks | null {
  const body = d?.body as LocalizedBlocks | undefined;
  if (!body || !Array.isArray(body.ko) || !Array.isArray(body.en) || !Array.isArray(body.es)) return null;
  return body;
}

/** 이번 저장에서 옮길 글자. before = 저장 전 문서(없으면 새 문서). */
export function planFigureTranslation(before: Doc | undefined, after: Doc): FigureJob[] {
  const now = bodyOf(after);
  if (!now) return [];
  const prev = bodyOf(before);
  const auto = figureAutoOf(after);
  const jobs: FigureJob[] = [];
  const koShape = typesOf(now.ko);
  for (const lang of TARGETS) {
    if (typesOf(now[lang]) !== koShape) continue;
    const prevAligned = !!prev && typesOf(prev.ko) === koShape && typesOf(prev[lang]) === koShape;
    now.ko.forEach((kb, i) => {
      const lb = now[lang][i];
      const koFields = textFields(kb);
      if (koFields.length === 0 || shapeKey(kb) !== shapeKey(lb)) return;
      const lFields = textFields(lb);
      const pk = prevAligned && shapeKey(prev!.ko[i]) === shapeKey(kb) ? textFields(prev!.ko[i]) : null;
      const pl = prevAligned && shapeKey(prev![lang][i]) === shapeKey(kb) ? textFields(prev![lang][i]) : null;
      koFields.forEach(([path, src], n) => {
        const cur = lFields[n][1];
        if (src.trim() === "") return;
        const copy = cur === src && HANGUL.test(src);
        // 그 판 글자도 이번 쓰기에서 그대로여야 한다 — 함께 바뀐 쓰기([다시 발행]으로 옮겨진 글 등)는 그 판 글자를 믿는다.
        const koEdited = !!pk && !!pl && pk[n][1] !== src && pl[n][1] === cur && cur !== src && auto[lang].includes(cur);
        if (copy || koEdited) jobs.push({ lang, block: i, path, src });
      });
    });
  }
  return jobs;
}

export function buildFigureTranslatePrompt(lang: Exclude<Lang, "ko">, srcs: string[]): string {
  const name = lang === "en" ? "English" : "Spanish(español)";
  const terms = Object.values(CHART_RATE_TERMS).map((t) => `  - ${t.ko} → ${t[lang]}`);
  return [
    `다음은 뉴스 기사 그림(차트 · 목록)과 요약 띠에 들어가는 한국어 글자 ${srcs.length}개다. 각각을 ${name} 로 옮겨라.`,
    "짧은 그림 글자다 — 뜻을 그대로, 짧게. 숫자 · 단위 · 고유명사(사람 · 그룹 · 채널 이름)는 바꾸지 않는다. 설명 · 덧붙임 없이 옮긴 글자만.",
    "",
    TRANSLATION_GLOSSARY,
    "",
    "차트 낱말 — 번역문에서는 오른쪽 낱말을 그대로 쓴다:",
    ...terms,
    "  - Crown Score → Crown Score",
    "",
    `답은 JSON 문자열 배열 하나만(같은 차례 · 같은 개수 ${srcs.length}개):`,
    JSON.stringify(srcs),
  ].join("\n");
}

export function parseFigureTranslateReply(text: string, n: number): string[] | null {
  const m = text.match(/\[[\s\S]*\]/);
  if (!m) return null;
  try {
    const arr = JSON.parse(m[0]) as unknown;
    if (!Array.isArray(arr) || arr.length !== n) return null;
    if (!arr.every((s) => typeof s === "string" && s.trim() !== "")) return null;
    return (arr as string[]).map((s) => s.trim());
  } catch {
    return null;
  }
}

function setAt(b: ArticleBlock, path: FieldPath, value: string): ArticleBlock {
  const copy = JSON.parse(JSON.stringify(b)) as Record<string | number, unknown>;
  let node = copy as Record<string | number, unknown>;
  for (let i = 0; i < path.length - 1; i++) node = node[path[i]] as Record<string | number, unknown>;
  node[path[path.length - 1]] = value;
  return copy as unknown as ArticleBlock;
}

/** 그 언어 판에 옮긴 글자를 넣는다 — 다른 판 · 다른 조각은 같은 값 그대로. */
export function applyFigureText(body: LocalizedBlocks, lang: Exclude<Lang, "ko">, jobs: FigureJob[], outs: string[]): LocalizedBlocks {
  const blocks = [...body[lang]];
  jobs.forEach((j, k) => {
    blocks[j.block] = setAt(blocks[j.block], j.path, outs[k]);
  });
  return { ...body, [lang]: blocks };
}

export interface FigureTranslateDeps {
  /** 하루 상한 자리 하나를 잡는다 — 상한이면 false. */
  reserveCall: () => Promise<boolean>;
  createMessage: (prompt: string) => Promise<string>;
  logError?: (message: string, err: unknown) => void;
}

/** 옮긴 본문(바뀐 것이 없으면 null). 한 언어 실패는 그 언어만 한국어 그대로. */
export async function runFigureTranslate(
  before: Doc | undefined,
  after: Doc,
  deps: FigureTranslateDeps,
): Promise<{ body: LocalizedBlocks; figureAuto: FigureAuto } | null> {
  const all = planFigureTranslation(before, after);
  if (all.length === 0) return null;
  let body = bodyOf(after)!;
  const auto = figureAutoOf(after);
  const remember = (lang: "en" | "es", outs: string[]) => {
    auto[lang] = [...auto[lang].filter((s) => !outs.includes(s)), ...outs].slice(-FIGURE_AUTO_MAX);
  };
  let changed = false;
  for (const lang of TARGETS) {
    const jobs = all.filter((j) => j.lang === lang);
    if (jobs.length === 0) continue;
    // 한글이 없는 글자는 AI 없이 그대로 옮겨 적는다.
    const plain = jobs.filter((j) => !HANGUL.test(j.src));
    const ai = jobs.filter((j) => HANGUL.test(j.src));
    if (plain.length) {
      body = applyFigureText(body, lang, plain, plain.map((j) => j.src));
      remember(lang, plain.map((j) => j.src));
      changed = true;
    }
    if (ai.length === 0) continue;
    try {
      if (!(await deps.reserveCall())) continue;
      const outs = parseFigureTranslateReply(await deps.createMessage(buildFigureTranslatePrompt(lang, ai.map((j) => j.src))), ai.length);
      if (!outs) {
        deps.logError?.(`figure translate: bad reply (${lang})`, null);
        continue;
      }
      body = applyFigureText(body, lang, ai, outs);
      remember(lang, outs);
      changed = true;
    } catch (err) {
      deps.logError?.(`figure translate failed (${lang})`, err);
    }
  }
  return changed ? { body, figureAuto: auto } : null;
}
