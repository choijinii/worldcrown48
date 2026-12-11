/**
 * newsAutoStore — 하루 자동 초안 한도의 Firestore 손 (NEWS-4 PR 4a · 원장 D-137). 판단은 core/newsAutoQuota.
 *
 *   config/newsAuto                { max }            한도(없으면 10) — 설정 저장 콜러블만 쓴다
 *   news_auto_usage/{YYYY-MM-DD}   { count }          그날(KST) 잡은 자리 수(문서 id = 기간 · 정리 크론 없음)
 *   news_auto_queue/{종류_대상}     { kind, …, queuedAt } 넘친 일 — "무엇을 만들지"만. 문서 id 가 같은 일의 겹침을 막는다
 * 셋 다 브라우저에서 읽지도 쓰지도 못한다(firestore.rules) — 뉴스데스크는 getNewsSettings 로 숫자만 본다.
 */
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { kstDate } from "./core/voteRecord";
import {
  NEWS_AUTO_DOC,
  NEWS_AUTO_QUEUE,
  NEWS_AUTO_USAGE,
  autoMaxFrom,
  isAutoKind,
  queueId,
  slotOpen,
  type AutoGate,
  type AutoQueueItem,
} from "./core/newsAutoQuota";
import type { QueuedDoc } from "./core/newsAutoDrain";

/** 오늘(KST) 자리 하나 잡기 — 한도 안이면 숫자를 올리고 true. 트랜잭션이라 동시에 와도 한도를 넘지 않는다. */
export async function takeAutoSlot(day: string = kstDate()): Promise<boolean> {
  const usage = adminDb.collection(NEWS_AUTO_USAGE).doc(day);
  return adminDb.runTransaction(async (tx) => {
    const [u, c] = await Promise.all([tx.get(usage), tx.get(adminDb.doc(NEWS_AUTO_DOC))]);
    const count = Number(u.get("count") ?? 0);
    if (!slotOpen(count, autoMaxFrom(c.data()))) return false;
    tx.set(usage, { count: count + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return true;
  });
}

/** 대기 줄에 적기 — 같은 일이 이미 있으면 처음 줄 선 시각을 지킨다(덮어쓰지 않는다). */
export async function enqueueAuto(item: AutoQueueItem): Promise<void> {
  const ref = adminDb.collection(NEWS_AUTO_QUEUE).doc(queueId(item));
  if ((await ref.get()).exists) return;
  const doc: Record<string, unknown> = { kind: item.kind, fans: item.fans ?? 0, queuedAt: Date.now() };
  if (item.tournamentId) doc.tournamentId = item.tournamentId;
  if (item.category) doc.category = item.category;
  if (item.planningId) doc.planningId = item.planningId;
  await ref.set(doc);
}

/** 자동 초안 길의 문 — 자리가 있으면 잡고 true, 없으면 대기 줄에 적고 false. */
export const autoDraftGate: AutoGate = async (item) => {
  if (await takeAutoSlot()) return true;
  await enqueueAuto(item);
  return false;
};

/** 대기 줄 크론의 문 — 자리만 잡는다(이미 줄에 있는 일이라 다시 적지 않는다). */
export const slotOnlyGate: AutoGate = async () => takeAutoSlot();

export async function listAutoQueue(): Promise<QueuedDoc[]> {
  const snap = await adminDb.collection(NEWS_AUTO_QUEUE).get();
  const out: QueuedDoc[] = [];
  for (const d of snap.docs) {
    const x = d.data();
    if (!isAutoKind(x.kind)) continue;
    out.push({
      id: d.id,
      kind: x.kind,
      ...(typeof x.tournamentId === "string" ? { tournamentId: x.tournamentId } : {}),
      ...(typeof x.category === "string" ? { category: x.category } : {}),
      ...(typeof x.planningId === "string" ? { planningId: x.planningId } : {}),
      fans: typeof x.fans === "number" ? x.fans : 0,
      queuedAt: typeof x.queuedAt === "number" ? x.queuedAt : 0,
    });
  }
  return out;
}

export async function removeQueued(id: string): Promise<void> {
  await adminDb.collection(NEWS_AUTO_QUEUE).doc(id).delete();
}

/** 뉴스데스크 머리 "오늘 자동 초안 n / 10" 이 읽는 숫자. */
export async function autoDraftStatus(): Promise<{ max: number; day: string; count: number; waiting: number }> {
  const day = kstDate();
  const [c, u, q] = await Promise.all([
    adminDb.doc(NEWS_AUTO_DOC).get(),
    adminDb.collection(NEWS_AUTO_USAGE).doc(day).get(),
    adminDb.collection(NEWS_AUTO_QUEUE).count().get(),
  ]);
  return { max: autoMaxFrom(c.data()), day, count: Number(u.get("count") ?? 0), waiting: q.data().count };
}
