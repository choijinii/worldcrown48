/**
 * ENTER-FIX-1b (대표 실측 2026-12-29 · 남자 아티스트 대회) — 늦게 끝난 옛 불러오기가 새 불러오기를 덮지 않는다.
 *
 * 완주 카드 화면은 카드가 뜬 직후 판 상태를 한 번 더 읽는다(들어옴 모드 없음). 팬이 그 읽기가 끝나기 전에
 * 메뉴 → [입장하기]로 다시 들어오면, 새 화면의 불러오기(새 판 첫 매치)가 먼저 끝나고 옛 읽기(끝난 카드)가
 * 뒤에 끝나 스토어를 덮었다. 스토어에 쓰는 것은 **가장 나중에 시작한 불러오기 하나**뿐이어야 한다.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const pending: Array<{ reject: (e: unknown) => void; load: number }> = [];
let currentLoad = 0;

vi.mock("@/lib/firebase", () => ({ getDb: () => ({}) }));
vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  doc: () => ({}),
  collection: () => ({}),
  query: () => ({}),
  where: () => ({}),
  orderBy: () => ({}),
  getDoc: () => new Promise((_, reject) => pending.push({ reject, load: currentLoad })),
  getDocs: () => new Promise((_, reject) => pending.push({ reject, load: currentLoad })),
}));

import { useVoteStore } from "@/lib/arena/voteStore";

const flush = () => new Promise((r) => setTimeout(r, 0));
function failLoad(load: number) {
  for (const p of pending.filter((x) => x.load === load)) p.reject(new Error(`load ${load} failed`));
}

beforeEach(() => {
  pending.length = 0;
  useVoteStore.getState().reset();
});

describe("loadTournament · 가장 나중 불러오기만 쓴다 (ENTER-FIX-1b)", () => {
  it("먼저 시작한 불러오기가 나중에 끝나면 그 결과를 버린다", async () => {
    currentLoad = 1;
    const old = useVoteStore.getState().loadTournament("t1", "u1", false); // 카드 화면의 다시 읽기
    currentLoad = 2;
    const fresh = useVoteStore.getState().loadTournament("t1", "u1", false, { entry: "fresh" }); // 다시 들어옴
    await flush();

    failLoad(1); // 옛 읽기가 늦게 끝난다
    await old;
    expect(useVoteStore.getState().loading, "옛 읽기는 스토어를 건드리지 않는다").toBe(true);
    expect(useVoteStore.getState().error).toBeNull();

    failLoad(2); // 새 불러오기의 결과는 쓴다
    await fresh;
    expect(useVoteStore.getState().loading).toBe(false);
    expect(useVoteStore.getState().error).toBe("load-failed");
  });

  it("불러오기가 하나면 그대로 쓴다", async () => {
    currentLoad = 3;
    const only = useVoteStore.getState().loadTournament("t1", "u1", false);
    await flush();
    failLoad(3);
    await only;
    expect(useVoteStore.getState().error).toBe("load-failed");
  });
});
