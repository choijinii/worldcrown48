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
  return db.runTransaction(async (tx: Transaction) => {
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
  return db.runTransaction(async (tx: Transaction) => {
    const card = await tx.get(cardRef);
    if (!card.exists || typeof card.get("serialNo") === "number") return null;
    const { fields, commit } = await nextSerial(db, tx, opts.uid, opts.at, opts.at.getTime());
    tx.update(cardRef, { ...fields, serialAt: fv.serverTimestamp() });
    commit(fv);
    return fields;
  });
}
