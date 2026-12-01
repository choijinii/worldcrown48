/**
 * runCountStore — 라커룸 완주 수 저장부 (LOCKER-1 PR B · 대표 결정 2026-12-01).
 *
 * 트리거(onRunCompleted)와 지난 완주 채우기 스크립트가 같은 표지 users/{uid}/completedRunLog/{판 id} 를 쓴다.
 *   · countRunInTx — 판 하나: 표지가 없으면 만들고 completedRuns +1 · 문턱을 처음 넘으면 earnedAt
 *   · backfillUserRuns — 표지 없는 판만 표지를 만들고 completedRuns = 표지 수로 맞춘다(두 번 돌려도 같다 ·
 *     트리거가 먼저 센 판을 다시 세지 않는다) · 결과가 문턱을 넘고 earnedAt 이 없으면 함께 적는다
 * FieldValue 는 넘겨받는다(시험은 루트 firebase-admin 의 값을 넘긴다).
 */
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { BADGE_THRESHOLDS, badgeStampsFor } from "./runCountCore";

type FV = { serverTimestamp(): unknown; increment(n: number): unknown };
type Stamp = "turquoise" | "crimson";

const CHUNK = 400; // 한 트랜잭션 쓰기 상한(500) 안쪽

function stampFields(stamps: Stamp[], fv: FV): Record<string, unknown> {
  return stamps.length ? { badges: Object.fromEntries(stamps.map((id) => [id, { earnedAt: fv.serverTimestamp() }])) } : {};
}

export async function countRunInTx(db: Firestore, uid: string, progressId: string, tournamentId: string, fv: FV): Promise<boolean> {
  const userRef = db.collection("users").doc(uid);
  const logRef = userRef.collection("completedRunLog").doc(progressId);
  return db.runTransaction(async (tx: Transaction) => {
    const [log, user] = await Promise.all([tx.get(logRef), tx.get(userRef)]);
    if (log.exists) return false;
    const prev = Number(user.data()?.completedRuns ?? 0) || 0;
    const stamps = badgeStampsFor(prev, prev + 1);
    tx.create(logRef, { tournamentId, at: fv.serverTimestamp() });
    tx.set(userRef, { uid, completedRuns: fv.increment(1), updatedAt: fv.serverTimestamp(), ...stampFields(stamps, fv) }, { merge: true });
    return true;
  });
}

export interface BackfillResult {
  /** 이번에 표지를 새로 만든(만들) 판 수 */
  newRuns: number;
  /** 맞춘 뒤 completedRuns(= 표지 수) */
  total: number;
  /** 이번에 새로 적은(적을) earnedAt */
  stamps: Stamp[];
}

function stampsToAdd(total: number, badges: Record<string, { earnedAt?: unknown } | undefined> | undefined): Stamp[] {
  return (["turquoise", "crimson"] as const).filter((id) => total >= BADGE_THRESHOLDS[id] && badges?.[id]?.earnedAt == null);
}

export async function backfillUserRuns(
  db: Firestore,
  uid: string,
  runs: { progressId: string; tournamentId: string }[],
  fv: FV,
  opts: { apply: boolean },
): Promise<BackfillResult> {
  const userRef = db.collection("users").doc(uid);
  const logs = userRef.collection("completedRunLog");

  if (!opts.apply) {
    const [have, user] = await Promise.all([logs.get(), userRef.get()]);
    const ids = new Set(have.docs.map((d) => d.id));
    const missing = runs.filter((r) => !ids.has(r.progressId));
    const total = ids.size + new Set(missing.map((r) => r.progressId)).size;
    return { newRuns: missing.length, total, stamps: stampsToAdd(total, user.data()?.badges) };
  }

  let newRuns = 0;
  const stampsAll: Stamp[] = [];
  let total = 0;
  for (;;) {
    const done = await db.runTransaction(async (tx: Transaction) => {
      const [have, user] = await Promise.all([tx.get(logs), tx.get(userRef)]);
      const ids = new Set(have.docs.map((d) => d.id));
      const seen = new Set<string>();
      const missing = runs.filter((r) => !ids.has(r.progressId) && !seen.has(r.progressId) && seen.add(r.progressId)).slice(0, CHUNK);
      for (const r of missing) tx.create(logs.doc(r.progressId), { tournamentId: r.tournamentId, at: fv.serverTimestamp(), backfill: true });
      const count = ids.size + missing.length;
      const stamps = stampsToAdd(count, user.data()?.badges);
      tx.set(userRef, { uid, completedRuns: count, updatedAt: fv.serverTimestamp(), ...stampFields(stamps, fv) }, { merge: true });
      return { added: missing.length, count, stamps };
    });
    newRuns += done.added;
    total = done.count;
    stampsAll.push(...done.stamps);
    if (done.added < CHUNK) break;
  }
  return { newRuns, total, stamps: stampsAll };
}
