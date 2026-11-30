/**
 * LOCKER-1 PR A — 프로필 사진 줄이기(지시서 §4-2: 서버에서 256×256 · `users/{uid}/avatar`).
 *   가운데 정사각형으로 잘라 256×256 JPEG · 작은 사진도 256 으로 · 그림이 아니면 not-image.
 */
import { describe, expect, it } from "vitest";
import { createCanvas, loadImage } from "canvas";
import { AVATAR_SIZE, AvatarError, avatarPaths, centerSquare, parseSetAvatarRequest, squareAvatarJpeg } from "../core/avatarCore";

function png(w: number, h: number, paint?: (ctx: CanvasRenderingContext2D) => void): Buffer {
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d") as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = "#ff0000";
  ctx.fillRect(0, 0, w, h);
  paint?.(ctx);
  return c.toBuffer("image/png");
}

describe("centerSquare — 가운데 정사각형", () => {
  it("가로가 길면 양옆을 자른다 · 세로가 길면 위아래를 자른다", () => {
    expect(centerSquare(400, 200)).toEqual({ sx: 100, sy: 0, side: 200 });
    expect(centerSquare(200, 500)).toEqual({ sx: 0, sy: 150, side: 200 });
    expect(centerSquare(300, 300)).toEqual({ sx: 0, sy: 0, side: 300 });
  });
});

describe("squareAvatarJpeg", () => {
  it("256×256 JPEG 를 돌려준다(큰 사진 · 작은 사진 모두)", async () => {
    expect(AVATAR_SIZE).toBe(256);
    for (const [w, h] of [[1200, 800], [64, 90]]) {
      const out = await squareAvatarJpeg(png(w, h));
      expect(out.subarray(0, 3).toString("hex")).toBe("ffd8ff");
      const img = await loadImage(out);
      expect([img.width, img.height]).toEqual([256, 256]);
    }
  });
  it("가운데를 쓴다 — 가로 사진의 양 끝 색은 남지 않는다", async () => {
    const src = png(600, 200, (ctx) => {
      ctx.fillStyle = "#0000ff";
      ctx.fillRect(0, 0, 100, 200); // 왼쪽 끝 파랑(잘려 나가야 함)
    });
    const img = await loadImage(await squareAvatarJpeg(src));
    const c = createCanvas(256, 256);
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const [r, , b] = ctx.getImageData(2, 128, 1, 1).data;
    expect(r).toBeGreaterThan(200);
    expect(b).toBeLessThan(60);
  });
  it("그림이 아니면 not-image", async () => {
    await expect(squareAvatarJpeg(Buffer.from("not an image"))).rejects.toBeInstanceOf(AvatarError);
  });
});

describe("요청 · 경로", () => {
  it("action 은 set · remove 만", () => {
    expect(parseSetAvatarRequest({ action: "set" })).toEqual({ action: "set" });
    expect(parseSetAvatarRequest({ action: "remove" })).toEqual({ action: "remove" });
    expect(parseSetAvatarRequest({ action: "x" })).toBeNull();
    expect(parseSetAvatarRequest(null)).toBeNull();
  });
  it("경로 = users/{uid}/avatar-upload · avatar.jpg", () => {
    expect(avatarPaths("u1")).toEqual({ upload: "users/u1/avatar-upload", avatar: "users/u1/avatar.jpg", prefix: "users/u1/" });
  });
});
