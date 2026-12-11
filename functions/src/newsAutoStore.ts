/**
 * newsAutoStore — 하루 자동 초안 한도의 손을 실서비스 Firestore(adminDb) · 한국 시각에 묶은 것 (NEWS-4 PR 4a · 원장 D-137).
 * 몸통 = core/newsAutoStore(makeAutoStore) · 판단 = core/newsAutoQuota.
 */
import { adminDb } from "./admin";
import { kstDate } from "./core/voteRecord";
import { makeAutoStore } from "./core/newsAutoStore";

const store = makeAutoStore(adminDb, { day: () => kstDate(), now: () => Date.now() });

/** 자동 초안 길의 문 — 자리가 있으면 잡고 true, 없으면 대기 줄에 적고 false. */
export const autoDraftGate = store.gate;
/** 대기 줄 크론의 문 — 자리만 잡는다. */
export const slotOnlyGate = store.slotOnlyGate;
export const listAutoQueue = store.listQueue;
export const removeQueued = store.remove;
export const autoDraftStatus = store.status;
