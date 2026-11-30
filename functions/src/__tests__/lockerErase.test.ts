/**
 * LOCKER-1 PR A — 계정 삭제가 라커룸의 새 자리까지 지운다(설계 문서 "계정 삭제").
 *   users/{uid} 와 그 아래 기록(newsEmailLog) · Storage users/{uid}/ 아래 사진 전부.
 */
import { describe, expect, it, vi } from "vitest";
import { eraseLockerProfile } from "../core/lockerErase";

describe("eraseLockerProfile", () => {
  it("users/{uid} 를 아래 기록까지 지우고 · Storage users/{uid}/ 를 비운다", async () => {
    const docRef = { path: "users/u1" };
    const db = {
      collection: vi.fn(() => ({ doc: vi.fn(() => docRef) })),
      recursiveDelete: vi.fn(async () => undefined),
    };
    const bucket = { deleteFiles: vi.fn(async () => undefined) };
    await eraseLockerProfile(db as never, bucket as never, "u1");
    expect(db.collection).toHaveBeenCalledWith("users");
    expect(db.recursiveDelete).toHaveBeenCalledWith(docRef);
    expect(bucket.deleteFiles).toHaveBeenCalledWith({ prefix: "users/u1/", force: true });
  });
  it("uid 가 비면 아무것도 지우지 않는다(버킷 전체를 지우는 사고 방지)", async () => {
    const db = { collection: vi.fn(), recursiveDelete: vi.fn() };
    const bucket = { deleteFiles: vi.fn() };
    await expect(eraseLockerProfile(db as never, bucket as never, "")).rejects.toThrow();
    expect(bucket.deleteFiles).not.toHaveBeenCalled();
  });
});
