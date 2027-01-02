/**
 * newsRewriteCore — [다시 쓰기]를 외신이 아닌 초안에도 (NEWS-8 PR 2 ⑤ · 원장 D-162 · D-137 보충). 주입식 deps · Firestore · SDK 무의존.
 *
 *   개막 · 차트 · 주간 차트 · 이슈 · 사설 · 기획 초안 — 외신은 지금 그대로 rewritePressDraft(웹 검색 · 한 달 한도).
 *   움직임은 외신과 같다: 한 초안에 2번(PRESS_REWRITE_MAX) · 새 초안이 생기고 옛 초안은 보관함 · 고칠 점(1~300자)을 TIO 가 받아
 *   다시 쓰고 TIO 답(rewriteReply)을 새 초안에 남긴다. 재료 = 그 초안의 draftSeed(없는 옛 초안은 근거 스냅샷 줄) + 지금 한국어 글.
 *   웹 검색은 하지 않는다. 지식 층 · 그 종류 스킬 · 생성 뒤 검사(checkPatchFor)는 [템플릿 다시 적용]과 같다.
 *   대표가 넣은 인포그래픽 · 요약 띠(keepDeskFigures) · 사진(copyPhoto)은 새 초안에 남긴다.
 *   하루 자동 초안 10건에는 세지 않는다(대표가 직접 누른 것). 콜러블 어댑터 = functions/src/newsRewrite.ts.
 */
import { PRESS_REWRITE_MAX, buildLocalizedArticleDraft, type ArticleDoc, type ArticleTemplate, type ArticleOrigin, type Evidence, type LocalizedBlocks } from "../_news/articleDoc";
import { keepDeskFigures } from "../_news/deskKeep";
import { carryBodyUploads } from "./pressPhotoCore";
import { checkPatchFor } from "./newsCheckState";
import { parseNewsDraftReply } from "./newsDraftAssembly";
import { addKoNames, kindOf, koBlocksText, materialOf } from "./newsReapplyCore";
import { REWRITE_NOTE_MAX } from "./pressDeskCore";
import { REWRITE_REPLY_MAX } from "./pressReply";
import { buildTioPrompt, type NewsKind, type NewsPolicyLine } from "./tioKnowledge";
import { koOnly } from "../_news/translateOnPublish";
import { koTableFromDoc, koTableLines, koreanNamesIn, type KoTable } from "./newsKoTable";

export type NewsRewriteErrorCode = "not-found" | "not-draft" | "use-press" | "rewrite-limit" | "bad-note";

export class NewsRewriteError extends Error {
  constructor(public readonly code: NewsRewriteErrorCode) {
    super(code);
    this.name = "NewsRewriteError";
  }
}

type Doc = Record<string, unknown>;

/** 판단 — 거절이면 NewsRewriteError(AI 0). count = 새 초안이 몇 번째 다시 쓰기인지(1~2). */
export function planNewsRewrite(article: Doc | null, note: unknown): { kind: NewsKind; count: number; note: string } {
  if (!article) throw new NewsRewriteError("not-found");
  if (article.status !== "draft") throw new NewsRewriteError("not-draft");
  if (article.origin === "cron_press") throw new NewsRewriteError("use-press");
  const done = typeof article.rewriteCount === "number" ? article.rewriteCount : 0;
  if (done >= PRESS_REWRITE_MAX) throw new NewsRewriteError("rewrite-limit");
  const n = typeof note === "string" ? note.trim() : "";
  if (!n || n.length > REWRITE_NOTE_MAX) throw new NewsRewriteError("bad-note");
  return { kind: kindOf(article), count: done + 1, note: n };
}

export function buildNewsRewritePrompt(args: { kind: NewsKind; article: Doc; note: string; policyLines: readonly NewsPolicyLine[]; personEntries?: boolean }): string {
  const a = args.article;
  const task = [
    "[다시 쓰기] 발행인이 아래 \"고칠 점\"을 적었다. 지금 초안을 같은 재료로, 고칠 점을 반영해 출력 모양의 흐름(리드 훅 → 데이터 → 뒷받침 자료 → 킥 → 클로저)대로 한국어로 다시 쓴다.",
    "새 사실 · 새 숫자를 더하지 않는다 — 아래 재료와 지금 초안에 있는 것만 쓴다. 웹 검색을 하지 않는다.",
    "고칠 점이 재료에 없는 사실을 요구하면 지어내지 말고, 할 수 있는 만큼만 고친 뒤 하지 못한 것을 답에 적는다.",
    'JSON 맨 바깥에 "rewriteReply": string 칸을 더한다 — 고칠 점을 받아 무엇을 어떻게 고쳤는지 발행인에게 한국어 한두 문장으로 답한다(300자 안 · 하지 못한 것이 있으면 그것도 적는다).',
    "",
    `고칠 점: ${args.note}`,
  ].join("\n");
  const data = [
    materialOf(a, false),
    "",
    "지금 초안:",
    `제목: ${String((a.title as { ko?: unknown } | undefined)?.ko ?? "")}`,
    `부제: ${String((a.subhead as { ko?: unknown } | undefined)?.ko ?? "")}`,
    koBlocksText(a.body),
    ...koTableLines(koTableFromDoc(a)),
  ].join("\n");
  return buildTioPrompt({ kind: args.kind, task, policyLines: args.policyLines, data, personEntries: args.personEntries });
}

function replyOf(text: string): string | undefined {
  const m = text.match(/\{[\s\S]*\}/);
  try {
    const v = (JSON.parse(m ? m[0] : text) as { rewriteReply?: unknown }).rewriteReply;
    const t = typeof v === "string" ? v.trim().slice(0, REWRITE_REPLY_MAX) : "";
    return t || undefined;
  } catch {
    return undefined;
  }
}

export interface NewsRewriteDeps {
  getArticle: (slug: string) => Promise<Doc | null>;
  createMessage: (prompt: string) => Promise<string>;
  loadPolicyLines: () => Promise<NewsPolicyLine[]>;
  /** NEWS-15 — 이름표 · 크라운 카드 잠금(newsReapplyCore 와 같은 손). */
  koNames?: (article: Doc) => Promise<KoTable>;
  crownLocked?: () => Promise<boolean>;
  /** NEWS-16 — 기사에 이어진 대회의 엔트리가 사람인가. 없으면 아니다. */
  personEntries?: (article: Doc) => Promise<boolean>;
  newSlug: () => string;
  /**
   * 새 초안 쓰기 + 옛 초안 보관을 한 번에 — 어댑터는 한 트랜잭션에서 옛 초안이 아직 초안이고 rewriteCount 가 prevCount 그대로일
   * 때만 쓴다(그 사이 또 눌렀거나 발행했으면 NewsRewriteError — 상한 2번이 새지 않고 초안이 둘로 갈라지지 않는다).
   */
  commit: (doc: Doc, fromSlug: string, prevCount: number) => Promise<void>;
  /** 옛 초안의 사진(대표가 고르거나 직접 넣은 것)을 새 초안에 그대로 넘긴다. */
  copyPhoto: (fromSlug: string, toSlug: string) => Promise<void>;
  /**
   * NEWS-11 — 직접 넣은 본문 사진 파일 둘을 새 초안 자리(`news-photos/articles/{toSlug}/`)로 복사한다.
   * 두 기사가 한 파일을 같이 쓰지 않게(첫 사진과 같은 규칙) · 발행 전 검사의 "그 기사 자리" 조건도 지킨다.
   */
  copyUploadFiles?: (storagePath: string, toSlug: string) => Promise<{ url: string; thumbUrl: string; storagePath: string }>;
  logError: (message: string, err?: unknown) => void;
}

/** 다시 쓰기 한 번. AI 답 · 번역이 깨지면 던진다 — 새 초안도 생기지 않고 옛 초안 그대로. */
export async function rewriteNewsDraftCore(slug: string, note: unknown, deps: NewsRewriteDeps): Promise<{ outcome: "created"; slug: string }> {
  const raw = await deps.getArticle(slug);
  const article: Doc | null = raw ? { ...raw, slug } : null;
  const plan = planNewsRewrite(article, note);
  const a = await addKoNames(article!, deps);
  const personEntries = await deps.personEntries?.(a);
  let policyLines: NewsPolicyLine[] = [];
  try {
    policyLines = await deps.loadPolicyLines();
  } catch (e) {
    deps.logError("rewriteNewsDraft: news policy read failed — without policy lines", e);
  }
  const reply = await deps.createMessage(buildNewsRewritePrompt({ kind: plan.kind, article: a, note: plan.note, policyLines, personEntries }));
  const parsed = koreanNamesIn(parseNewsDraftReply(reply), koTableFromDoc(a).names);
  // 대표가 넣은 그림 · 요약 띠가 있으면 그것을 남기고(keepDeskFigures) AI 의 새 그림은 버린다 — 다시 적용과 같다.
  const oldBody = (a.body ?? { ko: [], en: [], es: [] }) as LocalizedBlocks;
  const keeps = (oldBody.ko ?? []).some((b) => b?.type === "infographic" || b?.type === "hero" || b?.type === "photo");
  const body = (keeps ? parsed.body.filter((b) => b.type !== "infographic") : parsed.body).filter((b) => b.type !== "stats" && b.type !== "matchups");
  // NEWS-10(원장 D-168) — 번역하지 않는다: 한국어 판만(영어 · 스페인어는 [발행] 때 한 번).
  const t = koOnly({ title: { ko: parsed.title, en: "", es: "" }, subhead: { ko: parsed.subhead, en: "", es: "" }, body: { ko: body, en: [], es: [] } });
  const newSlug = deps.newSlug();
  const draft = buildLocalizedArticleDraft({
    slug: newSlug,
    template: a.template as ArticleTemplate,
    origin: a.origin as ArticleOrigin,
    sourceLang: "ko",
    title: t.title,
    subhead: t.subhead,
    body: await carryBodyUploads(koOnly({ ...t, body: keepDeskFigures(oldBody, t.body as LocalizedBlocks) }).body, newSlug, deps.copyUploadFiles),
    evidence: a.evidence as Evidence,
    tournamentId: typeof a.tournamentId === "string" ? a.tournamentId : undefined,
  });
  const rewriteReply = replyOf(reply);
  const doc: Omit<ArticleDoc, "createdAt"> = {
    ...draft,
    ...(a.category !== undefined ? { category: a.category as ArticleDoc["category"] } : {}),
    ...(a.draftSeed !== undefined ? { draftSeed: a.draftSeed as ArticleDoc["draftSeed"] } : {}),
    rewriteCount: plan.count,
    rewriteOf: slug,
    rewriteNote: plan.note,
    ...(rewriteReply ? { rewriteReply } : {}),
  };
  await deps.commit({ ...doc, ...checkPatchFor(doc as unknown as Doc, undefined, { crownLocked: await deps.crownLocked?.(), personEntries }) }, slug, plan.count - 1);
  await deps.copyPhoto(slug, newSlug);
  return { outcome: "created", slug: newSlug };
}
