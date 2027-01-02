/**
 * newsDraftPipeline — the shared draft-generation orchestration used by the
 * callable, the two event triggers, and the weekly cron (ND-1 §3 #4·#6·#7).
 *
 * Injected-dep (createMessage) so it is node-env unit-tested with no network:
 *   1. Haiku draft (source language) → parseNewsDraftReply
 *   2. NEWS-10(원장 D-168) — 번역하지 않는다: 초안은 한국어만(영어 · 스페인어 칸은 빈 글).
 *      번역은 [발행] 때 publishNewsArticle 이 그 순간의 한국어로 한 번(translateArticleCore).
 *   3. buildLocalizedArticleDraft → a DRAFT (status:'draft' hard-coded)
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
  type LocalizedBlocks,
} from "../_news/articleDoc";
import { parseNewsDraftReply } from "./newsDraftAssembly";
import { checkPatchFor } from "./newsCheckState";
import { koreanNamesIn, withKoTable } from "./newsKoTable";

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
  /** NEWS-15 — 한글 이름을 확인하지 못한 엔트리(노랑이 본다). */
  koMissing?: string[];
  /** NEWS-15 — 이름을 바꾸지 않을 글(대회 제목). */
  keepText?: string[];
  /** NEWS-15 — 크라운 카드 언급 잠금(모르면 잠김). */
  crownLocked?: boolean;
  /** NEWS-16 — 엔트리가 사람인 대회의 기사. */
  personEntries?: boolean;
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
  const body = raw.body.filter((b) => b.type !== "stats" && b.type !== "matchups");
  // NEWS-15 가 — AI 가 영어 이름으로 썼으면 확인된 한글 이름으로 바로잡는다(지시문만으로는 지켜지지 않았다 · 초안 20270101-cfda57).
  const parsed = args.sourceLang === "ko" ? koreanNamesIn({ ...raw, body }, args.names ?? [], args.keepText) : { ...raw, body };

  // 2. NEWS-10 — 번역 없음. 원문 언어 판만 채운다(그 밖은 빈 글 · 빈 본문).
  const emptyText = { ko: "", en: "", es: "" };
  const translated = {
    title: { ...emptyText, [args.sourceLang]: parsed.title },
    subhead: { ...emptyText, [args.sourceLang]: parsed.subhead },
    body: { ko: [], en: [], es: [], [args.sourceLang]: parsed.body } as LocalizedBlocks,
  };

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
  // 4. NEWS-1 5층 생성 뒤 검사 — 한국어 판(빈 판은 검사할 것이 없다). 상태(draft)는 그대로.
  //    NEWS-2 결정 J — 검사한 글(checkedText)과 잠금(checkBlocked)도 함께 적는다: 경고가 남으면 발행 규칙이 막는다.
  const doc = withKoTable(
    { ...draft, ...(args.seed ? { draftSeed: args.seed } : {}) } as unknown as Record<string, unknown>,
    { names: args.names ?? [], koMissing: args.koMissing ?? [] },
  ) as unknown as typeof draft;
  return { ...doc, ...checkPatchFor(doc as unknown as Record<string, unknown>, undefined, { crownLocked: args.crownLocked, personEntries: args.personEntries }) };
}
