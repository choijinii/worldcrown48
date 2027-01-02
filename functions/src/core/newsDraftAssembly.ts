/**
 * newsDraftAssembly — pure helpers shared by the callable/triggers/cron
 * (ND-1 §3 #4·#6). No Firestore/Anthropic here; those live in the wrappers.
 *
 *   - parseNewsDraftReply: Haiku 블록 JSON(OUTPUT_SPEC "blocks") → 검증된 초안
 *   - newsDraftExists: origin+tournamentId 멱등 판정 (at-least-once 전달 대비)
 */
import { validateBlocks, type ArticleBlock } from "../_news/articleDoc";
import { AI_INFOGRAPHIC_CHARTS, aiFigureAllowed, isInfographicBlock, pruneFigureToText, type InfographicBlock } from "../_news/infographic";
import { figureTextNumbers } from "./newsCheck";
import { INFOGRAPHIC_MAX_PER_ARTICLE } from "./tioKnowledge";
import { CHART_RATE_TERMS } from "./displayTerms";

export class NewsDraftParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NewsDraftParseError";
  }
}

export interface ParsedNewsDraft {
  title: string;
  subhead: string;
  body: ArticleBlock[];
}

function toStr(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/**
 * 서버 그물 — 기사 숫자 허용 목록 (대표 확정 2026-11-25 · T5 PR 2 · 검토 고침 1회차).
 * AI 가 만든 stats 블록 항목(l·n)마다:
 *   - 금지 낱말(선택 수 3언어 · 득표 · 횟수 · 순위점수율 · 옛 rate 칸 이름 …)이 있으면 버린다.
 *   - 횟수 값(9회 · 9 times · 9 veces)이면 버린다.
 *   - `%` 가 있는데 라벨이 세 비율(순위점수율 · 우승율 · 선택율)의 3언어 낱말이 아니면 버린다(D-108).
 *   - 비율 낱말 라벨인데 값에 `%` 가 없으면(횟수일 수 있음) 버린다.
 *   - 비율 칸은 같은 블록에 Crown Score 칸이 남아 있을 때만 남는다("Crown Score 순위와 함께만").
 * 빈 블록이 되면 블록째 버린다. 본문 문장(paragraph 등)은 고치지 않는다 — 지시문 +
 * 대표 검수 몫.
 */
const STAT_DENY =
  /vot(e|o|a)|득표|선택 수|횟수|TOP RATE|RUNNER-UP|MOMENTUM/i;
const COUNT_VALUE = /\d\s*회|\btimes?\b|\bveces\b|\bvez\b/i;
const RATE_LABEL = new RegExp(
  [CHART_RATE_TERMS.place, CHART_RATE_TERMS.win, CHART_RATE_TERMS.pick]
    .flatMap((t) => [t.ko.replace(/율$/, "[율률]"), t.en, t.es])
    .join("|"),
  "i",
);
const CROWN_SCORE_LABEL = /crown score/i;

/** 세 비율 낱말(3언어)이 들어 있나 — 숫자 칸 그물이 쓴다. */
export function isRateLabel(s: string): boolean {
  return RATE_LABEL.test(s);
}

function statItemAllowed(it: { n?: unknown; l?: unknown }): boolean {
  const l = toStr(it.l);
  const n = toStr(it.n);
  const both = `${l} ${n}`;
  if (STAT_DENY.test(both)) return false;
  if (COUNT_VALUE.test(both)) return false;
  const rateLabel = isRateLabel(l);
  if (both.includes("%") && !rateLabel) return false;
  if (rateLabel && !n.includes("%")) return false;
  return true;
}

function netStatsBlocks(blocks: ArticleBlock[]): ArticleBlock[] {
  const out: ArticleBlock[] = [];
  for (const b of blocks) {
    if (b && b.type === "stats" && Array.isArray(b.items)) {
      const kept = b.items.filter(statItemAllowed);
      const hasCrown = kept.some((it) => CROWN_SCORE_LABEL.test(toStr(it.l)));
      const items = hasCrown ? kept : kept.filter((it) => !RATE_LABEL.test(toStr(it.l)));
      if (items.length > 0) out.push({ ...b, items });
      continue;
    }
    out.push(b);
  }
  return out;
}

/**
 * 템플릿 그물 — NEWS-4 PR 4a(원장 D-137). 답이 흐름을 조금 어겨도 초안을 버리지 않고 바로잡는다:
 *   hero 는 뺀다(제목 · 부제 · 첫 그림은 지면이 맡는다) · 모양이 틀린 · 모자란 그림 조각은 뺀다 · 그림 조각은 앞의 2개까지 ·
 *   lead 가 없으면 첫 문단을 lead 로. 글 조각(lead · paragraph · closer)이 하나도 없으면 빈 목록(→ 거절).
 */
/**
 * NEWS-12(원장 D-172) — AI 답의 그림 조각 그물(초안 · 외신 같은 길): 9모양(NEWS-13 쪽지 D-183) · 모양 검사를 지난 것 ·
 * 모자라지 않은 것(숫자 항목 1개 · 요점 · 사건 2개 이하는 뺀다) · 앞의 2개까지. 그림이 아닌 조각은 그대로 둔다.
 * NEWS-13 보탬 ①(2026-12-29) — 숫자가 기사 글(ctx 제목 · 부제 + 그림이 아닌 조각 = 발행 전 검사와 같은 범위)에 없으면
 * 모양에 따라 그 항목만 · 그림 통째로 뺀다(pruneFigureToText). 타임라인은 시간 순서로 맞춘다.
 */
export function netAiFigures(blocks: ArticleBlock[], ctx: { title?: string; subhead?: string } = {}): ArticleBlock[] {
  const has = figureTextNumbers(ctx.title ?? "", ctx.subhead ?? "", blocks.filter((b) => !!b && typeof b === "object"));
  let figures = 0;
  const out: ArticleBlock[] = [];
  for (const b of blocks) {
    if (!b || typeof b !== "object" || (b as { type?: unknown }).type !== "infographic") {
      out.push(b);
      continue;
    }
    if (!isInfographicBlock(b) || !AI_INFOGRAPHIC_CHARTS.includes(b.chart) || !aiFigureAllowed(b) || figures >= INFOGRAPHIC_MAX_PER_ARTICLE) continue;
    const kept: InfographicBlock | null = pruneFigureToText(b, has);
    if (!kept) continue;
    figures += 1;
    out.push(kept as ArticleBlock);
  }
  return out;
}

export function netTemplateBlocks(blocks: ArticleBlock[], ctx: { title?: string; subhead?: string } = {}): ArticleBlock[] {
  const out = netAiFigures(
    blocks.filter((b) => !!b && typeof b === "object" && b.type !== "hero"),
    ctx,
  );
  const isText = (b: ArticleBlock) => b.type === "lead" || b.type === "paragraph" || b.type === "closer";
  if (!out.some(isText)) return [];
  if (!out.some((b) => b.type === "lead")) {
    const i = out.findIndex((b) => b.type === "paragraph");
    if (i >= 0) out[i] = { type: "lead", text: (out[i] as { text: string }).text };
  }
  return out;
}

/**
 * Parse a Haiku draft reply into a validated {title, subhead, body}. The prompt
 * OUTPUT_SPEC asks for `{ title, subhead, blocks: Block[] }`; we accept `blocks`
 * (and tolerate `body`) and validate the block model before it can become a doc.
 * Throws NewsDraftParseError on anything unusable — the wrapper surfaces internal.
 */
export function parseNewsDraftReply(text: string): ParsedNewsDraft {
  const match = text.match(/\{[\s\S]*\}/);
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(match ? match[0] : text) as Record<string, unknown>;
  } catch {
    throw new NewsDraftParseError("draft reply is not JSON");
  }
  const title = toStr(obj.title).trim();
  if (!title) throw new NewsDraftParseError("draft reply has no title");
  const rawBlocks = Array.isArray(obj.blocks)
    ? obj.blocks
    : Array.isArray(obj.body)
      ? obj.body
      : [];
  const subhead = toStr(obj.subhead).trim();
  const body = netTemplateBlocks(netStatsBlocks(rawBlocks as ArticleBlock[]), { title, subhead });
  const check = validateBlocks(body);
  if (!check.ok) {
    throw new NewsDraftParseError(`draft reply blocks invalid: ${check.error}`);
  }
  return { title, subhead, body };
}

export interface ExistingDraftKey {
  origin: string;
  tournamentId?: string;
}

/**
 * Idempotency guard: has a draft with this (origin, tournamentId) already been
 * created? An open draft and a result draft for the same Tournament coexist
 * (different origin) — only the SAME origin+tournament pair is a duplicate.
 */
export function newsDraftExists(
  existing: ExistingDraftKey[],
  origin: string,
  tournamentId?: string,
): boolean {
  return existing.some(
    (e) => e.origin === origin && e.tournamentId === tournamentId,
  );
}
