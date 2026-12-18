/**
 * newsRevisionCore — 발행된 기사의 글 · 그림 고친 판 (NEWS-7 ③ · 원장 D-133 남은 몫 · 대표 2026-12-14).
 *
 * 발행된 기사에서 [저장]을 누르면 제목 · 부제 · 본문(그림 · 요약 띠 포함)은 지면(`news/{slug}`)이 아니라 고친 판
 * (`news_revisions/{slug}`)에 적힌다 — 지면은 [다시 발행] 전까지 옛 판 그대로. 지면 글과 같아지면 고친 판의 글을 지운다.
 * 고친 판 글은 서버가 검사한다(onNewsRevisionCheck → revisionCheckStep) — 초안 저장 뒤와 같은 차례:
 * 그림 글자 번역(D-160) → 빨강(생성 뒤 검사) · 노랑(AI). 검사 칸은 고친 판 문서에 따로 적는다(지면 기사 칸은 지면 글 것).
 * [다시 발행](republishPlan)은 고친 판 글의 빨강 0 · 노랑 처리 끝일 때만 글과 검사 칸을 함께 지면으로 옮긴다.
 */
import { REVISION_CHECK_FIELDS, REVISION_TEXT_FIELDS, hasTextRevision, revisionSavePlan, revisionWorkDoc } from "../_news/articleRevision";
import { validateBlocks, type ArticleBlock } from "../_news/articleDoc";
import { BODY_PHOTO_MAX_PER_ARTICLE, INFOGRAPHIC_MAX_PER_ARTICLE, SUMMARY_BAND_MAX_PER_ARTICLE } from "../_news/infographic";
import { recheckPatch } from "./newsCheckState";
import { runProofCheck, type ProofRunDeps } from "./newsProofCore";
import { FIGURE_AUTO_FIELD, runFigureTranslate, type FigureTranslateDeps } from "./newsFigureTranslateCore";

export type RevisionErrorCode = "bad-request" | "not-found" | "not-published";
export class RevisionError extends Error {
  constructor(public readonly code: RevisionErrorCode) {
    super(code);
  }
}

type Doc = Record<string, unknown>;
type Lang = "ko" | "en" | "es";
const LANGS: Lang[] = ["ko", "en", "es"];
export interface RevisionText {
  title: Record<Lang, string>;
  subhead: Record<Lang, string>;
  body: Record<Lang, ArticleBlock[]>;
}

const isText = (v: unknown): v is Record<Lang, string> =>
  !!v && typeof v === "object" && LANGS.every((l) => typeof (v as Record<string, unknown>)[l] === "string");
const count = (bs: ArticleBlock[], t: string) => bs.filter((b) => b.type === t).length;

export function parseRevisionInput(data: unknown): { slug: string; text: RevisionText } {
  const d = (data ?? {}) as Doc;
  const slug = typeof d.slug === "string" ? d.slug.trim() : "";
  if (!slug || slug.includes("/")) throw new RevisionError("bad-request");
  if (!isText(d.title) || !isText(d.subhead) || !d.body || typeof d.body !== "object") throw new RevisionError("bad-request");
  const body = d.body as Record<string, unknown>;
  for (const l of LANGS) {
    const bs = body[l] as ArticleBlock[];
    if (!validateBlocks(bs).ok) throw new RevisionError("bad-request");
    if (
      count(bs, "infographic") > INFOGRAPHIC_MAX_PER_ARTICLE ||
      count(bs, "hero") > SUMMARY_BAND_MAX_PER_ARTICLE ||
      count(bs, "photo") > BODY_PHOTO_MAX_PER_ARTICLE // NEWS-11
    )
      throw new RevisionError("bad-request");
  }
  return {
    slug,
    text: {
      title: d.title as Record<Lang, string>,
      subhead: d.subhead as Record<Lang, string>,
      body: { ko: body.ko as ArticleBlock[], en: body.en as ArticleBlock[], es: body.es as ArticleBlock[] },
    },
  };
}

export interface RevisionStoreDeps {
  getArticle(slug: string): Promise<Doc | null>;
  /** 고친 판에 글 세 칸을 적는다(다른 칸 — 사진 · 검사 칸 — 은 그대로 · 검사는 저장 뒤 트리거가 다시). */
  setRevisionText(slug: string, text: RevisionText): Promise<void>;
  /** 고친 판의 글 · 검사 칸을 지운다 — 남은 칸이 없으면 문서도 지운다(사진 고친 판은 남긴다). */
  clearRevisionText(slug: string): Promise<void>;
}

export async function saveRevisionTextCore(input: { slug: string; text: RevisionText }, deps: RevisionStoreDeps): Promise<{ outcome: "saved" | "cleared" }> {
  const article = await deps.getArticle(input.slug);
  if (!article) throw new RevisionError("not-found");
  const plan = revisionSavePlan(article, input.text);
  if (plan.outcome === "not-published") throw new RevisionError("not-published");
  if (plan.outcome === "clear") {
    await deps.clearRevisionText(input.slug);
    return { outcome: "cleared" };
  }
  await deps.setRevisionText(input.slug, input.text);
  return { outcome: "saved" };
}

/** 고친 판에서 지울 칸 이름(글 · 검사). */
export const REVISION_TEXT_AND_CHECK_FIELDS: readonly string[] = [...REVISION_TEXT_FIELDS, ...REVISION_CHECK_FIELDS];

export type RevisionCheckStep = { kind: "translate" | "check"; patch: Doc } | null;

/**
 * 고친 판 저장 뒤 한 단계 — 그림 글자를 옮길 것이 있으면 먼저 옮긴 본문(translate · 그 쓰기가 다시 이 단계를 부른다),
 * 없으면 빨강 · 노랑 검사 칸(check). 쓸 것이 없으면 null. 지면 기사가 발행 상태가 아니면 null.
 */
export async function revisionCheckStep(
  article: Doc | null,
  revisionBefore: Doc | null,
  revisionAfter: Doc | null,
  deps: { figure: FigureTranslateDeps; proof: ProofRunDeps; missingPhotoIds?: (body: unknown) => Promise<Set<string>> },
): Promise<RevisionCheckStep> {
  if (!article || article.status !== "published" || !hasTextRevision(revisionAfter)) return null;
  const work = revisionWorkDoc(article, revisionAfter);
  const before = hasTextRevision(revisionBefore) ? revisionWorkDoc(article, revisionBefore) : article;
  const translated = await runFigureTranslate(before, work, deps.figure);
  if (translated) return { kind: "translate", patch: { body: translated.body, [FIGURE_AUTO_FIELD]: translated.figureAuto } };
  const red = recheckPatch(work, deps.missingPhotoIds ? await deps.missingPhotoIds(work.body) : undefined);
  let proof = null;
  try {
    proof = await runProofCheck(work, deps.proof);
  } catch {
    proof = null;
  }
  if (!red && !proof) return null;
  return { kind: "check", patch: { ...(red ?? {}), ...(proof ?? {}) } };
}
