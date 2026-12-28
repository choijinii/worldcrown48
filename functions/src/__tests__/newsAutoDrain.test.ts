/**
 * NEWS-4 PR 4a(원장 D-137) — 대기 줄 크론(00:05 KST): 넘친 자동 초안을 다음 날 가치 순서대로 먼저 만든다.
 */
import { describe, expect, it } from "vitest";
import { drainAutoQueue, runQueued, type QueueRunners, type QueuedDoc } from "../core/newsAutoDrain";

const q = (kind: QueuedDoc["kind"], rest: Partial<QueuedDoc> = {}): QueuedDoc => ({ id: `${kind}_${rest.tournamentId ?? rest.category ?? rest.planningId ?? "all"}`, kind, ...rest });

function harness(queue: QueuedDoc[], outcomes: Record<string, "written" | "deferred" | "gone" | Error> = {}) {
  const ran: string[] = [];
  const removed: string[] = [];
  return {
    ran,
    removed,
    deps: {
      listQueue: async () => queue,
      remove: async (id: string) => {
        removed.push(id);
      },
      run: async (item: QueuedDoc) => {
        ran.push(item.id);
        const o = outcomes[item.id] ?? "written";
        if (o instanceof Error) throw o;
        return o;
      },
      logInfo: () => {},
      logError: () => {},
    },
  };
}

describe("drainAutoQueue", () => {
  it("가치 순서대로 만들고, 만든 것은 줄에서 지운다", async () => {
    const h = harness([q("feature", { planningId: "p1" }), q("streak", { tournamentId: "t2" }), q("result", { tournamentId: "t1" })]);
    const r = await drainAutoQueue(h.deps);
    expect(h.ran).toEqual(["result_t1", "streak_t2", "feature_p1"]);
    expect(h.removed).toEqual(["result_t1", "streak_t2", "feature_p1"]);
    expect(r).toEqual({ written: ["result_t1", "streak_t2", "feature_p1"], gone: [], left: 0 });
  });
  it("오늘 자리가 다 차면 거기서 멈추고 나머지는 줄에 남는다", async () => {
    const h = harness([q("result", { tournamentId: "t1" }), q("weekly"), q("open", { tournamentId: "t3" })], { weekly_all: "deferred" });
    const r = await drainAutoQueue(h.deps);
    expect(h.ran).toEqual(["result_t1", "weekly_all"]);
    expect(h.removed).toEqual(["result_t1"]);
    expect(r.left).toBe(2);
  });
  it("조건이 사라진 일은 줄에서 지우고 다음으로 간다", async () => {
    const h = harness([q("runaway", { tournamentId: "t1" }), q("open", { tournamentId: "t2" })], { runaway_t1: "gone" });
    const r = await drainAutoQueue(h.deps);
    expect(h.removed).toEqual(["open_t2", "runaway_t1"]);
    expect(r).toEqual({ written: ["open_t2"], gone: ["runaway_t1"], left: 0 });
  });
  it("하나가 실패해도 줄에 남기고 나머지를 계속한다", async () => {
    const h = harness([q("result", { tournamentId: "t1" }), q("open", { tournamentId: "t2" })], { result_t1: new Error("boom") });
    const r = await drainAutoQueue(h.deps);
    expect(h.removed).toEqual(["open_t2"]);
    expect(r.left).toBe(1);
  });
  it("시간이 다 되면 새 일을 시작하지 않는다(자리만 쓰고 잘리지 않게) — 나머지는 줄에 남는다", async () => {
    const h = harness([q("result", { tournamentId: "t1" }), q("weekly"), q("open", { tournamentId: "t3" })]);
    let n = 0;
    const r = await drainAutoQueue({ ...h.deps, outOfTime: () => n++ >= 1 });
    expect(h.ran).toEqual(["result_t1"]);
    expect(r).toEqual({ written: ["result_t1"], gone: [], left: 2 });
  });
  it("줄이 비면 아무것도 하지 않는다", async () => {
    expect(await drainAutoQueue(harness([]).deps)).toEqual({ written: [], gone: [], left: 0 });
  });
});

describe("runQueued — 종류마다 지금의 실행기를 부른다", () => {
  const calls: string[] = [];
  const runners: QueueRunners = {
    open: async (tid) => (calls.push(`open:${tid}`), "written"),
    result: async (tid) => (calls.push(`result:${tid}`), "exists"),
    weekly: async (tid, at) => (calls.push(`weekly:${tid}:${at}`), "deferred"),
    press: async (c) => (calls.push(`press:${c}`), "created"),
    interim: async (kind, tid) => (calls.push(`${kind}:${tid}`), "gone"),
    planning: async (id) => (calls.push(`planning:${id}`), "written"),
  };
  it("결과를 written · deferred · gone 셋으로 모은다", async () => {
    expect(await runQueued(q("open", { tournamentId: "t1" }), runners)).toBe("written");
    expect(await runQueued(q("result", { tournamentId: "t1" }), runners)).toBe("gone"); // 이미 있음 → 줄에서 지움
    expect(await runQueued(q("weekly", { tournamentId: "t5", queuedAt: 7 }), runners)).toBe("deferred");
    expect(await runQueued(q("press", { category: "kpop" }), runners)).toBe("written");
    expect(await runQueued(q("streak", { tournamentId: "t9" }), runners)).toBe("gone");
    expect(await runQueued(q("editorial", { planningId: "p1" }), runners)).toBe("written");
    expect(calls).toEqual(["open:t1", "result:t1", "weekly:t5:7", "press:kpop", "streak:t9", "planning:p1"]);
  });
  it("대회 · 분야 · 대화 이름이 빠진 칸은 gone", async () => {
    expect(await runQueued(q("open"), runners)).toBe("gone");
    expect(await runQueued(q("weekly"), runners)).toBe("gone"); // 여러 대회를 섞던 때의 옛 줄
    expect(await runQueued(q("press"), runners)).toBe("gone");
    expect(await runQueued(q("feature"), runners)).toBe("gone");
  });
  it("외신이 실패(error · limit)하면 줄에 남긴다(던진다)", async () => {
    await expect(runQueued(q("press", { category: "kpop" }), { ...runners, press: async () => "error" })).rejects.toThrow();
  });
});
