/**
 * newsClient — the /admin/newsdesk + /news Firestore/callable data layer.
 *
 * Firestore I/O is glue (E2E-covered, per the voteStore/pitchStore precedent);
 * the pure pieces (schema · transitions · render selector) live in articleDoc.ts
 * / renderArticle.ts and are unit-tested. Writes here succeed only for the admin
 * (firestore.rules: news write = admin only) — the console is gated regardless.
 *
 * The publish/unpublish transitions are guarded client-side by canTransition
 * (defense-in-depth); the rules are the real boundary.
 */
"use client";

import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  setDoc,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { getDb, getFunctionsInstance } from "@/lib/firebase";
import {
  canTransition,
  buildSlug,
  emptyLocalizedText,
  emptyLocalizedBlocks,
  type ArticleStatus,
  type ArticleTemplate,
  type Lang,
  type LocalizedText,
  type LocalizedBlocks,
} from "./articleDoc";
import { toArticleRecord as toRecord, type ArticleRecord } from "./articleRecord";
import { dropEmptyParagraphs } from "./blockEdit";

export type { ArticleRecord };

/** Admin: live feed of ALL articles (any status), newest first. */
export function subscribeAllArticles(
  cb: (articles: ArticleRecord[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  const q = query(collection(getDb(), "news"), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => toRecord(d.id, d.data()))),
    (e) => onError?.(e),
  );
}

/** Public: live feed of PUBLISHED articles, newest published first. */
export function subscribePublishedArticles(
  cb: (articles: ArticleRecord[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  const q = query(
    collection(getDb(), "news"),
    where("status", "==", "published"),
    orderBy("publishedAt", "desc"),
  );
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => toRecord(d.id, d.data()))),
    (e) => onError?.(e),
  );
}

export async function getArticleBySlug(slug: string): Promise<ArticleRecord | null> {
  const snap = await getDoc(doc(getDb(), "news", slug));
  return snap.exists() ? toRecord(snap.id, snap.data()) : null;
}

/** draft → published (stamps publishedAt). Guarded by canTransition. */
export async function publishArticle(article: ArticleRecord): Promise<void> {
  if (!canTransition(article.status, "published")) {
    throw new Error(`cannot publish from ${article.status}`);
  }
  await updateDoc(doc(getDb(), "news", article.slug), {
    status: "published",
    publishedAt: serverTimestamp(),
  });
}

/** published → archived (내리기). */
export async function unpublishArticle(article: ArticleRecord): Promise<void> {
  if (!canTransition(article.status, "archived")) {
    throw new Error(`cannot archive from ${article.status}`);
  }
  await updateDoc(doc(getDb(), "news", article.slug), { status: "archived" });
}

/**
 * Save 3-language editor edits (title/subhead/body). Never touches status.
 * PRESS-1 PR 2-2(#196 규칙) — 채우지 않은 빈 단락은 저장 때 버린다. 저장한 본문을 돌려준다.
 */
export async function saveArticleFields(
  slug: string,
  fields: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks },
): Promise<LocalizedBlocks> {
  const body = dropEmptyParagraphs(fields.body);
  await updateDoc(doc(getDb(), "news", slug), {
    title: fields.title,
    subhead: fields.subhead,
    body,
  });
  return body;
}

// ── PRESS-1 PR 2-2 — 뉴스데스크 화면이 부르는 것 ─────────────────────────────

/** [버리기] · 카드 ✕ — 초안 → archived(지우지 않는다 · 묻지 않는다). */
export async function discardDraft(article: ArticleRecord): Promise<void> {
  if (article.status !== "draft" || !canTransition(article.status, "archived")) {
    throw new Error(`cannot discard from ${article.status}`);
  }
  await updateDoc(doc(getDb(), "news", article.slug), { status: "archived" });
}

export type PressOutcome = "created" | "skipped_exists" | "limit" | "error";
export interface PressResult {
  outcome: PressOutcome;
  slug?: string;
}

/** "외신 종합" 손 생성 — 분야 하나(categories 문서 id). */
export async function generatePressNow(categoryId: string): Promise<PressResult> {
  const c = httpsCallable<{ categoryId: string }, PressResult>(getFunctionsInstance(), "generatePressNow");
  return (await c({ categoryId })).data;
}

/** [다시 쓰기] — 새 초안이 생기면 서버가 옛 초안을 archived 로 돌린다. */
export async function rewritePressDraft(slug: string, note: string): Promise<PressResult> {
  const c = httpsCallable<{ slug: string; note: string }, PressResult>(getFunctionsInstance(), "rewritePressDraft");
  return (await c({ slug, note })).data;
}

export interface PressUsage {
  month: string;
  usd: number;
  limitUsd: number;
  limited: boolean;
}
export async function getPressUsage(): Promise<PressUsage> {
  const c = httpsCallable<Record<string, never>, PressUsage>(getFunctionsInstance(), "getPressUsage");
  return (await c({})).data;
}

/** [경고 풀기] — 재검사 중이면 failed-precondition details.code "check-pending". */
export async function clearNewsCheckWarnings(slug: string): Promise<void> {
  const c = httpsCallable<{ slug: string }, unknown>(getFunctionsInstance(), "clearNewsCheckWarnings");
  await c({ slug });
}

/** TIOZ 편집 방침 한 줄(functions/src/core/tioKnowledge.ts NewsPolicyLine 과 같은 모양). */
export interface NewsPolicyLine {
  text: string;
  reason: string;
  addedAt?: string;
  kinds?: string[];
  /** NEWS-3 결정 S — 이 화면은 보이지 않고 그대로 돌려보낸다(설정창 PR 4 몫). */
  group?: "principle" | "ban";
  enabled?: boolean;
}
type PolicyView = { lines: NewsPolicyLine[]; updatedAt: number | null };
export async function getNewsPolicy(): Promise<PolicyView> {
  const c = httpsCallable<Record<string, never>, PolicyView>(getFunctionsInstance(), "getNewsPolicy");
  return (await c({})).data;
}
export async function saveNewsPolicy(lines: NewsPolicyLine[]): Promise<NewsPolicyLine[]> {
  const c = httpsCallable<{ lines: NewsPolicyLine[] }, { lines: NewsPolicyLine[] }>(getFunctionsInstance(), "saveNewsPolicy");
  return (await c({ lines })).data.lines;
}

/** 서버 거절의 details.code(없으면 undefined). */
export function callableCode(err: unknown): string | undefined {
  const d = (err as { details?: { code?: unknown } } | null)?.details;
  return typeof d?.code === "string" ? d.code : undefined;
}

export interface GenerateDraftInput {
  template: ArticleTemplate;
  sourceLang?: Lang;
  topic?: string;
  tournamentId?: string;
}

/** Call the admin generateNewsDraft callable. Returns the new draft slug. */
export async function generateNewsDraft(
  input: GenerateDraftInput,
): Promise<string> {
  const callable = httpsCallable<GenerateDraftInput, { slug: string }>(
    getFunctionsInstance(),
    "generateNewsDraft",
  );
  const res = await callable(input);
  return res.data.slug;
}

/**
 * 백지 작성 — write an empty draft directly (manual_blank, no AI). The admin then
 * fills the editor. Uses a client-minted slug; a random token keeps it unguessable.
 */
export async function createBlankDraft(dateYYYYMMDD: string): Promise<string> {
  const token = Math.random().toString(36).slice(2, 8).padEnd(6, "0");
  const slug = buildSlug({ dateYYYYMMDD, token });
  const body = emptyLocalizedBlocks();
  body.ko = [{ type: "lead", text: "…" }];
  await setDoc(doc(getDb(), "news", slug), {
    slug,
    template: "column" as ArticleTemplate,
    status: "draft" as ArticleStatus,
    title: { ...emptyLocalizedText(), ko: "제목 없음" },
    subhead: emptyLocalizedText(),
    body,
    evidence: { asOf: "", stats: [] },
    origin: "manual_blank",
    tournamentId: null,
    publishedAt: null,
    createdAt: serverTimestamp(),
  });
  return slug;
}
