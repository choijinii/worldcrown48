/**
 * LOCKER-1 PR A — 프로필 사진 파일 먼저 거르기(지시서 §4-2: jpg · png · webp · 2MB 이하).
 * 서버(storage.rules)도 같은 조건으로 막는다 — 화면은 올리기 전에 알려 주려고 같은 판정을 한다.
 */
import { describe, expect, it } from "vitest";
import { AVATAR_MAX_BYTES, checkAvatarFile } from "@/lib/locker/userProfileClient";

describe("checkAvatarFile", () => {
  it("jpg · png · webp · 2MB 이하만", () => {
    expect(AVATAR_MAX_BYTES).toBe(2 * 1024 * 1024);
    for (const type of ["image/jpeg", "image/png", "image/webp"]) expect(checkAvatarFile({ type, size: 1000 })).toBe("ok");
    expect(checkAvatarFile({ type: "image/jpeg", size: AVATAR_MAX_BYTES })).toBe("ok");
    expect(checkAvatarFile({ type: "image/jpeg", size: AVATAR_MAX_BYTES + 1 })).toBe("size");
    expect(checkAvatarFile({ type: "image/gif", size: 10 })).toBe("type");
    expect(checkAvatarFile({ type: "", size: 10 })).toBe("type");
  });
});
