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
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  setDoc,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { TEXT_HISTORY_MAX, TEXT_HISTORY_SUB, historyEntryFrom, type HistoryEntry } from "./textHistory";
import { ref, uploadBytes } from "firebase/storage";
import { getAuthInstance, getDb, getFunctionsInstance, getStorageInstance } from "@/lib/firebase";
import {
  canTransition,
  buildSlug,
  emptyLocalizedText,
  emptyLocalizedBlocks,
  type ArticleBlock,
  type ArticlePhoto,
  type ArticleStatus,
  type PhotoPlacement,
  type ArticleTemplate,
  type Lang,
  type LocalizedText,
  type LocalizedBlocks,
} from "./articleDoc";
import { toArticleRecord as toRecord, type ArticleRecord } from "./articleRecord";
import type { PhotoFolder } from "./articlePhoto";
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

/** NEWS-10(원장 D-168) — [발행] 콜러블의 결과. */
export type PublishOutcome = "published" | "blocked" | "translate-failed" | "changed" | "not-draft" | "not-found";

/**
 * 초안 · 내린 기사 → 발행. NEWS-10(원장 D-168): 서버 콜러블 publishNewsArticle 한 번 — 한국어가 마지막 번역 뒤 바뀌었으면
 * 영어 · 스페인어로 번역 → 세 판 빨강 검사 → 빨강 0 이면 발행(blocked = 번역본에서 빨강 · 번역은 저장됨).
 * 브라우저가 상태를 직접 바꾸는 길은 규칙이 닫았다.
 */
export async function publishArticle(article: ArticleRecord): Promise<PublishOutcome> {
  if (!canTransition(article.status, "published")) {
    throw new Error(`cannot publish from ${article.status}`);
  }
  const c = httpsCallable<{ slug: string }, { outcome: PublishOutcome }>(getFunctionsInstance(), "publishNewsArticle");
  return (await c({ slug: article.slug })).data.outcome;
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

// ── NEWS-7 ③ — 발행된 기사의 글 · 그림 고친 판(원장 D-133 남은 몫) ───────────────────────

/** 발행된 기사의 고친 판(관리자만 읽기 · 없으면 null). */
export function subscribeArticleRevision(
  slug: string,
  cb: (revision: Record<string, unknown> | null) => void,
  onError?: (e: unknown) => void,
): () => void {
  return onSnapshot(
    doc(getDb(), "news_revisions", slug),
    (snap) => cb(snap.exists() ? (snap.data() as Record<string, unknown>) : null),
    (e) => onError?.(e),
  );
}

/**
 * 발행된 기사의 [저장] — 지면은 그대로 두고 고친 판에(서버 saveArticleRevision · 지면 글과 같아지면 고친 판의 글을 지운다).
 * 채우지 않은 빈 단락은 버린다(초안 저장과 같다). 저장한 본문을 돌려준다.
 */
export async function saveArticleRevision(
  slug: string,
  fields: { title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks },
): Promise<LocalizedBlocks> {
  const body = dropEmptyParagraphs(fields.body);
  const c = httpsCallable<{ slug: string; title: LocalizedText; subhead: LocalizedText; body: LocalizedBlocks }, { outcome: "saved" | "cleared" }>(
    getFunctionsInstance(),
    "saveArticleRevision",
  );
  await c({ slug, title: fields.title, subhead: fields.subhead, body });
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

/** [다시 쓰기] — 새 초안이 생기면 서버가 옛 초안을 archived 로 돌린다. */
/**
 * [외신 종합] 손 생성 — 분야 하나(categories 문서 id) + 주제와 방향 한 줄(원장 D-153 · 비우면 분야 전체).
 * 주제가 비면 분야만 보낸다(서버는 지금처럼 분야 전체를 찾는다).
 */
export async function generatePressNow(categoryId: string, topic = ""): Promise<PressResult> {
  const c = httpsCallable<{ categoryId: string; topic?: string }, PressResult>(getFunctionsInstance(), "generatePressNow");
  const t = topic.trim();
  return (await c(t ? { categoryId, topic: t } : { categoryId })).data;
}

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

// ── PRESS-1 PR 3 — 기사 사진 · 고친 판(판단과 저장은 서버 콜러블 · 화면은 부르기만 한다) ──────────────
export interface PhotoView {
  photo: ArticlePhoto | null;
  /** 아직 지면에 나가지 않은 고친 판이 있는가([다시 발행]을 켠다). */
  pending: boolean;
}
export interface PickerPhoto {
  photoId: string;
  /** 옛 서버 답에는 없다(그때는 모두 기사 분야). */
  category?: string;
  keyword: string;
  thumbUrl: string;
  author: string;
  licenseName: string;
}
/** [사진 고르기] 창이 받는 것 — folders · initialFolder 는 폴더 선택 칸(옛 서버 답에는 없다). */
export interface PhotoPickerData {
  photos: PickerPhoto[];
  folders?: PhotoFolder[];
  initialFolder?: { category: string; keyword: string } | null;
  currentPhotoId: string | null;
}
type PhotoReq = {
  slug: string;
  action: "ensure" | "pick" | "upload" | "place" | "credit";
  photoId?: string;
  uploadPath?: string;
  credit?: string;
  /** NEWS-9 — action "place" 의 사진 자리. (credit = 직접 넣기의 출처 · action "credit" 의 새 출처 글 — 대표 2026-12-21) */
  placement?: PhotoPlacement;
};

/** ensure(초안을 열 때) · pick([사진 고르기]) · upload([사진 직접 넣기]). 발행된 기사는 고친 판에 적힌다. */
export async function setPressPhoto(slug: string, action: PhotoReq["action"], extra: Omit<PhotoReq, "slug" | "action"> = {}): Promise<PhotoView> {
  const c = httpsCallable<PhotoReq, PhotoView>(getFunctionsInstance(), "setPressPhoto");
  return (await c({ slug, action, ...extra })).data;
}

/**
 * NEWS-11 본문 사진(원장 D-167) — 넣을 사진 칸 값만 받는다(서버는 기사 문서를 쓰지 않는다).
 * pick = 폴더 사진 · upload = 임시 올림 → 그 기사 자리 사본(출처 필수 · 없으면 photo-credit-required).
 */
export async function makeBodyPhoto(
  slug: string,
  action: "pick" | "upload",
  opts: { photoId?: string; uploadPath?: string; credit?: string } = {},
): Promise<ArticlePhoto> {
  const c = httpsCallable<{ slug: string; action: "pick" | "upload"; photoId?: string; uploadPath?: string; credit?: string }, { photo: ArticlePhoto }>(
    getFunctionsInstance(),
    "makeBodyPhoto",
  );
  return (await c({ slug, action, ...opts })).data.photo;
}

/** [사진 고르기] 목록 — 모든 분야의 폴더 사진 · 폴더 목록 · 처음 여는 폴더(기사 키워드 폴더). */
export async function listPressPhotos(slug: string): Promise<PhotoPickerData> {
  const c = httpsCallable<{ slug: string }, PhotoPickerData>(getFunctionsInstance(), "listPressPhotos");
  return (await c({ slug })).data;
}

/** 편집기가 열 때 — 지금 보일 사진(고친 판 우선)과 고친 판이 있는지. */
export async function getArticleRevision(slug: string): Promise<PhotoView> {
  const c = httpsCallable<{ slug: string }, PhotoView>(getFunctionsInstance(), "getArticleRevision");
  return (await c({ slug })).data;
}

export type RepublishOutcome = "republished" | "nothing" | "blocked" | "translate-failed" | "changed";
/** [다시 발행] — 빨강 0 · 노랑 처리 끝이면 고친 판이 지면으로 나간다. */
export async function republishArticle(slug: string): Promise<{ outcome: RepublishOutcome; revisedAtMs?: number }> {
  const c = httpsCallable<{ slug: string }, { outcome: RepublishOutcome; revisedAtMs?: number }>(getFunctionsInstance(), "republishArticle");
  return (await c({ slug })).data;
}

/** [사진 직접 넣기] — 고른 파일을 임시 자리(`news-photos/uploads/{uid}/`)에 올리고 그 자리를 돌려준다. 복사본은 서버가 만든다. */
export async function uploadPressPhotoTemp(file: File): Promise<string> {
  const uid = getAuthInstance().currentUser?.uid;
  if (!uid) throw new Error("not signed in");
  const safe = file.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-60) || "photo";
  const path = `news-photos/uploads/${uid}/${Date.now()}-${safe}`;
  await uploadBytes(ref(getStorageInstance(), path), file, { contentType: file.type || "image/jpeg" });
  return path;
}

/** [경고 풀기] — 재검사 중이면 failed-precondition details.code "check-pending". */
export async function clearNewsCheckWarnings(slug: string): Promise<void> {
  const c = httpsCallable<{ slug: string }, unknown>(getFunctionsInstance(), "clearNewsCheckWarnings");
  await c({ slug });
}

/**
 * 노랑(D-126) 한 줄 처리 — fix = [제안대로 고치기](서버가 글에 바른 글을 넣고 다시 검사) · keep = [그대로 두기].
 * 거절 details.code: already-resolved · text-changed(글이 바뀌어 원래 글이 없음) · not-found.
 */
export async function resolveNewsProof(slug: string, itemId: string, action: "fix" | "keep"): Promise<void> {
  const c = httpsCallable<{ slug: string; itemId: string; action: "fix" | "keep" }, unknown>(getFunctionsInstance(), "resolveNewsProof");
  await c({ slug, itemId, action });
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

// ── NEWS-4 PR 4b — 문서 편집기가 부르는 것(판단과 저장은 서버 · 원장 D-137) ───────────────────────

/** 오늘 자동 초안 n / 한도(getNewsSettings 의 auto 칸). */
export interface AutoDraftStatus {
  max: number;
  day: string;
  count: number;
  waiting: number;
}
export async function getAutoDraftStatus(): Promise<AutoDraftStatus> {
  const c = httpsCallable<Record<string, never>, { auto: AutoDraftStatus }>(getFunctionsInstance(), "getNewsSettings");
  return (await c({})).data.auto;
}

/** NEWS-15 — 크라운 카드 언급 잠금 상태(getNewsSettings 의 crownLock 칸 · 보기만). */
export interface CrownLockStatus {
  locked: boolean;
  fans: number;
  tournaments: number;
  unlockedAt: number | null;
}
export async function getCrownLockStatus(): Promise<CrownLockStatus> {
  const c = httpsCallable<Record<string, never>, { crownLock: CrownLockStatus }>(getFunctionsInstance(), "getNewsSettings");
  return (await c({})).data.crownLock;
}

/** [템플릿 다시 적용] — 초안 한 건에 3번. 거절 details.code: not-found · not-draft · reapply-limit. */
/** NEWS-8 PR 2 ⑤ — [다시 쓰기] 외신이 아닌 초안(개막 · 차트 · 주간 차트 · 이슈 · 사설 · 기획) · 새 초안 slug. */
export async function rewriteNewsDraft(slug: string, note: string): Promise<{ outcome: "created"; slug: string }> {
  const c = httpsCallable<{ slug: string; note: string }, { outcome: "created"; slug: string }>(getFunctionsInstance(), "rewriteNewsDraft");
  return (await c({ slug, note })).data;
}

/** NEWS-8 PR 2 ③ — 저장 기록(최신이 위 · 최근 20번 · 관리자만 읽는다). */
export async function listTextHistory(slug: string): Promise<HistoryEntry<ArticleBlock>[]> {
  const snap = await getDocs(query(collection(getDb(), "news", slug, TEXT_HISTORY_SUB), orderBy("savedAtMs", "desc"), limit(TEXT_HISTORY_MAX)));
  return snap.docs.map((d) => historyEntryFrom(d.id, d.data()) as HistoryEntry<ArticleBlock>);
}

export async function reapplyNewsTemplate(slug: string): Promise<{ slug: string; count: number }> {
  const c = httpsCallable<{ slug: string }, { slug: string; count: number }>(getFunctionsInstance(), "reapplyNewsTemplate");
  return (await c({ slug })).data;
}
