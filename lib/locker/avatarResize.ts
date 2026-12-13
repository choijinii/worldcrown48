/**
 * 프로필 사진을 올리기 전에 브라우저에서 줄인다 (LOCKER-FIX-2 · 대표 눈검사 2026-12-07).
 *
 * 휴대폰 사진은 3~10MB 라 서버 한도(2MB · storage.rules)에 걸려 올라가지 않았다. 서버 한도는 그대로 두고,
 * 팬이 고른 원본(jpg · png · webp · 20MB 까지)을 긴 변 512 JPEG 로 줄여 올린다 — 원본은 Storage 에 가지 않는다.
 * 그 뒤는 지금 그대로: setAvatar 함수가 가운데 정사각 256 으로 자른다.
 *
 * 방향: `<img>` 로 읽으면 브라우저가 사진의 방향 꼬리표(EXIF)를 반영해 똑바로 세운다. canvas 로 다시 저장한
 * JPEG 에는 꼬리표가 없고 픽셀이 이미 똑바로라, 방향을 읽지 않는 서버 함수에서도 눕지 않는다.
 */
import { fitLongEdge } from "@/lib/lab/entryImages";

export const AVATAR_SOURCE_MAX_BYTES = 20 * 1024 * 1024;
export const AVATAR_LONG_EDGE = 512;
export const AVATAR_JPEG_QUALITY = 0.85;
const AVATAR_SOURCE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** 팬이 고른 원본 — 형식이 먼저, 그다음 크기(20MB). */
export function checkAvatarSource(f: { type: string; size: number }): "ok" | "type" | "size" {
  if (!AVATAR_SOURCE_TYPES.includes(f.type)) return "type";
  if (f.size > AVATAR_SOURCE_MAX_BYTES) return "size";
  return "ok";
}

/** 긴 변 512 · 비율 그대로 · 작은 그림은 키우지 않는다. */
export function avatarTargetSize(w: number, h: number): { w: number; h: number } {
  return fitLongEdge(w, h, AVATAR_LONG_EDGE);
}

/** 사진이 올라가지 않은 이유 — type · size 는 화면, not-image · no-upload 는 setAvatar 함수, failed 는 그 밖 전부. */
export type AvatarFailure = "type" | "size" | "not-image" | "no-upload" | "failed";
export type AvatarErrorKey = "locker.photo.tooBig" | "locker.photo.badType" | "locker.photo.failed";

export function avatarErrorKey(reason: AvatarFailure): AvatarErrorKey {
  if (reason === "size") return "locker.photo.tooBig";
  if (reason === "type" || reason === "not-image") return "locker.photo.badType";
  return "locker.photo.failed";
}

/** 그림으로 읽지 못한 파일(이름만 jpg 인 파일 등). */
export class AvatarDecodeError extends Error {
  constructor() {
    super("avatar decode failed");
    this.name = "AvatarDecodeError";
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new AvatarDecodeError());
    img.src = url;
  });
}

/** 브라우저 전용 — 긴 변 512 JPEG 로 줄인 사본을 돌려준다. 그림이 아니면 AvatarDecodeError. */
export async function resizeAvatar(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    if (!img.naturalWidth || !img.naturalHeight) throw new AvatarDecodeError();
    const { w, h } = avatarTargetSize(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas 2d unavailable");
    ctx.fillStyle = "white"; // 투명 png 의 빈 곳이 jpg 에서 검게 되지 않게
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", AVATAR_JPEG_QUALITY));
    if (!blob) throw new Error("jpeg encode failed");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
