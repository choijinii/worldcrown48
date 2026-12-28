/**
 * newsPolicyStore — 편집 방침 저장의 Firestore 손 (WEEKLY-1). 검사 · 날짜 판단은 core/newsPolicyCore.
 * now = 부르는 쪽의 FieldValue.serverTimestamp().
 * 저장돼 있던 줄을 읽어 날짜를 정하고 통째로 바꾼다 — 읽고 쓰기가 한 트랜잭션. db 를 받아서 에뮬레이터 시험이 같은 코드를 돌린다.
 */
import type { FieldValue, Firestore } from "firebase-admin/firestore";
import { NEWS_POLICY_DOC, datePolicyLines, normalizePolicySave, policyLinesFromDoc, type PolicySaveResult } from "./newsPolicyCore";

export async function savePolicyLines(db: Firestore, input: unknown, by: { uid: string; todayKst: string; now: FieldValue }): Promise<PolicySaveResult> {
  const r = normalizePolicySave(input, by.todayKst);
  if (!r.ok) return r;
  const ref = db.doc(NEWS_POLICY_DOC);
  return db.runTransaction(async (tx) => {
    const lines = datePolicyLines(r.lines, policyLinesFromDoc((await tx.get(ref)).data()), by.todayKst);
    tx.set(ref, { lines, updatedAt: by.now, updatedBy: by.uid });
    return { ok: true, lines };
  });
}
