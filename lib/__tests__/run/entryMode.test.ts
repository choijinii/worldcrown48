/**
 * ENTER-FIX-1 — "다른 곳에서 다시 들어옴" / "방금 이 화면에서 끝냄 · 새로고침" 가르기.
 */
import { describe, expect, it } from "vitest";
import {
  advanceToNextRun,
  clearArenaUnmountNote,
  entryAction,
  isReloadOfThisPage,
  noteArenaUnmount,
  peekSamePageRemount,
} from "@/lib/run/entryMode";
import type { ActiveRunState } from "@/lib/run/activeRun";

const ARENA = "/arena/t1";

describe("isReloadOfThisPage — 완주 화면 새로고침만 참", () => {
  it("이 아레나 주소에서 새로고침한 첫 마운트 → 참", () => {
    expect(
      isReloadOfThisPage({ navType: "reload", documentPath: ARENA, currentPath: ARENA, firstArenaMount: true }),
    ).toBe(true);
  });
  it("다른 페이지(뉴스룸)를 새로고침한 뒤 메뉴로 들어옴 → 거짓", () => {
    expect(
      isReloadOfThisPage({ navType: "reload", documentPath: "/news", currentPath: ARENA, firstArenaMount: true }),
    ).toBe(false);
  });
  it("새로고침한 문서지만 이미 한 번 나갔다가 다시 마운트 → 거짓", () => {
    expect(
      isReloadOfThisPage({ navType: "reload", documentPath: ARENA, currentPath: ARENA, firstArenaMount: false }),
    ).toBe(false);
  });
  it("주소창으로 새로 열거나 링크로 온 문서 → 거짓", () => {
    expect(
      isReloadOfThisPage({ navType: "navigate", documentPath: ARENA, currentPath: ARENA, firstArenaMount: true }),
    ).toBe(false);
    expect(
      isReloadOfThisPage({ navType: "back_forward", documentPath: ARENA, currentPath: ARENA, firstArenaMount: true }),
    ).toBe(false);
  });
  it("알 수 없는 종류(옛 브라우저) → 거짓", () => {
    expect(
      isReloadOfThisPage({ navType: null, documentPath: ARENA, currentPath: ARENA, firstArenaMount: true }),
    ).toBe(false);
  });
  it("끝의 / 차이는 같은 주소로 본다", () => {
    expect(
      isReloadOfThisPage({ navType: "reload", documentPath: `${ARENA}/`, currentPath: ARENA, firstArenaMount: true }),
    ).toBe(true);
  });
});

describe("entryAction — resolveActiveRun 결과별 화면 결정", () => {
  it("다시 들어옴 + 완주 + 새 판 가능 → new_run", () => {
    expect(entryAction({ mode: "fresh", screen: "complete", canPlayAgain: true })).toBe("new_run");
  });
  it("새로고침 + 완주 → 카드 그대로", () => {
    expect(entryAction({ mode: "refresh", screen: "complete", canPlayAgain: true })).toBe("as_is");
  });
  it("모드 없음(판이 끝난 뒤 다시 읽기 · 선택 실패 뒤 다시 읽기 · 로그인 전환) → 그대로", () => {
    expect(entryAction({ mode: undefined, screen: "complete", canPlayAgain: true })).toBe("as_is");
  });
  it("다시 들어옴 + 완주 + 새 판 불가(5판 · 게스트 3판 · 마감) → 카드 + 꺼진 [다시 참여] 그대로", () => {
    expect(entryAction({ mode: "fresh", screen: "complete", canPlayAgain: false })).toBe("as_is");
  });
  it("하던 판 · 처음 · 막힌 화면은 건드리지 않는다", () => {
    for (const screen of ["play", "daily_limit", "guest_limit", "deadline_passed"] as const) {
      expect(entryAction({ mode: "fresh", screen, canPlayAgain: true })).toBe("as_is");
    }
  });
});

describe("advanceToNextRun — [다시 참여]와 같은 변환", () => {
  const run: ActiveRunState = {
    screen: "complete",
    displayRunIndex: 2,
    nextRunIndex: 3,
    runsToday: 2,
    limit: 5,
    canPlayAgain: true,
    blockedReason: null,
  };
  it("표시 회차를 다음 판으로 · 화면 play · [다시 참여] 끔", () => {
    expect(advanceToNextRun(run)).toEqual({
      ...run,
      displayRunIndex: 3,
      screen: "play",
      canPlayAgain: false,
    });
  });
  it("새 판 불가면 null", () => {
    expect(advanceToNextRun({ ...run, canPlayAgain: false })).toBeNull();
    expect(advanceToNextRun(null)).toBeNull();
  });
  it("판 수(runsToday)는 바꾸지 않는다 — 첫 선택 때 서버가 센다", () => {
    expect(advanceToNextRun(run)?.runsToday).toBe(2);
  });
});

// ENTER-FIX-1b 후속 — 언어를 바꾸면(?lang= 만 바뀜) 아레나 화면이 다시 마운트된다. 이것은 "다른 곳에서 다시
// 들어옴"이 아니다 — 완주 화면에서 언어를 바꿔도 카드가 그대로여야 한다(translate-crash ① 시험).
describe("같은 주소로 다시 마운트(언어 바꾸기) — 다시 들어옴이 아니다", () => {
  it("나갈 때 주소가 그대로(쿼리만 바뀜) → 다음 마운트는 같은 화면 다시 마운트", () => {
    clearArenaUnmountNote();
    noteArenaUnmount(ARENA, ARENA);
    expect(peekSamePageRemount(ARENA)).toBe(true);
  });
  it("메뉴로 다른 주소에 가며 나감 → 같은 대회로 돌아와도 다시 들어옴", () => {
    clearArenaUnmountNote();
    noteArenaUnmount(ARENA, "/arena");
    expect(peekSamePageRemount(ARENA)).toBe(false);
  });
  it("다른 대회 주소로 마운트 → 같은 화면 다시 마운트 아님", () => {
    clearArenaUnmountNote();
    noteArenaUnmount(ARENA, ARENA);
    expect(peekSamePageRemount("/arena/t2")).toBe(false);
  });
  it("끝 슬래시는 같게 본다", () => {
    clearArenaUnmountNote();
    noteArenaUnmount(ARENA, `${ARENA}/`);
    expect(peekSamePageRemount(ARENA)).toBe(true);
  });
  it("마운트가 쪽지를 지우면 그 뒤 마운트에는 남지 않는다", () => {
    noteArenaUnmount(ARENA, ARENA);
    clearArenaUnmountNote();
    expect(peekSamePageRemount(ARENA)).toBe(false);
  });
});
