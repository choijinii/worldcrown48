/**
 * newsDraftPipeline — the shared draft-generation orchestration used by the
 * callable, the two event triggers, and the weekly cron (ND-1 §3 #4·#6·#7).
 *
 * Injected-dep (createMessage) so it is node-env unit-tested with no network:
 *   1. Haiku draft (source language) → parseNewsDraftReply
 *   2. translate the source article into the other two languages (Option A,
 *      translateArticleCore — per-language, resilient fallback + logError)
 *   3. buildLocalizedArticleDraft → a 3-language DRAFT (status:'draft' hard-coded)
 *
 * The whole pipeline can only ever yield a draft — that is the code-level proof
 * behind "자동 발행 0건" (AC 1): no source (event/cron/callable) reaches published.
 */
import {
  buildLocalizedArticleDraft,
  type ArticleDoc,
  type ArticleOrigin,
  type ArticleTemplate,
  type DraftSeed,
  type Evidence,
  type Lang,
} from "../_news/articleDoc";
import { parseNewsDraftReply } from "./newsDraftAssembly";
import { translateArticleCore } from "./translateArticleCore";
import { checkPatchFor } from "./newsCheckState";

export interface AssembleDeps {
  createMessage: (prompt: string) => Promise<string>;
  logError?: (message: string, err: unknown) => void;
}

export interface AssembleArgs {
  slug: string;
  template: ArticleTemplate;
  origin: ArticleOrigin;
  sourceLang: Lang;
  /** The fully-built newsPrompts prompt (style guide + evidence + output spec). */
  prompt: string;
  evidence: Evidence;
  tournamentId?: string;
  /** 엔트리 이름 표(한글 → 공식 영어) — en·es 번역에 넘긴다(NAME-I18N-1 · 원장 D-61). */
  names?: { ko: string; en: string }[];
  /** NEWS-4 PR 4a — 처음 재료(그 종류 · 근거 글). 초안의 draftSeed 칸에 남아 [템플릿 다시 적용]이 같은 재료로 다시 쓴다. */
  seed?: DraftSeed;
}

export async function assembleLocalizedDraft(
  args: AssembleArgs,
  deps: AssembleDeps,
): Promise<Omit<ArticleDoc, "createdAt">> {
  // 1. Haiku draft in the source language.
  const reply = await deps.createMessage(args.prompt);
  const raw = parseNewsDraftReply(reply);
  // NEWS-3 결정 O(대표 2026-11-29) — 숫자 칸(stats) · VS 칸(matchups)은 새 초안에 넣지 않는다(지시문이 막고, 와도 여기서 뺀다).
  // 이미 발행된 옛 기사의 지면 보여 주기는 그대로(ArticleView).
  const parsed = { ...raw, body: raw.body.filter((b) => b.type !== "stats" && b.type !== "matchups") };

  // 2. Translate into the other two languages (source slot untouched).
  const translated = await translateArticleCore(
    {
      title: parsed.title,
      subhead: parsed.subhead,
      body: parsed.body,
      sourceLang: args.sourceLang,
      names: args.names,
    },
    { createMessage: deps.createMessage, logError: deps.logError },
  );

  // 3. Build the 3-language DRAFT. status is hard-coded to 'draft' inside.
  const draft = buildLocalizedArticleDraft({
    slug: args.slug,
    template: args.template,
    origin: args.origin,
    sourceLang: args.sourceLang,
    title: translated.title,
    subhead: translated.subhead,
    body: translated.body,
    evidence: args.evidence,
    tournamentId: args.tournamentId,
  });
  // 4. NEWS-1 5층 생성 뒤 검사 — 번역까지 끝난 3언어를 본다. 상태(draft)는 그대로.
  //    NEWS-2 결정 J — 검사한 글(checkedText)과 잠금(checkBlocked)도 함께 적는다: 경고가 남으면 발행 규칙이 막는다.
  return {
    ...draft,
    ...(args.seed ? { draftSeed: { ...args.seed, ...(args.names && args.names.length > 0 ? { names: args.names } : {}) } } : {}),
    ...checkPatchFor(draft as unknown as Record<string, unknown>),
  };
}
