/**
 * 프로필 사진 파일 거르기 · 줄이기 계산.
 *
 * LOCKER-1 PR A — 서버에 올라가는 파일은 jpg · png · webp · 2MB 이하(storage.rules 와 같은 조건).
 * LOCKER-FIX-2 — 팬이 고르는 원본은 20MB 까지 받고, 브라우저가 긴 변 512 JPEG 로 줄여 올린다
 *   (대표 눈검사 2026-12-07: 2.8MB · 9MB 사진이 올라가지 않았다). 서버 한도 2MB 는 그대로.
 */
import { describe, expect, it } from "vitest";
import { AVATAR_MAX_BYTES, checkAvatarFile } from "@/lib/locker/userProfileClient";
import {
  AVATAR_LONG_EDGE,
  AVATAR_SOURCE_MAX_BYTES,
  avatarErrorKey,
  avatarTargetSize,
  checkAvatarSource,
} from "@/lib/locker/avatarResize";

const MB = 1024 * 1024;

describe("checkAvatarFile — 서버에 올리는 파일(줄인 것)", () => {
  it("jpg · png · webp · 2MB 이하만", () => {
    expect(AVATAR_MAX_BYTES).toBe(2 * MB);
    for (const type of ["image/jpeg", "image/png", "image/webp"]) expect(checkAvatarFile({ type, size: 1000 })).toBe("ok");
    expect(checkAvatarFile({ type: "image/jpeg", size: AVATAR_MAX_BYTES })).toBe("ok");
    expect(checkAvatarFile({ type: "image/jpeg", size: AVATAR_MAX_BYTES + 1 })).toBe("size");
    expect(checkAvatarFile({ type: "image/gif", size: 10 })).toBe("type");
    expect(checkAvatarFile({ type: "", size: 10 })).toBe("type");
  });
});

describe("checkAvatarSource — 팬이 고른 원본 (LOCKER-FIX-2)", () => {
  it("원본은 20MB 까지 받는다", () => {
    expect(AVATAR_SOURCE_MAX_BYTES).toBe(20 * MB);
    for (const size of [1000, 2.8 * MB, 9 * MB, 20 * MB]) expect(checkAvatarSource({ type: "image/jpeg", size }), String(size)).toBe("ok");
  });
  it("20MB 를 넘으면 size", () => {
    expect(checkAvatarSource({ type: "image/jpeg", size: 20 * MB + 1 })).toBe("size");
    expect(checkAvatarSource({ type: "image/png", size: 21 * MB })).toBe("size");
  });
  it("jpg · png · webp 만 — 형식이 먼저", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) expect(checkAvatarSource({ type, size: 5 * MB }), type).toBe("ok");
    for (const type of ["image/gif", "image/heic", "application/pdf", ""]) expect(checkAvatarSource({ type, size: 10 }), type).toBe("type");
    expect(checkAvatarSource({ type: "image/gif", size: 21 * MB })).toBe("type");
  });
});

describe("avatarTargetSize — 긴 변 512 (LOCKER-FIX-2)", () => {
  it("큰 그림은 긴 변을 512 로 줄이고 비율을 지킨다", () => {
    expect(AVATAR_LONG_EDGE).toBe(512);
    expect(avatarTargetSize(4000, 3000)).toEqual({ w: 512, h: 384 });
    expect(avatarTargetSize(3000, 4000)).toEqual({ w: 384, h: 512 });
    expect(avatarTargetSize(1600, 900)).toEqual({ w: 512, h: 288 });
    expect(avatarTargetSize(8000, 8000)).toEqual({ w: 512, h: 512 });
  });
  it("작은 그림은 키우지 않는다", () => {
    expect(avatarTargetSize(300, 200)).toEqual({ w: 300, h: 200 });
    expect(avatarTargetSize(512, 512)).toEqual({ w: 512, h: 512 });
  });
});

describe("avatarErrorKey — 실패 이유마다 안내 글자 (LOCKER-FIX-2)", () => {
  it("크기 → 20MB 안내 · 형식 · 그림 아님 → 형식 안내 · 그 밖 → 다시 해 달라는 안내", () => {
    expect(avatarErrorKey("size")).toBe("locker.photo.tooBig");
    expect(avatarErrorKey("type")).toBe("locker.photo.badType");
    expect(avatarErrorKey("not-image")).toBe("locker.photo.badType");
    expect(avatarErrorKey("no-upload")).toBe("locker.photo.failed");
    expect(avatarErrorKey("failed")).toBe("locker.photo.failed");
  });
});
