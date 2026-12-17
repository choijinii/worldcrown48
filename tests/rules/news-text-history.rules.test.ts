/**
 * NEWS-8 PR 2 ③ — 저장 기록 news/{slug}/textHistory: 관리자만 읽는다 · 쓰기는 서버(트리거 · admin SDK)만.
 *
 * Emulator-backed: run via `npm run test:rules` (wraps firebase emulators:exec).
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from "firebase/firestore";

let testEnv: RulesTestEnvironment;
beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "wc48-rules-news-text-history",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(async () => testEnv?.cleanup());
const H = "news/20261215-a1b2c3/textHistory/h1";
beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "news/20261215-a1b2c3"), { status: "published", title: { ko: "t" } });
    await setDoc(doc(db, H), { savedAtMs: 1, title: { ko: "옛 글" } });
  });
});
const admin = () => testEnv.authenticatedContext("op", { admin: true }).firestore();
const fan = () => testEnv.authenticatedContext("fan").firestore();

describe("저장 기록", () => {
  it("관리자는 읽는다(한 건 · 목록)", async () => {
    await assertSucceeds(getDoc(doc(admin(), H)));
    await assertSucceeds(getDocs(collection(admin(), "news/20261215-a1b2c3/textHistory")));
  });
  it("발행된 기사라도 팬 · 손님은 기록을 못 읽는다", async () => {
    await assertFails(getDoc(doc(fan(), H)));
    await assertFails(getDocs(collection(fan(), "news/20261215-a1b2c3/textHistory")));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), H)));
  });
  it("관리자도 브라우저로 쓰거나 지우지 못한다(서버만)", async () => {
    await assertFails(setDoc(doc(admin(), "news/20261215-a1b2c3/textHistory/h2"), { savedAtMs: 2 }));
    await assertFails(setDoc(doc(admin(), H), { savedAtMs: 9 }));
    await assertFails(deleteDoc(doc(admin(), H)));
  });
});
