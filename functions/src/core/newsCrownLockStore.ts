/**
 * newsCrownLockStore — NEWS-15 나: 잠금 상태 읽기 · 하루 한 번 세기(config/newsCrownLock · 서버만).
 * 계정 수 = Firebase Auth 계정 목록의 마지막 로그인 시각(무료). 손(목록 읽기)은 밖에서 받는다 — 에뮬레이터 시험이 같은 함수를 돌린다.
 */
import type { Firestore } from "firebase-admin/firestore";
import { CROWN_LOCK_DOC, countPublicTournaments, countSignedInFans, crownLockFrom, nextCrownLock, type AuthUserLike, type CrownLock } from "./newsCrownLock";

export type ListUsers = (max: number, pageToken?: string) => Promise<{ users: AuthUserLike[]; pageToken?: string }>;

export async function readCrownLock(db: Firestore): Promise<CrownLock> {
  return crownLockFrom((await db.doc(CROWN_LOCK_DOC).get()).data());
}

/** 세고 적는다. 이미 풀렸으면 세지 않는다(다시 잠그지 않는다). 세다가 실패하면 던진다 — 적힌 상태는 그대로. */
export async function refreshCrownLock(db: Firestore, listUsers: ListUsers, nowMs: number): Promise<CrownLock> {
  const prev = await readCrownLock(db);
  if (!prev.locked) return prev;
  let fans = 0;
  let pageToken: string | undefined;
  do {
    const page = await listUsers(1000, pageToken);
    fans += countSignedInFans(page.users, nowMs);
    pageToken = page.pageToken;
  } while (pageToken);
  const snap = await db.collection("tournaments").where("status", "==", "active").get();
  const next = nextCrownLock(prev, { fans, tournaments: countPublicTournaments(snap.docs.map((d) => d.data())) }, nowMs);
  await db.doc(CROWN_LOCK_DOC).set(next);
  return next;
}
