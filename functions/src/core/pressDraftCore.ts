/**
 * pressDraftCore — TIO 외신 종합 초안 알맹이 (PRESS-1 PR 1 · 지시서 3-2 · 3-3). 주입식 deps · SDK · Firestore 무의존.
 *
 * 분야 하나의 순서:
 *   ⓪ (크론 · 대기 줄만) 카테고리가 live 가 아니면 AI 0 · 표지 0 · "not_live"(손 생성은 pressDeskCore 가 따로 막는다)
 *   ① 이번 달 쓴 금액 ≥ 한도 → AI 호출 0 · "limit" (그날 표지도 만들지 않는다 — 한도를 올리면 다시 돌릴 수 있게)
 *   ② (크론만) 그날 표지 `press_runs/{YYYY-MM-DD}_{분야}` 만들기 — 이미 있으면 "skipped_exists"(두 번 돌아도 1건)
 *   ③ AI 1번(웹 검색 max_uses 6) · pause_turn 이면 남은 검색 수로 이어 부름 — 요청마다 사용량을 달 문서에 더함
 *   ④ 응답 읽기 — 기사(JSON) 대신 물으면 같은 대화에 PRESS_FOLLOW_UP 한 번만 더(대표 2026-12-03) ·
 *      그래도 기사가 아니면 저장 0 · 이유 기록 · 깨짐 · 잘림(max_tokens) · 검색 결과에 있던 출처 0 → 저장 0 · "error"
 *   ⑤ 초안 저장(buildLocalizedArticleDraft — status 'draft' 고정 · 자동 발행 없음)
 * 한 분야의 실패는 다른 분야를 멈추지 않는다.
 */
import type { DictRow } from "./officialNames/nameDictionary";
import { fillKoFromDictionary } from "./officialNames/koNameCore";
import { buildLocalizedArticleDraft, type ArticleCategory, type ArticleDoc, type ArticleSource } from "../_news/articleDoc";
import type { AutoGate } from "./newsAutoQuota";
import { PRESS_MAX_SEARCHES, decidePressCall, pressMonthDocId, pressRequestCost } from "./pressBudget";
import { buildPressPrompt, PRESS_TOPIC_EVIDENCE_LABEL } from "./pressPrompt";
import type { NewsPolicyLine } from "./tioKnowledge";
import { PressReplyError, type ParsedPressReply, collectSearchResults, filterSources, parsePressReply, replyText, usageOf } from "./pressReply";

/** 크론이 도는 분야 순서. 카테고리가 공개(live)가 아닌 분야는 건너뛴다(쪽지 D-184 — celeb 은 공개된 뒤부터). */
export const PRESS_CATEGORIES: readonly ArticleCategory[] = ["kpop", "creator", "celeb"];

/** pause_turn 이어 부르기 상한(검색 6번을 다 쓰면 그 전에 끝난다). */
const MAX_REQUESTS = 3;

/** 되묻기 때 같은 대화에 한 번만 더 보내는 말 — 대표 문장 2026-12-03(글자 그대로). */
export const PRESS_FOLLOW_UP = "확인된 사실만 쓴다. 모자라면 짧게 쓴다. 지어내지 않는다. 지금 기사를 끝낸다.";

/** SDK 응답에서 필요한 것만. */
export interface PressAiResponse {
  content: unknown[];
  usage: unknown;
  stopReason: string | null;
}

/** 요청 1번의 기록 — 달 문서에 더한다. */
export interface PressUsageRecord {
  usd: number;
  searches: number;
  inputTokens: number;
  outputTokens: number;
  overLongContext: boolean;
  unknown: boolean;
}

export interface PressDeps {
  now: () => number;
  limitUsd: number;
  newSlug: (dayKst: string) => string;
  /** 표지 만들기 — 새로 만들었으면 true, 이미 있으면 false. */
  claimRun: (runId: string) => Promise<boolean>;
  /** 분야의 카테고리 문서가 공개(live)인가 — 없으면 false. */
  isCategoryLive: (category: ArticleCategory) => Promise<boolean>;
  monthSpentUsd: (monthId: string) => Promise<number>;
  addUsage: (monthId: string, rec: PressUsageRecord) => Promise<void>;
  /**
   * AI 1번. priorContent = 앞 응답의 content(pause_turn 이어 부르기 · 되묻기 한 번 더).
   * followUp 이 있으면 priorContent 뒤에 사용자 말 한 줄을 더한다.
   */
  request: (args: { prompt: string; maxUses: number; priorContent?: unknown[]; followUp?: string }) => Promise<PressAiResponse>;
  saveDraft: (doc: Omit<ArticleDoc, "createdAt">) => Promise<void>;
  /** 4층 TIOZ 편집 방침 줄 전체(config/newsPolicy) — 외신 · 전체 줄만 고르는 일은 지시문 조립이 한다. */
  loadPolicyLines: () => Promise<NewsPolicyLine[]>;
  /** NEWS-15 가 — 이름 사전(외신 이름표의 한글이 비었을 때 채운다). 없거나 실패하면 그대로. */
  loadDictionary?: () => Promise<DictRow[]>;
  logInfo: (m: string, data?: Record<string, unknown>) => void;
  logError: (m: string, e?: unknown) => void;
}

/** deferred = 하루 자동 초안 한도의 문이 닫혀 만들지 않음(대기 줄에 적힘 · NEWS-4 PR 4a). */
export type PressOutcome = "created" | "skipped_exists" | "limit" | "error" | "deferred" | "not_live";

/** 초안 1건 결과 — 만들었으면 slug(뉴스데스크가 바로 그 초안을 연다). */
export interface PressResult {
  outcome: PressOutcome;
  slug?: string;
}

export interface PressRewrite {
  of: string;
  count: number;
  note: string;
  oldTitle: string;
  oldText: string;
  oldSources: ArticleSource[];
}

const kstDayFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
const kstStampFmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * 켜고 끄는 한 곳(LAB-FIX-6 `entryWebSearchEnabled` 와 같은 모양).
 * 실서비스: 켬 · `PRESS_DRAFTS=off` 면 끔.
 * 시험 서버(에뮬레이터): 가짜 AI 주소(로컬 ANTHROPIC_BASE_URL)일 때만 켬 — 진짜 AI 를 부르지 않는다.
 */
export function pressDraftsEnabled(env: Readonly<Record<string, string | undefined>>): boolean {
  if ((env.PRESS_DRAFTS ?? "").trim().toLowerCase() === "off") return false;
  if (env.FUNCTIONS_EMULATOR === "true") {
    return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(env.ANTHROPIC_BASE_URL ?? "");
  }
  return true;
}

/**
 * 분야 하나의 초안. 크론은 claim 을 켠다. 뉴스데스크 손 생성 · 다시 쓰기(PR 2-1)는 claim 없이 — 같은 날 있어도 만든다
 * (한도는 같이 셈). label = 지시문 "분야:" 글자(새 분야는 카테고리 이름 · 없으면 pressCategoryLabel).
 */
export async function generatePressDraft(
  category: ArticleCategory,
  deps: PressDeps,
  /** topic = 원장 D-153 주제 한 줄(손 생성 · 그 초안의 다시 쓰기) — 지시문과 초안 근거 칸에. */
  opts: { claim?: boolean; rewrite?: PressRewrite; label?: string; gate?: AutoGate; topic?: string } = {},
): Promise<PressResult> {
  const now = deps.now();
  const day = kstDayFmt.format(new Date(now));
  const month = pressMonthDocId(now);

  // ⓪ 공개 전 분야(크론 · 대기 줄) — 표지도 만들지 않아 공개한 뒤 다시 돌면 만든다.
  if (opts.claim && !(await deps.isCategoryLive(category))) {
    deps.logInfo(`press: ${category} — category not live, skip`, { day });
    return { outcome: "not_live" };
  }

  // ① 한도 — 호출 전에.
  if (decidePressCall(await deps.monthSpentUsd(month), deps.limitUsd).status === "limit_reached") {
    deps.logInfo(`press: ${category} — monthly limit reached, no AI call`, { month, limitUsd: deps.limitUsd });
    return { outcome: "limit" };
  }

  // ② 그날 표지(크론만).
  if (opts.claim && !(await deps.claimRun(`${day}_${category}`))) {
    deps.logInfo(`press: ${category} — draft already made today, skip`, { day });
    return { outcome: "skipped_exists" };
  }

  // ②-1 하루 자동 초안 한도의 문(크론 · 대기 줄만 넘긴다 — 손 생성 · 다시 쓰기는 세지 않는다).
  if (opts.gate && !(await opts.gate({ kind: "press", category }))) {
    deps.logInfo(`press: ${category} — daily auto-draft limit, deferred`, { day });
    return { outcome: "deferred" };
  }

  const prompt = buildPressPrompt({
    category,
    categoryLabel: opts.label,
    todayKst: day,
    topic: opts.topic,
    policyLines: await deps.loadPolicyLines(),
    rewrite: opts.rewrite
      ? { oldTitle: opts.rewrite.oldTitle, oldText: opts.rewrite.oldText, oldSources: opts.rewrite.oldSources, note: opts.rewrite.note }
      : undefined,
  });

  // ③ AI — 요청마다 사용량 기록.
  const content: unknown[] = [];
  let searches = 0;
  let usd = 0;
  let stopReason: string | null = null;
  const ask = async (args: { maxUses: number; priorContent?: unknown[]; followUp?: string }): Promise<PressAiResponse> => {
    const resp = await deps.request({ prompt, ...args });
    const usage = usageOf(resp.usage);
    const cost = pressRequestCost(usage);
    const rec: PressUsageRecord = {
      usd: cost.usd,
      searches: usage?.searches ?? PRESS_MAX_SEARCHES,
      inputTokens: usage?.inputTokens ?? 0,
      outputTokens: usage?.outputTokens ?? 0,
      overLongContext: cost.overLongContext,
      unknown: cost.unknown,
    };
    await deps.addUsage(month, rec);
    if (rec.overLongContext) deps.logError(`press: ${category} — request over 100K input tokens (5x price)`, rec);
    searches += rec.searches;
    usd += rec.usd;
    stopReason = resp.stopReason;
    return resp;
  };
  try {
    for (let i = 0; i < MAX_REQUESTS; i++) {
      const resp = await ask({ maxUses: PRESS_MAX_SEARCHES - searches, priorContent: i > 0 ? [...content] : undefined });
      content.push(...resp.content);
      if (stopReason !== "pause_turn" || searches >= PRESS_MAX_SEARCHES) break;
    }
  } catch (e) {
    deps.logError(`press: ${category} — AI call failed`, e);
    return { outcome: "error" };
  }

  // ④ 읽기.
  try {
    if (stopReason === "max_tokens") throw new PressReplyError("reply truncated (max_tokens)");
    if (stopReason === "pause_turn") throw new PressReplyError("reply still paused after search cap");
    let parsed: ParsedPressReply;
    let allContent = content;
    try {
      parsed = parsePressReply(replyText(content));
    } catch (first) {
      // 기사 대신 물었다 — 같은 대화에 한 번만 더. 도구는 0 을 받지 않아 1(최소).
      deps.logInfo(`press: ${category} — no article in reply, one follow-up`, { reason: String(first), reply: replyText(content).slice(0, 300) });
      let again: PressAiResponse;
      try {
        again = await ask({ maxUses: 1, priorContent: [...content], followUp: PRESS_FOLLOW_UP });
      } catch (e) {
        deps.logError(`press: ${category} — AI call failed (follow-up)`, e);
        return { outcome: "error" };
      }
      if (stopReason === "max_tokens") throw new PressReplyError("reply truncated (max_tokens) after follow-up");
      try {
        parsed = parsePressReply(replyText(again.content));
      } catch (second) {
        // 그날 그 분야는 초안 없이 넘어가고 이유만 기록(대표 2026-12-03). 크론 표지는 남아 그날 다시 돌지 않는다.
        deps.logError(`press: ${category} — no article after follow-up, no draft`, {
          reason: String(second),
          reply: replyText(again.content).slice(0, 300),
        });
        return { outcome: "error" };
      }
      allContent = [...content, ...again.content];
    }
    const sources = filterSources(parsed.sources, collectSearchResults(allContent), day);
    if (sources.length === 0) throw new PressReplyError("no source from the actual search results");

    // ⑤ 저장 — 초안만.
    const draft = buildLocalizedArticleDraft({
      slug: deps.newSlug(day),
      template: "column",
      origin: "cron_press",
      sourceLang: "ko",
      title: parsed.title,
      subhead: parsed.subhead,
      body: parsed.body,
      evidence: {
        asOf: `${kstStampFmt.format(new Date(now))} KST`,
        stats: [
          { label: "웹 검색", value: String(searches) },
          { label: "비용(USD)", value: usd.toFixed(4) },
          ...(opts.topic?.trim() ? [{ label: PRESS_TOPIC_EVIDENCE_LABEL, value: opts.topic.trim() }] : []),
        ],
      },
      press: {
        category,
        sources,
        photoKeyword: parsed.photoKeyword,
        names: await pressNames(parsed.names, deps),
        rewriteCount: opts.rewrite?.count ?? 0,
        ...(opts.rewrite ? { rewriteOf: opts.rewrite.of, rewriteNote: opts.rewrite.note } : {}),
        ...(opts.rewrite && parsed.rewriteReply ? { rewriteReply: parsed.rewriteReply } : {}),
      },
    });
    await deps.saveDraft(draft);
    deps.logInfo(`press: ${category} — draft ${draft.slug}`, { searches, usd, sources: sources.length });
    return { outcome: "created", slug: draft.slug };
  } catch (e) {
    deps.logError(`press: ${category} — reply rejected, nothing saved`, e);
    return { outcome: "error" };
  }
}

/** 06:40 크론 한 번 — 분야마다 1건. */
export async function runDailyPress(deps: PressDeps, gate?: AutoGate): Promise<Record<ArticleCategory, PressOutcome>> {
  const out = {} as Record<ArticleCategory, PressOutcome>;
  for (const c of PRESS_CATEGORIES) {
    try {
      out[c] = (await generatePressDraft(c, deps, { claim: true, gate })).outcome;
    } catch (e) {
      deps.logError(`press: ${c} — unexpected failure`, e);
      out[c] = "error";
    }
  }
  return out;
}

/** 외신 이름표 — 한글이 없는 이름만 사전의 한글로(노랑 · 번역이 본다). */
async function pressNames<T extends { ko: string; en: string }>(names: T[] | undefined, deps: Pick<PressDeps, "loadDictionary" | "logError">): Promise<T[] | undefined> {
  if (!names || names.length === 0 || !deps.loadDictionary) return names;
  try {
    return fillKoFromDictionary(names, await deps.loadDictionary());
  } catch (e) {
    deps.logError("press: name dictionary failed — keeping the names as read", e);
    return names;
  }
}
