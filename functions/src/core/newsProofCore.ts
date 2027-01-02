/**
 * newsProofCore — 결정 Q(대표 승인 2026-11-30 · NEWS-3 PR 3b): 노랑(확인 필요) = 맞춤법 · 띄어쓰기 · 철자 · 번역 뜻 차이. 순수 모듈.
 *
 * 기사 문서의 서버 전용 칸(브라우저는 관리자도 못 바꿈 — firestore.rules):
 *   proofItems       — [{ id, lang, field, original, suggestion, reason, state: "open" | "fixed" | "kept", by?, at? }]
 *   proofCheckedText — 언어 판마다 AI 가 검사한 글 { ko?: { title, subhead, body }, en?: …, es?: … }
 *   proofKept        — [그대로 두기] 한 노랑의 열쇠(lang|original|suggestion) — 다시 검사에서 같은 노랑이 나오면 kept 로 둔다
 *   proofBlocked     — 남은(open) 노랑이 하나라도 있으면 true → 발행 규칙이 막는다
 *   proofStatus      — "done" | "unavailable"(하루 상한 · AI 실패 — 노랑 없이 지나간다 · 빨강은 그대로)
 *
 * 비용: 글이 바뀐 언어 판만 다시 본다(검사한 판과 같으면 부르지 않음) · 하루 상한 PROOF_DAILY_LIMIT 번.
 */
import { sameRateSpelling } from "./displayTerms";
import type { ArticleBlock, Lang, LocalizedBlocks, LocalizedText } from "../_news/articleDoc";
import { sameValue } from "./newsCheckState";
import { figureTexts, mapFigureText } from "../_news/infographic";
import { findPlainEndings } from "./newsStyleCheck";
import { findKoNameIssues } from "./newsKoTable";
import { nameUsed, replaceName } from "./koNames";

export const PROOF_DAILY_LIMIT = 200;
export const PROOF_USAGE_COLLECTION = "news_proof_usage";

export type ProofState = "open" | "fixed" | "kept";
export interface ProofFinding {
  lang: Lang;
  /** "title" · "subhead" · "body.N" */
  field: string;
  original: string;
  suggestion: string;
  reason: string;
  /** NEWS-15 — 이름 노랑(영어 이름 · 한글 이름 — 빈칸 = 확인하지 못함). 고칠 때 낱말로 쓰인 자리만 모두 바꾼다. */
  name?: { en: string; ko: string };
}
export interface ProofItem extends ProofFinding {
  id: string;
  state: ProofState;
  by?: string;
  at?: number;
}
type Doc = Record<string, unknown>;
type LangText = { title: string; subhead: string; body: ArticleBlock[] };

export function proofItemId(f: ProofFinding): string {
  return `${f.lang}|${f.field}|${f.original}|${f.suggestion}`;
}
const keptKey = (f: { lang: Lang; original: string; suggestion: string }) => `${f.lang}|${f.original}|${f.suggestion}`;

function langText(d: Doc, lang: Lang): LangText {
  return {
    title: (d.title as LocalizedText | undefined)?.[lang] ?? "",
    subhead: (d.subhead as LocalizedText | undefined)?.[lang] ?? "",
    body: (d.body as LocalizedBlocks | undefined)?.[lang] ?? [],
  };
}

/**
 * 글이 검사한 글과 다른 언어 판 — NEWS-10(원장 D-168): 한국어 판만 본다. 영어 · 스페인어는 발행 때 한국어 최종본으로
 * 새로 번역되고, 그 번역을 노랑으로 보는 것은 막지도 고치지도 않는 돈이다.
 */
export function proofLangsToRun(d: Doc): Lang[] {
  const checked = (d.proofCheckedText ?? {}) as Partial<Record<Lang, LangText>>;
  return (["ko"] as Lang[]).filter((l) => checked[l] === undefined || !sameValue(langText(d, l), checked[l]));
}

/** NEWS-5 — 그림 조각의 글자(제목 · 설명 · 아래 설명 · 항목 이름 · NEWS-6 가로 칸 · 선 이름 · 목록 글). 숫자는 데이터라 넣지 않는다(빨강이 따로 본다). */
function figureText(b: Extract<ArticleBlock, { type: "infographic" }>): string {
  const { prose, labels } = figureTexts(b);
  return [...prose, ...labels].filter((x) => x.trim() !== "").join(" / ");
}

function render(t: LangText): string {
  const lines = [`title: ${t.title}`, `subhead: ${t.subhead}`];
  t.body.forEach((b, i) => {
    const text = "text" in b ? b.text : b.type === "hero" ? [b.kicker, b.title, b.subtitle].join(" / ") : b.type === "infographic" ? figureText(b) : "";
    if (text) lines.push(`body.${i}: ${text}`);
  });
  return lines.join("\n");
}

const LANG_NAME: Record<Lang, string> = { ko: "한국어", en: "English", es: "Español" };

/**
 * TIOZ-CHECK-1(2026-12-22) — [TIOZ 사실 확인] 장. 재료 = 초안의 사실 줄(draftSeed.facts) + 처음 근거 글(draftSeed.data).
 * 둘 다 없는 기사(옛 기사 · 손 초안 · 외신)는 빈 목록 → 지시문이 지금 글자 그대로. AI 부름 수 · 모델은 그대로(같은 한 번 안에서).
 * 외신은 저장된 자료로 확인할 것이 거의 없어 이번 범위가 아니다(웹 검색 없음).
 */
export function factCheckLines(d: Doc): string[] {
  const seed = (d.draftSeed ?? {}) as { data?: unknown; facts?: unknown };
  const facts = Array.isArray(seed.facts) ? seed.facts.filter((f): f is string => typeof f === "string" && f.trim() !== "") : [];
  const data = typeof seed.data === "string" ? seed.data.trim() : "";
  if (facts.length === 0 && !data) return [];
  return [
    "[TIOZ 사실 확인] 위 맞춤법과 함께, 기사 글이 아래 준 자료와 어긋나는 곳도 찾는다. 제목 · 부제 · 본문의 모든 문장을 자료와 하나씩 맞댄다 — 하나를 찾았다고 멈추지 않는다.",
    "- 기간: 기간을 말하는 곳(일 · 주 · 달 · 개월 — '몇 주째'처럼 어림한 말도)을 모두 연속 횟수와 맞댄다. 차트는 하루 2번 발표한다 — 발표 횟수를 주 · 달로 바꿔 쓰면 틀린다. 대회가 열린 날보다 긴 기간은 있을 수 없다.",
    "- 날짜: 시작 · 마감 · 발표일이 자료와 같은가.",
    "- 순위와 점수: 순위 · Crown Score · 비율이 자료와 같은가.",
    "- 대회 이름: 엔트리 이름을 대회 이름처럼 쓰거나(엔트리 이름 + '최강전' · 'Tournament' 따위) 다른 대회 이름으로 쓰지 않았는가. 대회 이름을 줄여 쓴 것 · 표기 취향은 틀린 것이 아니다(위 '찾지 말 것' 그대로) — 다른 대회로 읽히는 잘못만 적는다.",
    "- 준 자료와 분명히 어긋날 때만 적는다. 자료에 없는 사실은 틀렸다고 하지 않는다. 기사 글끼리 맞대지 말고 자료와 맞댄다.",
    "- reason 에는 근거를 한 문장으로 쓴다(어느 자료 줄과 어긋나는지). suggestion 은 그 자리에 그대로 들어갈 글이고, 그 안의 수는 자료의 값을 그대로 쓴다.",
    "",
    ...(facts.length > 0 ? ["[확인할 사실]", ...facts.map((f) => `- ${f}`), ""] : []),
    ...(data ? ["[근거 데이터 — 초안을 쓸 때 준 자료]", data, ""] : []),
  ];
}

/** AI 지시 — 그 판들의 글(검사 대상) + 한국어 원문(뜻 비교 기준) + 답 모양. */
export function buildProofPrompt(d: Doc, langs: Lang[]): string {
  return [
    "당신은 WorldCrown48 뉴스데스크의 교정 기자다. 아래 기사 판을 읽고 고칠 곳만 찾는다.",
    "찾을 것: 맞춤법 · 띄어쓰기 · 철자 · 문법, 그리고 번역 판(en · es)이 한국어 원문과 뜻이 달라진 곳.",
    "찾지 말 것: 문체 취향 · 더 좋은 표현 제안 · 고유명사(엔트리 · 대회 이름 · WorldCrown48 · Tournament · Contestant · Match · Champion · Crown Score)의 표기 · 세 비율 이름의 끝 글자 율 · 률(선택율 = 선택률 · 우승율 = 우승률 · 순위점수율 = 순위점수률 — 둘 다 맞다).",
    "original 은 글에 있는 그대로의 짧은 부분(한 낱말 ~ 한 구절), suggestion 은 그 자리에 들어갈 바른 글.",
    "",
    "[한국어 원문 — 뜻 비교 기준]",
    render(langText(d, "ko")),
    "",
    ...langs.flatMap((l) => [`[검사할 판 · ${LANG_NAME[l]} (${l})]`, render(langText(d, l)), ""]),
    ...factCheckLines(d),
    '출력은 JSON 하나로만: { "items": [{ "lang": "ko"|"en"|"es", "field": "title"|"subhead"|"body.N", "original": string, "suggestion": string, "reason": string }] }',
    "고칠 곳이 없으면 { \"items\": [] }. JSON 외 텍스트 금지.",
  ].join("\n");
}

/** AI 답 → 노랑 목록(요청한 판만 · 모양이 틀린 줄은 버림). JSON 이 아니면 null(= AI 실패). */
export function parseProofReply(text: string, langs: Lang[]): ProofFinding[] | null {
  const m = text.match(/\{[\s\S]*\}/);
  let obj: { items?: unknown };
  try {
    obj = JSON.parse(m ? m[0] : text) as { items?: unknown };
  } catch {
    return null;
  }
  if (!Array.isArray(obj.items)) return null;
  const out: ProofFinding[] = [];
  for (const r of obj.items) {
    const o = (r ?? {}) as Record<string, unknown>;
    const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
    const lang = s("lang") as Lang;
    if (!langs.includes(lang) || !/^(title|subhead|body\.\d+)$/.test(s("field")) || !s("original") || !s("suggestion") || s("original") === s("suggestion")) continue;
    // NEWS-16(쪽지 D-192) — 세 비율 이름의 율 ↔ 률만 바꾸라는 답은 버린다.
    if (lang === "ko" && sameRateSpelling(s("original")) === sameRateSpelling(s("suggestion"))) continue;
    out.push({ lang, field: s("field"), original: s("original"), suggestion: s("suggestion"), reason: s("reason") });
  }
  return out;
}

export interface ProofPatch {
  proofItems: ProofItem[];
  proofCheckedText: Partial<Record<Lang, LangText>>;
  proofBlocked: boolean;
  proofStatus: "done" | "unavailable";
}

/** 다시 검사한 판의 노랑을 새로 넣는다(바뀌지 않은 판의 노랑은 그대로 · [그대로 두기] 했던 같은 노랑은 kept). */
export function mergeProof(d: Doc, langs: Lang[], findings: ProofFinding[] | null, nowMs: number): ProofPatch {
  const before = (Array.isArray(d.proofItems) ? d.proofItems : []) as ProofItem[];
  const kept = new Set((Array.isArray(d.proofKept) ? d.proofKept : []) as string[]);
  const checked = { ...((d.proofCheckedText ?? {}) as Partial<Record<Lang, LangText>>) };
  for (const l of langs) checked[l] = langText(d, l);
  // 원장 D-155 보충 — 한국어 판을 다시 볼 때 "-다." 문장 끝 노랑(코드 · AI 실패 · 꺼짐과 상관없이)을 더한다. 같은 노랑은 하나.
  const all = [...(findings ?? []), ...(langs.includes("ko") ? [...findKoNameIssues(d), ...findPlainEndings(d)] : [])];
  const unique = [...new Map(all.map((f) => [proofItemId(f), f] as const)).values()];
  const fresh: ProofItem[] = unique.map((f) => ({
    ...f,
    id: proofItemId(f),
    state: kept.has(keptKey(f)) ? "kept" : "open",
    ...(kept.has(keptKey(f)) ? { at: nowMs } : {}),
  }));
  const proofItems = [...before.filter((i) => !langs.includes(i.lang)), ...fresh];
  return {
    proofItems,
    proofCheckedText: checked,
    proofBlocked: proofItems.some((i) => i.state === "open"),
    proofStatus: findings === null ? "unavailable" : "done",
  };
}

export type ProofResolveCode = "not-found" | "already-resolved" | "text-changed" | "bad-action";
export type ProofResolvePlan =
  | { ok: true; patch: Partial<ProofPatch> & { title?: LocalizedText; subhead?: LocalizedText; body?: LocalizedBlocks; proofKept?: string[] } }
  | { ok: false; code: ProofResolveCode };

function replaceIn(text: string, from: string, to: string, all: boolean): string {
  return all ? text.split(from).join(to) : text.replace(from, to);
}

/**
 * 노랑 하나 처리 — action "fix"(제안대로 고치기: 본문에 바른 글 · all 이면 그 판의 모든 같은 글) · "keep"(그대로 두기: 누가 · 언제).
 * 고치면 글이 바뀌어 onNewsCheck 가 빨강 · 노랑을 다시 본다.
 */
export function planProofResolve(d: Doc, input: { itemId: string; action: string; all?: boolean }, uid: string, nowMs: number): ProofResolvePlan {
  const items = (Array.isArray(d.proofItems) ? d.proofItems : []) as ProofItem[];
  const it = items.find((i) => i.id === input.itemId);
  if (!it) return { ok: false, code: "not-found" };
  if (it.state !== "open") return { ok: false, code: "already-resolved" };
  const done = (state: ProofState) => items.map((i) => (i.id === it.id ? { ...i, state, by: uid, at: nowMs } : i));
  if (input.action === "keep") {
    const proofItems = done("kept");
    const proofKept = [...new Set([...((Array.isArray(d.proofKept) ? d.proofKept : []) as string[]), keptKey(it)])];
    return { ok: true, patch: { proofItems, proofKept, proofBlocked: proofItems.some((i) => i.state === "open") } };
  }
  if (input.action !== "fix") return { ok: false, code: "bad-action" };
  const title = { ...(d.title as LocalizedText) };
  const subhead = { ...(d.subhead as LocalizedText) };
  const body = { ...(d.body as LocalizedBlocks), [it.lang]: [...((d.body as LocalizedBlocks)[it.lang] ?? [])] } as LocalizedBlocks;
  const all = input.all === true;
  const fixText = (s: string) => (it.name ? replaceName(s, it.original, it.suggestion) : replaceIn(s, it.original, it.suggestion, all));
  const fixBlock = (b: ArticleBlock): ArticleBlock => {
    if ("text" in b) return { ...b, text: fixText(b.text) };
    if (b.type === "hero") return { ...b, kicker: fixText(b.kicker), title: fixText(b.title), subtitle: fixText(b.subtitle) };
    // 글자만 고친다(숫자 · 종류 · 강조는 그대로 · NEWS-5 · NEWS-6 새 모양 포함).
    if (b.type === "infographic") return mapFigureText(b, fixText);
    return b;
  };
  const has = (s: string) => (it.name ? nameUsed(s, it.original) : s.includes(it.original));
  const blockHas = (b: ArticleBlock) =>
    "text" in b
      ? has(b.text)
      : b.type === "hero"
        ? has(b.kicker) || has(b.title) || has(b.subtitle)
        : b.type === "infographic"
          ? has(figureText(b))
          : false;
  if (all) {
    if (!has(title[it.lang]) && !has(subhead[it.lang]) && !body[it.lang].some(blockHas)) return { ok: false, code: "text-changed" };
    title[it.lang] = fixText(title[it.lang]);
    subhead[it.lang] = fixText(subhead[it.lang]);
    body[it.lang] = body[it.lang].map(fixBlock);
  } else if (it.field === "title" || it.field === "subhead") {
    const t = it.field === "title" ? title : subhead;
    if (!has(t[it.lang])) return { ok: false, code: "text-changed" };
    t[it.lang] = fixText(t[it.lang]);
  } else {
    const n = Number(it.field.split(".")[1]);
    const b = body[it.lang][n];
    if (!b || !blockHas(b)) return { ok: false, code: "text-changed" };
    body[it.lang][n] = fixBlock(b);
  }
  return { ok: true, patch: { title, subhead, body, proofItems: done("fixed") } };
}

export interface ProofRunDeps {
  /** 하루 상한 자리 하나를 잡는다(news_proof_usage/{KST 날짜}) — 상한에 닿았으면 false. */
  reserveCall: () => Promise<boolean>;
  createMessage: (prompt: string) => Promise<string>;
  nowMs: () => number;
}

/** 바뀐 판만 한 번에 묻는다. 바뀐 판이 없으면 null(쓰지 않음). 상한 · AI 실패 → unavailable(노랑 없이 지나감). */
export async function runProofCheck(d: Doc, deps: ProofRunDeps): Promise<ProofPatch | null> {
  const langs = proofLangsToRun(d);
  if (langs.length === 0) return null;
  let findings: ProofFinding[] | null = null;
  if (await deps.reserveCall()) {
    try {
      findings = parseProofReply(await deps.createMessage(buildProofPrompt(d, langs)), langs);
    } catch {
      findings = null;
    }
  }
  return mergeProof(d, langs, findings, deps.nowMs());
}
