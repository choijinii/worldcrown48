/**
 * NEWS-8 PR 1 — 뉴스데스크 편집기에서 −로 지운 조각 되돌리기 (지시서 §3 ① · ②).
 *
 *   removeWithUndo   − 와 같은 일(removeBlockAcrossLangs 규칙 그대로) + 언어마다 "몇 번 자리 · 무슨 조각"을 남긴다
 *   restoreRemoved   남긴 조각을 그 자리에 다시 끼운다(지운 뒤 다른 곳을 고친 글은 그대로 둔다)
 *   pushUndo         되돌리기 목록에 쌓는다(최신이 끝 · 상한 UNDO_MAX)
 *   removeLocked     고르기 줄 · 입력 칸이 열린 조각의 − 는 꺼 둔다
 *   isEditTarget     ⌘/Ctrl+Z 를 글 칸 안에서는 브라우저 글자 되돌리기에 맡긴다
 *
 * 저장 · 다른 기사 고르기 · 서버 글 다시 채움 때 목록은 편집기가 비운다(저장 뒤는 저장 기록 — PR 2).
 */
import type { ArticleBlock, Lang, LocalizedBlocks } from "./articleDoc";
import { removeBlockAcrossLangs } from "./deskInsert";

const LANG_LIST: Lang[] = ["ko", "en", "es"];

/** 저장하기 전까지 되돌릴 수 있는 지우기 수(넘으면 가장 오래된 것부터 버린다). */
export const UNDO_MAX = 50;

export interface UndoEntry {
  /** 언어마다 지운 자리와 조각(그 판에서 빠지지 않았으면 없음). */
  removed: Partial<Record<Lang, { index: number; block: ArticleBlock }>>;
}

const blank = (b: ArticleBlock) => b.type === "paragraph" && !b.text.trim();

export function removeWithUndo(body: LocalizedBlocks, lang: Lang, index: number): { body: LocalizedBlocks; entry: UndoEntry | null } {
  const next = removeBlockAcrossLangs(body, lang, index);
  if (next === body) return { body, entry: null };
  const removed: UndoEntry["removed"] = {};
  for (const l of LANG_LIST) {
    const before = body[l] ?? [];
    if ((next[l] ?? []).length < before.length && before[index]) removed[l] = { index, block: before[index] };
  }
  const blocks = Object.values(removed).map((r) => r!.block);
  // 글자가 하나도 없는 빈 문단만 지웠으면 되돌릴 것이 없다(안내도 띄우지 않는다 — 지시서 §3 ①).
  return { body: next, entry: blocks.length === 0 || blocks.every(blank) ? null : { removed } };
}

export function restoreRemoved(body: LocalizedBlocks, entry: UndoEntry): LocalizedBlocks {
  const out: LocalizedBlocks = { ...body };
  for (const l of LANG_LIST) {
    const r = entry.removed[l];
    if (!r) continue;
    const bs = [...(body[l] ?? [])];
    bs.splice(Math.min(r.index, bs.length), 0, r.block);
    out[l] = bs;
  }
  return out;
}

export function pushUndo(stack: readonly UndoEntry[], entry: UndoEntry | null): UndoEntry[] {
  if (!entry) return [...stack];
  const next = [...stack, entry];
  return next.length > UNDO_MAX ? next.slice(next.length - UNDO_MAX) : next;
}

export function removeLocked(open: { kind: string; at: number } | null, i: number): boolean {
  return open !== null && open.at === i;
}

export function isEditTarget(el: { tagName?: string; isContentEditable?: boolean } | null): boolean {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = (el.tagName ?? "").toUpperCase();
  return tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT";
}

/**
 * NEWS-8 ① 후속 — 대기함에서 다른 초안을 고를 때 브라우저 확인 창을 띄울지(대표 승인 2026-12-15 · 문구 newsdesk.leave.confirm).
 * 고침이 있고 · 지금 연 초안이 있고 · 다른 초안을 고를 때만. 비우기(버리기 뒤 null)는 묻지 않는다.
 */
export function needsLeaveConfirm(current: string | null, next: string | null, dirty: boolean): boolean {
  return dirty && current !== null && next !== null && next !== current;
}
