/**
 * cardSerialStore — 크라운 카드 일련번호 저장부 (CARD-NO-1 · 대표 결정 2026-12-03 ~ 12-04).
 *
 * 카운터 = card_serials/{연도 네 자리}.last (그해 마지막으로 준 번호 · 서버 전용 — firestore.rules 가 브라우저를 막는다).
 *   · writeCardWithSerial — 새 카드: 카드 쓰기와 카운터 +1 이 한 트랜잭션. 카드가 이미 있으면 아무것도 하지 않는다
 *     (트리거가 두 번 와도 번호 하나). 익명 계정 카드(numbered: false)는 번호 없이 저장한다.
 *     글자 = 이 순간 계정 문서에 받은 시각이 적혀 있는 가장 높은 배지(시각 비교 없음 — 함수와 DB 시계가 조금 달라도 같다).
 *   · assignSerialToExisting — 지난 카드 채우기: 번호가 없을 때만 같은 카운터로 매긴다. 연도 · 글자는 카드를 만든 시각 기준.
 * 트랜잭션은 부딪히면 다시 돈다 → 동시에 여러 장이 와도 겹침 0 · 빠짐 0. 지워진 카드의 번호는 다시 쓰지 않는다.
 * FieldValue 는 넘겨받는다(시험은 루트 firebase-admin 의 값을 넘긴다).
 */
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { buildSerialFields, serialYearKST, type SerialFields } from "./cardSerial";

type FV = { serverTimestamp(): unknown };

export const SERIAL_COUNTERS = "card_serials";

/** 닫힌 트랜잭션 답을 받았을 때 처음부터 다시 도는 횟수(처음 한 번은 빼고). */
const CLOSED_TX_RETRIES = 3;

function isClosedTransaction(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null;
  return e?.code === 3 && typeof e.message === "string" && /Transaction is invalid or closed/.test(e.message);
}

/**
 * FLAKY-FIX (2026-12-12) — 트랜잭션이 "Transaction is invalid or closed"(INVALID_ARGUMENT)를 받으면 처음부터 다시 돈다.
 *
 * 같은 카드를 두 번 쓰면, 하나가 잠금 시간 초과(ABORTED)로 다시 도는 동안 다른 하나의 읽기가 막혀 있다가 이 답을 받는다
 * (에뮬레이터 기록 · tests/rules/card-serial.store.test.ts). SDK 는 INVALID_ARGUMENT 중 "transaction has expired" 글자만
 * 다시 돌리므로 이 답은 그대로 밖으로 나왔다. 다시 돌아도 안전하다 — 서버가 거절한 시도라 쓰인 것이 없고, 다시 돈 트랜잭션은
 * 카드가 이미 있는지(번호가 이미 있는지)부터 다시 읽는다.
 */
export async function runSerialTransaction<T>(db: Firestore, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await db.runTransaction(fn);
    } catch (err) {
      if (attempt >= CLOSED_TX_RETRIES || !isClosedTransaction(err)) throw err;
    }
  }
}

async function nextSerial(
  db: Firestore,
  tx: Transaction,
  uid: string,
  at: Date,
  gradeAtMs: number,
): Promise<{ fields: SerialFields; commit: (fv: FV) => void }> {
  const counterRef = db.collection(SERIAL_COUNTERS).doc(String(serialYearKST(at).full));
  const [counter, user] = await Promise.all([tx.get(counterRef), tx.get(db.collection("users").doc(uid))]);
  const no = (Number(counter.data()?.last ?? 0) || 0) + 1;
  const fields = buildSerialFields(at, user.data()?.badges, no, gradeAtMs);
  return { fields, commit: (fv) => tx.set(counterRef, { last: no, updatedAt: fv.serverTimestamp() }, { merge: true }) };
}

export async function writeCardWithSerial(
  db: Firestore,
  cardRef: DocumentReference,
  record: Record<string, unknown>,
  opts: { uid: string; numbered: boolean; now: Date },
  fv: FV,
): Promise<"exists" | "plain" | SerialFields> {
  return runSerialTransaction(db, async (tx: Transaction) => {
    if ((await tx.get(cardRef)).exists) return "exists";
    if (!opts.numbered) {
      tx.set(cardRef, { ...record, createdAt: fv.serverTimestamp() });
      return "plain";
    }
    const { fields, commit } = await nextSerial(db, tx, opts.uid, opts.now, Number.POSITIVE_INFINITY);
    tx.set(cardRef, { ...record, createdAt: fv.serverTimestamp(), ...fields, serialAt: fv.serverTimestamp() });
    commit(fv);
    return fields;
  });
}

export async function assignSerialToExisting(
  db: Firestore,
  cardRef: DocumentReference,
  opts: { uid: string; at: Date },
  fv: FV,
): Promise<SerialFields | null> {
  return runSerialTransaction(db, async (tx: Transaction) => {
    const card = await tx.get(cardRef);
    if (!card.exists || typeof card.get("serialNo") === "number") return null;
    const { fields, commit } = await nextSerial(db, tx, opts.uid, opts.at, opts.at.getTime());
    tx.update(cardRef, { ...fields, serialAt: fv.serverTimestamp() });
    commit(fv);
    return fields;
  });
}
