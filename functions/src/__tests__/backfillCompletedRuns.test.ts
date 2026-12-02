/**
 * LOCKER-1 PR B — 지난 완주 채우기 계획(순수). 저장(표지 · 맞추기 · earnedAt)은 tests/rules/run-count.store.test.ts.
 */
import { describe, expect, it } from "vitest";
import { countableUids, groupCompletedRuns, maskUid, summarize } from "../../scripts/backfill-completed-runs.lib.mjs";

describe("groupCompletedRuns", () => {
  it("완주한 판만 계정별로 · 칸이 빠진 문서는 뺀다", () => {
    const g = groupCompletedRuns([
      { id: "g1_t1", userId: "g1", tournamentId: "t1", complete: true },
      { id: "g1_t2_r2", userId: "g1", tournamentId: "t2", complete: true },
      { id: "g2_t1", userId: "g2", tournamentId: "t1", complete: false },
      { id: "x", userId: "", tournamentId: "t1", complete: true },
      { id: "y", userId: "g3", complete: true },
    ]);
    expect([...g.keys()]).toEqual(["g1"]);
    expect(g.get("g1")).toEqual([
      { progressId: "g1_t1", tournamentId: "t1" },
      { progressId: "g1_t2_r2", tournamentId: "t2" },
    ]);
  });
});

describe("countableUids — 익명 계정(옮겨지지 않은 게스트 판)은 세지 않는다", () => {
  it("로그인 수단이 있는 계정만 · 없는 계정 · 익명은 따로 센다", () => {
    const r = countableUids(
      ["g1", "anon1", "gone"],
      [
        { uid: "g1", providerData: [{ providerId: "google.com" }] },
        { uid: "anon1", providerData: [] },
      ],
    );
    expect(r).toEqual({ keep: ["g1"], skipped: { anonymous: 1, missing: 1 } });
  });
});

describe("summarize", () => {
  it("계정 수 · 판 수 · 배지 받을 계정 수", () => {
    expect(
      summarize([
        { newRuns: 120, total: 120, stamps: ["turquoise"] },
        { newRuns: 0, total: 3, stamps: [] },
        { newRuns: 1000, total: 1000, stamps: ["turquoise", "crimson"] },
      ]),
    ).toEqual({ accounts: 3, accountsWithNewRuns: 2, newRuns: 1120, totalRuns: 1123, turquoise: 2, crimson: 1 });
    expect(maskUid("abcdefgh")).toBe("abcd…");
  });
});
