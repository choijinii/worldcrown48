/**
 * deskState — PRESS-1 PR 2-2 뉴스데스크 화면의 순수 판단(화면 부품은 이것만 부른다).
 *
 * publishGate — [발행] 문(#196 규칙 · NEWS-2 결정 J): 저장한 글 == 서버가 검사한 글(checkedText) · 경고 없음 · 저장 안 한 고침 없음일 때만 켜진다.
 *   저장 뒤 서버 재검사가 오기 전 = "checking"(화면 글자 "검사 중 …" · 대표 승인 12-02). 고침이 있으면 "dirty"가 이긴다.
 * filterQueue — 거름 단추 = 전체 + 뉴스 분류 7개(NEWS-4 결정 A · lib/news/newsSection.ts 의 sectionOf 하나로 계산).
 * formatQueueStamp — 카드 날짜 "11.27 12:44"(KST).
 * rewriteState — 다시 쓰기 {n}/2 · 2/2 이거나 이번 달 한도면 끔.
 * openWarnings — 아직 풀지 않은 경고(같은 경고 = 검사 종류 · 언어 · 자리 · 걸린 말).
 * openProofItems — 남은 노랑(D-126 · state "open"). republishState — [다시 발행] 끄기와 거절 이유 줄(D-133).
 */
import { PRESS_REWRITE_MAX, type ArticleCheckWarning, type ArticleStatus, type LocalizedBlocks, type LocalizedText } from "./articleDoc";
import type { ArticleProofItem, ArticleRecord } from "./articleRecord";
import { NEWS_SECTIONS, sectionOf, type NewsSection } from "./newsSection";
import type { NewsPolicyLine } from "./newsClient";

export interface DeskText {
  title: LocalizedText;
  subhead: LocalizedText;
  body: LocalizedBlocks;
}

export type PublishGate = "dirty" | "checking" | "blocked" | "ready" | "published";

type Obj = Record<string, unknown>;
/** 서버 sameValue(functions/src/core/newsCheckState.ts)와 같은 뜻 — 키 순서 무시 · undefined 칸 무시. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a as Obj).filter((k) => (a as Obj)[k] !== undefined);
    const kb = Object.keys(b as Obj).filter((k) => (b as Obj)[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => sameValue((a as Obj)[k], (b as Obj)[k]));
  }
  return false;
}

export function publishGate(p: {
  status: ArticleStatus;
  /** 서버에 저장된 글(구독으로 받은 기사). */
  text: DeskText;
  checkedText: DeskText | undefined;
  checkBlocked: boolean | undefined;
  /** 남은 노랑이 있는가 — NEWS-10(원장 D-168)부터 발행을 막지 않는다(받기만 하고 보지 않는다). */
  proofBlocked?: boolean;
  /** 편집기에 저장 안 한 고침이 있는가. */
  dirty: boolean;
}): PublishGate {
  if (p.status === "published") return "published";
  if (p.dirty) return "dirty";
  if (!p.checkedText) return "checking";
  const same =
    sameValue(p.text.title, p.checkedText.title) &&
    sameValue(p.text.subhead, p.checkedText.subhead) &&
    sameValue(p.text.body, p.checkedText.body);
  if (!same) return "checking";
  return p.checkBlocked ? "blocked" : "ready";
}

export type QueueFilter = "all" | NewsSection;
export const QUEUE_FILTERS: readonly QueueFilter[] = ["all", ...NEWS_SECTIONS] as const;

export function filterQueue(records: ArticleRecord[], f: QueueFilter): ArticleRecord[] {
  if (f === "all") return records;
  return records.filter((r) => sectionOf(r) === f);
}

/** 대기함 카드의 종류 글자 — 대기함 이름(newsdesk.section.*). 분류가 없는 옛 기사는 null. */
export function queueSectionLabelKey(r: { template?: string | null; origin?: string | null }): `newsdesk.section.${NewsSection}` | null {
  const s = sectionOf(r);
  return s ? `newsdesk.section.${s}` : null;
}

const KST_MS = 9 * 60 * 60 * 1000;
export function formatQueueStamp(ms: number | null): string {
  if (ms == null) return "";
  const d = new Date(ms + KST_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export function rewriteState(p: { rewriteCount: number; limited: boolean }): { n: number; disabled: boolean } {
  return { n: p.rewriteCount, disabled: p.limited || p.rewriteCount >= PRESS_REWRITE_MAX };
}

/**
 * 저장 응답(빈 단락을 버린 본문)을 편집기에 넣어도 되는가 — 보낸 뒤 다른 기사를 골랐거나 본문을 더 고쳤으면 넣지 않는다.
 */
export function acceptSaveResult(p: {
  sentSlug: string;
  currentSlug: string;
  sentBody: LocalizedBlocks;
  currentBody: LocalizedBlocks;
}): boolean {
  return p.sentSlug === p.currentSlug && sameValue(p.sentBody, p.currentBody);
}

/** 실패 알림 글 — 새 문구를 만들지 않고 서버가 준 이유(메시지 · details.code)를 그대로 보인다. */
export function errorToastText(e: unknown): string {
  const msg = typeof (e as { message?: unknown } | null)?.message === "string" ? (e as { message: string }).message : "";
  const d = (e as { details?: { code?: unknown } } | null)?.details;
  const code = typeof d?.code === "string" ? d.code : "";
  if (msg && code) return `${msg} (${code})`;
  return msg || code || String(e);
}

/**
 * 편집 방침 줄의 "쓸 기사 종류" 한 개 켜고 끄기 — 비면 kinds 칸을 없앤다(= 전체).
 * 이 화면이 보이지 않는 칸(group · enabled · 승인 문구가 없는 종류)은 그대로 둔다.
 */
export function togglePolicyKind(line: NewsPolicyLine, kind: string): NewsPolicyLine {
  const cur = line.kinds ?? [];
  const kinds = cur.includes(kind) ? cur.filter((k) => k !== kind) : [...cur, kind];
  const rest: NewsPolicyLine = { ...line };
  delete rest.kinds;
  return kinds.length === 0 ? rest : { ...rest, kinds };
}

const keyOf = (w: ArticleCheckWarning) => `${w.rule}|${w.lang}|${w.field}|${w.match}`;
export function openWarnings(r: Pick<ArticleRecord, "checkWarnings" | "clearedWarnings">): ArticleCheckWarning[] {
  const cleared = new Set((r.clearedWarnings ?? []).map(keyOf));
  return (r.checkWarnings ?? []).filter((w) => !cleared.has(keyOf(w)));
}

/** 남은 노랑(D-126) — [제안대로 고치기] · [그대로 두기]로 아직 처리하지 않은 줄. */
export function openProofItems(r: Pick<ArticleRecord, "proofItems">): ArticleProofItem[] {
  return (r.proofItems ?? []).filter((i) => i.state === "open");
}

/**
 * [다시 발행] (D-133 — 빨강 0 · 노랑 처리 끝일 때만).
 * disabled — 내보낼 고친 판이 없거나, 빨강 · 노랑이 남았다.
 * showReason — 고친 판이 기다리는데 막혔다(화면이 본 경고 · 또는 서버가 blocked 로 거절) → 이유 줄을 보인다.
 */
/**
 * NEWS-10(원장 D-168) — 번역본에서 빨강이 나와 발행을 멈췄는가: 영어 · 스페인어 판의 풀지 않은 빨강이 있다.
 * 저장 뒤 검사는 한국어 판만 보므로 이 빨강은 [발행] · [다시 발행] 때의 번역 검사에서만 생긴다.
 */
export function translationStopped(r: Pick<ArticleRecord, "checkWarnings" | "clearedWarnings">): boolean {
  return openWarnings(r).some((w) => w.lang !== "ko");
}

export function republishState(p: {
  record: Pick<ArticleRecord, "checkWarnings" | "clearedWarnings" | "proofItems">;
  /** 아직 지면에 나가지 않은 고친 판이 있는가. */
  pending: boolean;
  /** 방금 누른 [다시 발행]을 서버가 blocked 로 거절했는가. */
  serverBlocked: boolean;
}): { disabled: boolean; showReason: boolean } {
  // NEWS-10(원장 D-168) — 노랑은 막지 않는다. 빨강만.
  const locked = openWarnings(p.record).length > 0;
  return { disabled: !p.pending || locked, showReason: p.pending && (locked || p.serverBlocked) };
}
