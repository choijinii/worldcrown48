/**
 * avatarCore — 라커룸 프로필 사진 줄이기 (LOCKER-1 PR A · 지시서 §4-2).
 *
 * 팬이 올린 원본(`users/{uid}/avatar-upload` · jpg · png · webp · 2MB 이하 — storage.rules)을
 * 가운데 정사각형으로 잘라 256×256 JPEG 로 만든다. 그림 줄이기는 엔트리 그림과 같은 canvas 방식
 * (entryImageCore). Storage · Firestore 는 모른다 — 콜러블 setAvatar 가 읽고 쓴다.
 */
import { createCanvas, loadImage } from "canvas";

export const AVATAR_SIZE = 256;
const JPEG_QUALITY = 0.85;

export class AvatarError extends Error {
  constructor(readonly code: "not-image" | "no-upload") {
    super(code);
    this.name = "AvatarError";
  }
}

export function centerSquare(w: number, h: number): { sx: number; sy: number; side: number } {
  const side = Math.min(w, h);
  return { sx: Math.floor((w - side) / 2), sy: Math.floor((h - side) / 2), side };
}

export async function squareAvatarJpeg(buf: Buffer): Promise<Buffer> {
  let img: Awaited<ReturnType<typeof loadImage>>;
  try {
    img = await loadImage(buf);
  } catch {
    throw new AvatarError("not-image");
  }
  if (!img.width || !img.height) throw new AvatarError("not-image");
  const { sx, sy, side } = centerSquare(img.width, img.height);
  const c = createCanvas(AVATAR_SIZE, AVATAR_SIZE);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff"; // 투명 png 의 빈 곳이 jpg 에서 검게 되지 않게
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  return c.toBuffer("image/jpeg", { quality: JPEG_QUALITY });
}

export type SetAvatarRequest = { action: "set" | "remove" };

export function parseSetAvatarRequest(data: unknown): SetAvatarRequest | null {
  if (!data || typeof data !== "object") return null;
  const a = (data as Record<string, unknown>).action;
  return a === "set" || a === "remove" ? { action: a } : null;
}

export function avatarPaths(uid: string): { upload: string; avatar: string; prefix: string } {
  return { upload: `users/${uid}/avatar-upload`, avatar: `users/${uid}/avatar.jpg`, prefix: `users/${uid}/` };
}
