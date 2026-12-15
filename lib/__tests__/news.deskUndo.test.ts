/**
 * NEWS-8 PR 1 — 편집기에서 −로 지운 조각(문단 · 인포그래픽 · 요약 띠)을 세 언어 같은 자리 · 내용 그대로 되돌린다.
 */
import { describe, expect, it } from "vitest";
import { pushUndo, removeWithUndo, restoreRemoved, removeLocked, isEditTarget, UNDO_MAX, type UndoEntry } from "../news/deskUndo";
import type { ArticleBlock, HeroBlock, LocalizedBlocks } from "../news/articleDoc";
import type { InfographicBlock } from "../news/infographic";

const FIG: InfographicBlock = { type: "infographic", chart: "bar", title: "점수", items: [{ label: "A", value: 812, highlight: true }, { label: "B", value: 640 }] };
const BAND: HeroBlock = { type: "hero", kicker: "CHART", title: "한 줄 제목", subtitle: "설명" };
const seq = (l: string): ArticleBlock[] => [
  { type: "lead", text: `L-${l}` },
  { type: "paragraph", text: `P1-${l}` },
  { ...FIG, title: `F-${l}` },
  { type: "paragraph", text: `P2-${l}` },
  { ...BAND, title: `B-${l}` },
  { type: "closer", text: `C-${l}` },
];
const body3 = (): LocalizedBlocks => ({ ko: seq("ko"), en: seq("en"), es: seq("es") });

describe("removeWithUndo · restoreRemoved", () => {
  it("글이 있는 문단을 지우면 세 언어에서 빠지고 되돌리면 제자리 · 내용 그대로", () => {
    const start = body3();
    const r = removeWithUndo(start, "ko", 1);
    expect(r.body.ko.map((b) => b.type)).toEqual(["lead", "infographic", "paragraph", "hero", "closer"]);
    expect(r.body.en).toHaveLength(5);
    expect(r.entry).not.toBeNull();
    expect(restoreRemoved(r.body, r.entry!)).toEqual(start);
  });

  it("문단 · 인포그래픽 · 요약 띠를 차례로 지우고 거꾸로 세 번 되돌리면 처음과 같다", () => {
    const start = body3();
    let stack: UndoEntry[] = [];
    let b = start;
    for (const i of [4, 2, 1]) {
      const r = removeWithUndo(b, "en", i);
      b = r.body;
      stack = pushUndo(stack, r.entry);
    }
    expect(b.ko.map((x) => x.type)).toEqual(["lead", "paragraph", "closer"]);
    while (stack.length) {
      b = restoreRemoved(b, stack[stack.length - 1]);
      stack = stack.slice(0, -1);
    }
    expect(b).toEqual(start);
  });

  it("지운 뒤 다른 문단을 고친 글은 되돌려도 남는다", () => {
    const r = removeWithUndo(body3(), "ko", 1);
    const edited: LocalizedBlocks = { ...r.body, ko: r.body.ko.map((b, i) => (i === 2 ? { type: "paragraph", text: "고친 글" } : b)) };
    const back = restoreRemoved(edited, r.entry!);
    expect(back.ko[1]).toEqual({ type: "paragraph", text: "P1-ko" });
    expect(back.ko[3]).toEqual({ type: "paragraph", text: "고친 글" });
  });

  it("세 언어 순서가 다르면 보는 판만 지우고 그 판만 되돌린다", () => {
    const start = { ...body3(), es: [] as ArticleBlock[] };
    const r = removeWithUndo(start, "ko", 1);
    expect(r.body.en).toHaveLength(6);
    expect(r.body.ko).toHaveLength(5);
    expect(restoreRemoved(r.body, r.entry!)).toEqual(start);
  });

  it("세 언어 모두 글자 없는 빈 문단이면 되돌리기 목록에 쌓지 않는다", () => {
    const start = body3();
    for (const l of ["ko", "en", "es"] as const) start[l][1] = { type: "paragraph", text: "  " };
    const r = removeWithUndo(start, "ko", 1);
    expect(r.body.ko).toHaveLength(5);
    expect(r.entry).toBeNull();
  });

  it("보는 판은 비었어도 다른 판에 글이 있으면 쌓는다", () => {
    const start = body3();
    start.ko[1] = { type: "paragraph", text: "" };
    expect(removeWithUndo(start, "ko", 1).entry).not.toBeNull();
  });

  it("지울 수 없는 조각(리드 · 클로저)은 그대로 · 쌓지 않음", () => {
    const start = body3();
    const r = removeWithUndo(start, "ko", 0);
    expect(r.body).toBe(start);
    expect(r.entry).toBeNull();
  });

  it("자리가 판 길이보다 크면 끝에 붙인다", () => {
    const r = removeWithUndo(body3(), "ko", 4);
    const shorter: LocalizedBlocks = { ko: r.body.ko.slice(0, 2), en: r.body.en, es: r.body.es };
    const back = restoreRemoved(shorter, r.entry!);
    expect(back.ko[2]).toEqual({ ...BAND, title: "B-ko" });
  });
});

describe("pushUndo", () => {
  it("null 은 쌓지 않고 · 상한을 넘으면 가장 오래된 것부터 버린다", () => {
    const e = (n: number): UndoEntry => ({ removed: { ko: { index: n, block: { type: "paragraph", text: String(n) } } } });
    let s: UndoEntry[] = [];
    s = pushUndo(s, null);
    expect(s).toHaveLength(0);
    for (let i = 0; i < UNDO_MAX + 3; i++) s = pushUndo(s, e(i));
    expect(s).toHaveLength(UNDO_MAX);
    expect(s[0].removed.ko?.index).toBe(3);
  });
});

describe("removeLocked — 고르기 줄 · 입력 칸이 열린 조각의 − 는 꺼진다", () => {
  it("그 조각에 무엇이든 열려 있으면 잠김 · 다른 조각은 열림", () => {
    expect(removeLocked({ kind: "menu", at: 2 }, 2)).toBe(true);
    expect(removeLocked({ kind: "new-figure", at: 2 }, 2)).toBe(true);
    expect(removeLocked({ kind: "new-band", at: 2 }, 2)).toBe(true);
    expect(removeLocked({ kind: "edit", at: 2 }, 2)).toBe(true);
    expect(removeLocked({ kind: "menu", at: 2 }, 3)).toBe(false);
    expect(removeLocked(null, 2)).toBe(false);
  });
});

describe("isEditTarget — ⌘/Ctrl+Z 는 글 칸 밖에서만", () => {
  it("textarea · input · 글 고치는 칸은 글 칸", () => {
    expect(isEditTarget({ tagName: "TEXTAREA" })).toBe(true);
    expect(isEditTarget({ tagName: "INPUT" })).toBe(true);
    expect(isEditTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isEditTarget({ tagName: "BUTTON" })).toBe(false);
    expect(isEditTarget(null)).toBe(false);
  });
});

// NEWS-8 ① 후속 — 대기함에서 다른 초안을 고를 때 저장하지 않은 고침이 있으면 브라우저 확인 창(대표 승인 2026-12-15).
import { needsLeaveConfirm } from "@/lib/news/deskUndo";
import { MESSAGES } from "@/lib/i18n/messages";

describe("needsLeaveConfirm", () => {
  it("고침이 있고 다른 초안을 고르면 묻는다", () => {
    expect(needsLeaveConfirm("a", "b", true)).toBe(true);
  });
  it("고침이 없으면 · 같은 초안을 다시 누르면 · 고른 칸을 비우면(버리기) 묻지 않는다", () => {
    expect(needsLeaveConfirm("a", "b", false)).toBe(false);
    expect(needsLeaveConfirm("a", "a", true)).toBe(false);
    expect(needsLeaveConfirm("a", null, true)).toBe(false);
    expect(needsLeaveConfirm(null, "b", true)).toBe(false);
  });
  it("확인 창 글 = 대표 승인 문구 세 언어 그대로", () => {
    expect(MESSAGES["newsdesk.leave.confirm"]).toEqual({
      ko: "저장하지 않은 고침이 있습니다. 다른 기사로 옮기면 사라집니다. 옮길까요?",
      en: "You have unsaved edits. They will be lost if you switch articles. Switch anyway?",
      es: "Tienes cambios sin guardar. Se perderán si cambias de artículo. ¿Cambiar de todos modos?",
    });
  });
});
