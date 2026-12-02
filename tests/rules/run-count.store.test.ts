/**
 * LOCKER-1 PR B — 완주 수 저장부(runCountStore) 에뮬레이터 통합.
 *
 * 트리거(onRunCompleted)와 지난 완주 채우기 스크립트가 같은 표지(users/{uid}/completedRunLog/{판 id})를 쓴다:
 *   · 트리거가 먼저 센 판을 스크립트가 다시 세지 않는다(대표 2026-12-01)
 *   · 스크립트는 표지 없는 판만 표지를 만들고 completedRuns = 표지 수로 맞춘다 · 두 번 돌려도 같다
 *   · 채운 결과 100 · 1,000 문턱을 넘으면 badges.{turquoise|crimson}.earnedAt (이미 있으면 그대로)
 *   · dry-run 은 아무것도 쓰지 않고 계획만 돌려준다
 *
 * Emulator-backed: run via `npm run test:rules`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { FieldValue, Timestamp, getFirestore, type Firestore } from "firebase-admin/firestore";
import { backfillUserRuns, countRunInTx } from "../../functions/src/core/runCountStore";

const PROJECT_ID = "wc48-rules-run-count";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";

let adminApp: App;
let db: Firestore;

beforeAll(() => {
  adminApp = initializeApp({ projectId: PROJECT_ID }, "run-count-store");
  db = getFirestore(adminApp);
});
afterAll(async () => deleteApp(adminApp));
beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" });
});

const runs = (n: number, from = 1) => Array.from({ length: n }, (_, i) => ({ progressId: `u1_t${i + from}`, tournamentId: `t${i + from}` }));
const user = async () => (await db.doc("users/u1").get()).data();
const logCount = async () => (await db.collection("users/u1/completedRunLog").get()).size;

describe("트리거 한 판", () => {
  it("표지를 만들고 +1 · 같은 판을 두 번 받아도 한 번", async () => {
    await countRunInTx(db, "u1", "u1_t1", "t1", FieldValue);
    await countRunInTx(db, "u1", "u1_t1", "t1", FieldValue);
    expect((await user())?.completedRuns).toBe(1);
    expect(await logCount()).toBe(1);
  });
});

describe("채우기 스크립트", () => {
  it("트리거가 먼저 센 판을 스크립트가 다시 세지 않는다", async () => {
    await countRunInTx(db, "u1", "u1_t1", "t1", FieldValue); // 배포 뒤 · 스크립트 전에 끝난 판
    const r = await backfillUserRuns(db, "u1", runs(3), FieldValue, { apply: true });
    expect(r).toMatchObject({ newRuns: 2, total: 3 });
    expect((await user())?.completedRuns).toBe(3);
    expect(await logCount()).toBe(3);
  });
  it("두 번 돌려도 같다", async () => {
    await backfillUserRuns(db, "u1", runs(5), FieldValue, { apply: true });
    const again = await backfillUserRuns(db, "u1", runs(5), FieldValue, { apply: true });
    expect(again).toMatchObject({ newRuns: 0, total: 5 });
    expect((await user())?.completedRuns).toBe(5);
  });
  it("채운 결과가 100 · 1,000 을 넘으면 earnedAt — 이미 있으면 그대로 둔다", async () => {
    const r = await backfillUserRuns(db, "u1", runs(120), FieldValue, { apply: true });
    expect(r.stamps).toEqual(["turquoise"]);
    const u = await user();
    expect(u?.badges?.turquoise?.earnedAt).toBeInstanceOf(Timestamp);
    expect(u?.badges?.crimson).toBeUndefined();
    const first = u?.badges?.turquoise?.earnedAt.toMillis();
    const again = await backfillUserRuns(db, "u1", runs(130), FieldValue, { apply: true });
    expect(again.stamps).toEqual([]);
    expect((await user())?.badges?.turquoise?.earnedAt.toMillis()).toBe(first);
  });
  it("트리거가 문턱을 넘으면 earnedAt(99 → 100)", async () => {
    await backfillUserRuns(db, "u1", runs(99), FieldValue, { apply: true });
    await countRunInTx(db, "u1", "u1_t100", "t100", FieldValue);
    const u = await user();
    expect(u?.completedRuns).toBe(100);
    expect(u?.badges?.turquoise?.earnedAt).toBeInstanceOf(Timestamp);
  });
  it("dry-run 은 쓰지 않고 계획만", async () => {
    const r = await backfillUserRuns(db, "u1", runs(150), FieldValue, { apply: false });
    expect(r).toMatchObject({ newRuns: 150, total: 150, stamps: ["turquoise"] });
    expect(await user()).toBeUndefined();
    expect(await logCount()).toBe(0);
  });
});
