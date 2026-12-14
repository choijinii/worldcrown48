/**
 * newsCheckTarget — [경고 풀기] · [제안대로 고치기] · [그대로 두기]가 어느 문서의 검사 칸을 고칠지(NEWS-7 ③).
 * 발행된 기사에 글 고친 판이 있으면 고친 판(news_revisions/{slug}) — 그 글의 검사 칸이 거기 있다.
 * 그 밖에는 기사 문서 그대로(지금까지와 같다). data = 판단에 쓸 문서(고친 판이면 지면 기사 위에 고친 판 글 · 검사 칸을 얹은 것).
 */
import type { DocumentReference, Transaction } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { hasTextRevision, revisionWorkDoc } from "./_news/articleRevision";

export async function readCheckTarget(
  tx: Transaction,
  slug: string,
): Promise<{ ref: DocumentReference; data: Record<string, unknown> | undefined; revision: boolean }> {
  const ref = adminDb.doc(`news/${slug}`);
  const snap = await tx.get(ref);
  const article = snap.exists ? (snap.data() as Record<string, unknown>) : undefined;
  if (article?.status === "published") {
    const revRef = adminDb.doc(`news_revisions/${slug}`);
    const r = await tx.get(revRef);
    const revision = r.exists ? (r.data() as Record<string, unknown>) : null;
    if (hasTextRevision(revision)) return { ref: revRef, data: revisionWorkDoc(article, revision), revision: true };
  }
  return { ref, data: article, revision: false };
}
