/**
 * ENTER-FIX-1b (대표 실측 2026-12-29 · 남자 아티스트 대회) — 다시 들어올 때 앞 방문의 판을 스토어에 남기지 않는다.
 *
 * 아레나 스토어는 페이지를 떠나도 남는다(링크 · 메뉴 이동은 같은 문서). 앞 방문의 "끝난 판"이 남아 있으면
 * 화면이 그 판의 진행 문서를 구독하고, "판이 끝나는 순간 다시 읽기"가 들어옴 모드 없이 한 번 더 불러와
 * 새 판 첫 매치를 끝난 카드로 되돌린다. 들어옴 모드가 붙은 불러오기(= 이 화면의 첫 불러오기)는
 * 시작하자마자 앞 판(run · 선택 · 씨앗)을 비워야 한다.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/firebase", () => ({
  getDb: () => {
    throw new Error("no db in unit test");
  },
}));

import { useVoteStore } from "@/lib/arena/voteStore";
import type { ActiveRunState } from "@/lib/run/activeRun";

const staleRun: ActiveRunState = {
  screen: "complete",
  displayRunIndex: 7,
  nextRunIndex: 8,
  runsToday: 0,
  limit: 5,
  canPlayAgain: true,
  blockedReason: null,
};

beforeEach(() => {
  useVoteStore.getState().reset();
  useVoteStore.setState({
    run: staleRun,
    votes: [{ round: 1, matchId: "m", contestantId: "c1" }],
    seed: 42,
  });
});

describe("loadTournament · 들어옴 모드 (ENTER-FIX-1b)", () => {
  it("들어옴 모드가 있으면 불러오기를 시작하자마자 앞 방문의 판 · 선택 · 씨앗을 비운다", async () => {
    const p = useVoteStore.getState().loadTournament("t1", "u1", false, { entry: "fresh" });
    const s = useVoteStore.getState();
    expect(s.run).toBeNull();
    expect(s.votes).toEqual([]);
    expect(s.seed).toBe(0);
    expect(s.loading).toBe(true);
    await p;
  });

  it("새로고침(refresh) 들어옴도 같다 — 판은 서버에서 다시 정한다", async () => {
    const p = useVoteStore.getState().loadTournament("t1", "u1", false, { entry: "refresh" });
    expect(useVoteStore.getState().run).toBeNull();
    await p;
  });

  it("들어옴 모드 없는 다시 읽기(판이 끝난 뒤 · 선택 실패 뒤)는 지금 판을 그대로 둔다 — 화면이 깜빡이지 않게", async () => {
    const p = useVoteStore.getState().loadTournament("t1", "u1", false);
    expect(useVoteStore.getState().run).toEqual(staleRun);
    expect(useVoteStore.getState().seed).toBe(42);
    await p;
  });
});
