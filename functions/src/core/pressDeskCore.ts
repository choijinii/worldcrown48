/**
 * pressDeskCore — 뉴스데스크가 부르는 외신 서버 기능의 판단 (PRESS-1 PR 2-1). 주입식 deps · Firestore 무의존.
 *
 *   손 생성(결정 F)  : 카테고리 데이터에서 공개 상태(live)인 분야만 · 그날 표지 없이(같은 날 있어도 만든다 · 한도는 같이 셈)
 *                      + 주제 한 줄(원장 D-153 · 결정 F 일부 바뀜 — 비면 분야 전체 · 근거 칸에 남기고 다시 쓰기가 이어 간다)
 *   다시 쓰기(3-8)  : 외신 초안만 · 2번까지 · 고칠 점 1~300자 · 새 초안이 생겼을 때만 옛 초안을 보관(archived)
 *   금액(3-9)       : 이번 달 쓴 금액(달러 · 소수 둘째 자리) · 한도 · 닿았는지
 * 콜러블 어댑터 = functions/src/pressDesk.ts. 오류 code 는 화면이 기존 오류 표시로 보인다(새 문구 없음).
 */
import { PRESS_REWRITE_MAX, PRESS_TOPIC_MAX, isValidArticleCategory, type ArticleCategory, type ArticleSource, type LocalizedBlocks } from "../_news/articleDoc";
import { keepDeskFigures } from "../_news/deskKeep";
import { koOnly } from "../_news/translateOnPublish";
import { carryBodyUploads } from "./pressPhotoCore";
import { generatePressDraft, type PressDeps, type PressResult, type PressRewrite } from "./pressDraftCore";
import { PRESS_TOPIC_EVIDENCE_LABEL, pressCategoryLabel } from "./pressPrompt";

export type PressDeskErrorCode = "category-not-live" | "not-found" | "not-press-draft" | "rewrite-limit" | "bad-note" | "bad-topic";

export class PressDeskError extends Error {
  constructor(public readonly code: PressDeskErrorCode) {
    super(code);
    this.name = "PressDeskError";
  }
}

/** 고칠 점 상한 — "한두 줄"(원래 지시서 3-8 승인 문구). */
export const REWRITE_NOTE_MAX = 300;

export { PRESS_TOPIC_MAX };

/**
 * 원장 D-153 — 손 생성의 "주제와 방향" 한 줄. 비워도 된다(→ 빈 글자 = 분야 전체).
 * 줄바꿈 · 겹친 빈칸은 한 칸으로. 글자가 아니거나 상한을 넘으면 bad-topic(AI 0).
 */
export function normalizePressTopic(raw: unknown): string {
  if (raw === undefined || raw === null) return "";
  if (typeof raw !== "string") throw new PressDeskError("bad-topic");
  const t = raw.replace(/\s+/g, " ").trim();
  if (t.length > PRESS_TOPIC_MAX) throw new PressDeskError("bad-topic");
  return t;
}

/** 옛 초안 근거 칸의 주제 줄(없으면 빈 글자). */
function topicOf(article: Record<string, unknown>): string {
  const stats = (article.evidence as { stats?: unknown } | null | undefined)?.stats;
  if (!Array.isArray(stats)) return "";
  const row = stats.find((s) => (s as { label?: unknown } | null)?.label === PRESS_TOPIC_EVIDENCE_LABEL) as { value?: unknown } | undefined;
  return typeof row?.value === "string" ? row.value.trim() : "";
}

/** 손 생성 분야 — 카테고리 문서(categories/{ID})가 live 일 때만. 기사 분야 칸 = id 소문자. */
export function resolveManualCategory(
  categoryId: unknown,
  doc: { status?: unknown; name?: { ko?: string; en?: string } | null } | null,
): { category: ArticleCategory; label: string } {
  const category = typeof categoryId === "string" ? categoryId.toLowerCase() : "";
  if (!doc || doc.status !== "live" || !isValidArticleCategory(category)) throw new PressDeskError("category-not-live");
  return { category, label: pressCategoryLabel(category, doc.name ?? null) };
}

function koBodyText(body: unknown): string {
  const ko = (body as { ko?: unknown } | null)?.ko;
  if (!Array.isArray(ko)) return "";
  return ko
    .map((b) => (b && typeof (b as { text?: unknown }).text === "string" ? (b as { text: string }).text : ""))
    .filter((t) => t.trim() !== "")
    .join("\n");
}

/** 다시 쓰기 판단 — 옛 초안 문서(news/{slug})와 고칠 점에서 generatePressDraft 의 rewrite 칸을 만든다. */
export function planRewrite(
  article: Record<string, unknown> | null,
  note: unknown,
): { category: ArticleCategory; rewrite: PressRewrite; topic?: string } {
  if (!article) throw new PressDeskError("not-found");
  if (article.origin !== "cron_press" || article.status !== "draft" || !isValidArticleCategory(article.category)) {
    throw new PressDeskError("not-press-draft");
  }
  const done = typeof article.rewriteCount === "number" ? article.rewriteCount : 0;
  if (done >= PRESS_REWRITE_MAX) throw new PressDeskError("rewrite-limit");
  const n = typeof note === "string" ? note.trim() : "";
  if (!n || n.length > REWRITE_NOTE_MAX) throw new PressDeskError("bad-note");
  const title = (article.title as { ko?: unknown } | null)?.ko;
  const topic = topicOf(article);
  return {
    ...(topic ? { topic } : {}),
    category: article.category,
    rewrite: {
      of: String(article.slug),
      count: done + 1,
      note: n,
      oldTitle: typeof title === "string" ? title : "",
      oldText: koBodyText(article.body),
      oldSources: Array.isArray(article.sources) ? (article.sources as ArticleSource[]) : [],
    },
  };
}

export interface RewriteDeps extends PressDeps {
  getArticle: (slug: string) => Promise<Record<string, unknown> | null>;
  /** 옛 초안 → archived(초안 → 보관 이동 · canTransition 허용). */
  archive: (slug: string) => Promise<void>;
  /** PRESS-1 PR 3 — 옛 초안의 사진(대표가 고르거나 직접 넣은 것)을 새 초안에 그대로 넘긴다. */
  copyPhoto: (fromSlug: string, toSlug: string) => Promise<void>;
  /** NEWS-11 — 직접 넣은 본문 사진 파일을 새 초안 자리로 복사(newsRewriteCore 와 같다). */
  copyUploadFiles?: (storagePath: string, toSlug: string) => Promise<{ url: string; thumbUrl: string; storagePath: string }>;
}

/** 다시 쓰기 한 번. 판단에서 거절되면 PressDeskError(AI 0). 새 초안이 생겼을 때만 옛 초안을 보관한다. */
export async function rewritePressDraftCore(slug: string, note: unknown, deps: RewriteDeps): Promise<PressResult> {
  const article = await deps.getArticle(slug);
  const { category, rewrite, topic } = planRewrite(article ? { slug, ...article } : null, note);
  // NEWS-5 — 옛 초안의 그림 · 요약 띠를 새 초안의 같은 자리로(저장 직전에 · lib/news/deskKeep).
  const oldBody = (article?.body ?? null) as LocalizedBlocks | null;
  const saveDraft: typeof deps.saveDraft = oldBody
    ? async (d) =>
        deps.saveDraft({
          ...d,
          // NEWS-10 — 남긴 그림 · 띠 · 사진도 한국어 판만(옛 초안의 영어 · 스페인어 조각을 새 초안에 싣지 않는다).
          body: await carryBodyUploads(koOnly({ title: d.title as never, subhead: d.subhead as never, body: keepDeskFigures(oldBody, d.body as LocalizedBlocks) }).body, String(d.slug), deps.copyUploadFiles),
        } as typeof d)
    : deps.saveDraft;
  const r = await generatePressDraft(category, { ...deps, saveDraft }, { rewrite, ...(topic ? { topic } : {}) });
  if (r.outcome === "created") {
    if (r.slug) await deps.copyPhoto(slug, r.slug);
    await deps.archive(slug);
  }
  return r;
}

/** 한 달 한도 알림 숫자(3-9) — 금액은 소수 둘째 자리. */
export function pressUsageView(
  month: string,
  spentUsd: number,
  limitUsd: number,
): { month: string; usd: number; limitUsd: number; limited: boolean } {
  return { month, usd: Math.round(spentUsd * 100) / 100, limitUsd, limited: spentUsd >= limitUsd };
}
