/**
 * FLAKY-FIX · 카드 번호 트랜잭션이 "Transaction is invalid or closed"(INVALID_ARGUMENT)를 받으면 처음부터 한 번 더 돈다.
 *
 * 에뮬레이터에서 같은 카드를 두 번 쓰면, 하나가 잠금 시간 초과(ABORTED)로 다시 도는 동안 다른 하나의 읽기가 막혀 있다가
 * 이 답을 받는다. SDK 는 INVALID_ARGUMENT 중 "transaction has expired" 글자만 다시 돌리므로 이 답은 그대로 밖으로 나왔다
 * (tests/rules/card-serial.store.test.ts "같은 카드에 두 번 → 번호 하나" 가 가끔 깨진 원인 · 2026-12-12 기록으로 확인).
 */
import { describe, expect, it, vi } from "vitest";
import { runSerialTransaction } from "../core/cardSerialStore";

const closed = () => Object.assign(new Error("3 INVALID_ARGUMENT: Transaction is invalid or closed."), { code: 3 });

function fakeDb(failures: Error[]) {
  const runTransaction = vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
    const err = failures.shift();
    if (err) throw err;
    return fn({});
  });
  return { db: { runTransaction } as never, runTransaction };
}

describe("runSerialTransaction", () => {
  it("닫힌 트랜잭션 답을 한 번 받으면 처음부터 다시 돌아 결과를 돌려준다", async () => {
    const { db, runTransaction } = fakeDb([closed()]);
    await expect(runSerialTransaction(db, async () => "exists")).resolves.toBe("exists");
    expect(runTransaction).toHaveBeenCalledTimes(2);
  });

  it("다른 INVALID_ARGUMENT 는 다시 돌지 않고 그대로 던진다", async () => {
    const other = Object.assign(new Error("3 INVALID_ARGUMENT: bad field"), { code: 3 });
    const { db, runTransaction } = fakeDb([other]);
    await expect(runSerialTransaction(db, async () => "x")).rejects.toBe(other);
    expect(runTransaction).toHaveBeenCalledTimes(1);
  });

  it("계속 닫힌 답이면 정해진 횟수(처음 + 3번)만 돌고 마지막 오류를 던진다", async () => {
    const errs = [closed(), closed(), closed(), closed(), closed()];
    const last = errs[3];
    const { db, runTransaction } = fakeDb(errs);
    await expect(runSerialTransaction(db, async () => "x")).rejects.toBe(last);
    expect(runTransaction).toHaveBeenCalledTimes(4);
  });
});
