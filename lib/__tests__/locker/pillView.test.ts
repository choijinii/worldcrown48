/**
 * LOCKER-1 PR A — 메뉴바 · 라커룸 알약에 보일 이름과 사진(시안 2p).
 *   이름 = 라커룸 표시 이름 → 없으면 구글 이름 → 이메일 → 팬/Fan.
 *   사진 = 라커룸에서 사진을 한 번이라도 다뤘으면(올림 · 지움) 그 사진만(지웠으면 첫 글자) ·
 *          아직 안 다뤘으면 구글 사진(지금 동작 그대로).
 */
import { describe, expect, it } from "vitest";
import { pillView } from "@/lib/locker/profile";

const user = { displayName: "Google Name", email: "a@b.com", photoURL: "https://g/photo.jpg" };

describe("pillView", () => {
  it("라커룸 표시 이름이 먼저", () => {
    expect(pillView({ user, profile: { displayName: "새벽별" }, avatarUrl: null }).name).toBe("새벽별");
    expect(pillView({ user, profile: null, avatarUrl: null }).name).toBe("Google Name");
    expect(pillView({ user: { ...user, displayName: null }, profile: null, avatarUrl: null }).name).toBe("a@b.com");
    expect(pillView({ user: { displayName: null, email: null, photoURL: null }, profile: null, avatarUrl: null, lang: "ko" }).name).toBe("팬");
    expect(pillView({ user: { displayName: null, email: null, photoURL: null }, profile: null, avatarUrl: null, lang: "es" }).name).toBe("Fan");
  });
  it("사진 — 라커룸 사진 > (안 다뤘을 때만) 구글 사진 > 첫 글자", () => {
    expect(pillView({ user, profile: { avatarPath: "p", avatarUpdatedAt: 1 }, avatarUrl: "https://s/a.jpg" }).photo).toBe("https://s/a.jpg");
    expect(pillView({ user, profile: null, avatarUrl: null }).photo).toBe("https://g/photo.jpg");
    // 사진을 지웠으면 구글 사진으로 돌아가지 않는다
    expect(pillView({ user, profile: { avatarUpdatedAt: 2 }, avatarUrl: null }).photo).toBeNull();
    expect(pillView({ user, profile: { avatarUpdatedAt: 2 }, avatarUrl: null }).initial).toBe("G");
    expect(pillView({ user, profile: { displayName: "새벽별", avatarUpdatedAt: 2 }, avatarUrl: null }).initial).toBe("새");
  });
});
