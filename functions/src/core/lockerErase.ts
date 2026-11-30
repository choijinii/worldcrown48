/**
 * lockerErase — 계정 삭제(onUserDelete)가 라커룸 자리까지 지운다 (LOCKER-1 PR A).
 *
 *   Firestore users/{uid} 와 그 아래 기록(newsEmailLog — 소식 메일 동의 기록) · Storage users/{uid}/ 아래
 *   사진(원본 · 줄인 사진). 다른 기록(cookieConsents · userPrefs · votes)은 onUserDelete 본문이 지운다.
 */
import type { Firestore } from "firebase-admin/firestore";

interface PrefixDeleter {
  deleteFiles(opts: { prefix: string; force: boolean }): Promise<unknown>;
}

export async function eraseLockerProfile(db: Firestore, bucket: PrefixDeleter, uid: string): Promise<void> {
  if (!uid) throw new Error("eraseLockerProfile: empty uid");
  await db.recursiveDelete(db.collection("users").doc(uid));
  await bucket.deleteFiles({ prefix: `users/${uid}/`, force: true });
}
