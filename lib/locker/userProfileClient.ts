/**
 * 라커룸 프로필 읽기 · 쓰기 (LOCKER-1 PR A).
 *
 *   users/{uid}             — 표시 이름 · 관심 카테고리 · 소식 메일 · 개인 설정 마친 시각(본인만 · firestore.rules)
 *   users/{uid}/newsEmailLog — 소식 메일 켜고 끈 기록(만들기만) — 문서 바꾸기와 같은 묶음(batch)으로 쓴다
 *   Storage users/{uid}/avatar-upload → 콜러블 setAvatar 가 정사각 256 으로 줄여 avatar.jpg 로
 *     (LOCKER-FIX-2 — 올리기 전에 브라우저가 긴 변 512 JPEG 로 줄인다 · lib/locker/avatarResize.ts)
 *
 * 마친 시각은 shouldStampProfileComplete 가 "처음 갖춰지는 저장"에서만 붙인다(규칙도 한 번만 받는다).
 */
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { httpsCallable } from "firebase/functions";
import { getDb, getFunctionsInstance, getStorageInstance } from "@/lib/firebase";
import { AvatarDecodeError, checkAvatarSource, resizeAvatar, type AvatarFailure } from "@/lib/locker/avatarResize";
import { normalizeDisplayName, shouldStampProfileComplete, type UserProfileDoc } from "@/lib/locker/profile";

/** 서버에 올라가는 파일(줄인 것)의 한도 — storage.rules 와 같다. 팬이 고르는 원본 한도는 avatarResize.ts(20MB). */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function checkAvatarFile(f: { type: string; size: number }): "ok" | "type" | "size" {
  if (!AVATAR_TYPES.includes(f.type)) return "type";
  if (f.size > AVATAR_MAX_BYTES) return "size";
  return "ok";
}

export function subscribeProfile(uid: string, cb: (p: UserProfileDoc | null) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    doc(getDb(), "users", uid),
    (snap) => cb(snap.exists() ? (snap.data() as UserProfileDoc) : null),
    (e) => onError?.(e),
  );
}

async function saveProfilePart(uid: string, prev: UserProfileDoc | null, part: Pick<UserProfileDoc, "displayName" | "favoriteCategories">) {
  const next = { displayName: part.displayName ?? prev?.displayName, favoriteCategories: part.favoriteCategories ?? prev?.favoriteCategories };
  const stamp = shouldStampProfileComplete(prev, next);
  await setDoc(
    doc(getDb(), "users", uid),
    {
      uid,
      ...part,
      updatedAt: serverTimestamp(),
      ...(stamp ? { profileCompletedAt: serverTimestamp() } : {}),
    },
    { merge: true },
  );
}

export function saveDisplayName(uid: string, prev: UserProfileDoc | null, displayName: string): Promise<void> {
  return saveProfilePart(uid, prev, { displayName: normalizeDisplayName(displayName) });
}

export function saveFavoriteCategories(uid: string, prev: UserProfileDoc | null, ids: string[]): Promise<void> {
  return saveProfilePart(uid, prev, { favoriteCategories: Array.from(new Set(ids)) });
}

/** 소식 메일 켜고 끄기 — 문서와 동의 기록을 한 묶음으로(둘 다 되거나 둘 다 안 된다). */
export async function setNewsEmail(uid: string, on: boolean, lang: "ko" | "en" | "es"): Promise<void> {
  const db = getDb();
  const batch = writeBatch(db);
  batch.set(doc(db, "users", uid), { uid, newsEmail: on, newsEmailAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
  batch.set(doc(collection(db, "users", uid, "newsEmailLog")), { on, at: serverTimestamp(), lang });
  await batch.commit();
}

type SetAvatarResult = { ok: true } | { ok: false; reason: "not-image" | "no-upload" };
export type UploadAvatarResult = { ok: true } | { ok: false; reason: AvatarFailure };

/**
 * 사진 올리기 — 원본을 거르고(jpg · png · webp · 20MB) 브라우저에서 긴 변 512 JPEG 로 줄인 뒤 올린다(LOCKER-FIX-2).
 * 실패는 던지지 않고 이유로 돌려준다 — 화면이 안내 글자를 보인다(아무 말 없이 멈추지 않는다).
 */
export async function uploadAvatar(uid: string, file: Blob & { type: string; size: number }): Promise<UploadAvatarResult> {
  const source = checkAvatarSource(file);
  if (source !== "ok") return { ok: false, reason: source };
  let small: Blob;
  try {
    small = await resizeAvatar(file);
  } catch (e) {
    return { ok: false, reason: e instanceof AvatarDecodeError ? "type" : "failed" };
  }
  if (checkAvatarFile(small) !== "ok") return { ok: false, reason: "failed" };
  try {
    await uploadBytes(ref(getStorageInstance(), `users/${uid}/avatar-upload`), small, { contentType: "image/jpeg" });
    const call = httpsCallable<{ action: "set" }, SetAvatarResult>(getFunctionsInstance(), "setAvatar");
    return (await call({ action: "set" })).data;
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function removeAvatar(): Promise<void> {
  const call = httpsCallable<{ action: "remove" }, SetAvatarResult>(getFunctionsInstance(), "setAvatar");
  await call({ action: "remove" });
}

/** 줄인 사진 주소(본인만 읽는 자리 — 토큰 붙은 주소를 받는다). 없으면 null. */
export async function avatarDownloadUrl(path: string | undefined): Promise<string | null> {
  if (!path) return null;
  try {
    return await getDownloadURL(ref(getStorageInstance(), path));
  } catch {
    return null;
  }
}

/** 축하를 본 배지를 적는다(본인 칸 · 규칙: 아는 이름 4개 이하). */
export async function markBadgesSeen(uid: string, seen: string[]): Promise<void> {
  await setDoc(doc(getDb(), "users", uid), { uid, badgeSeen: Array.from(new Set(seen)).slice(0, 4), updatedAt: serverTimestamp() }, { merge: true });
}
