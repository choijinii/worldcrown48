/**
 * NEWS-3 PR 3b — 사설 · 기획 대화 기록(결정 R) · 설정창(결정 S)의 Firestore 규칙.
 * 대화 기록 · 설정 기록은 관리자만 읽는다 · 쓰기는 콜러블(admin SDK)만. 상한 칸 · 설정 문서는 브라우저 접근 0.
 *
 * Emulator-backed: run via `npm run test:rules` (wraps firebase emulators:exec).
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";

let testEnv: RulesTestEnvironment;
beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "wc48-rules-news-planning",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(async () => testEnv?.cleanup());
beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const p of ["news_planning/p1", "news_settings_log/l1", "news_planning_usage/2026-12-01", "news_proof_usage/2026-12-01", "config/newsTopics", "config/newsInterim"]) {
      await setDoc(doc(db, p), { x: 1 });
    }
  });
});
const admin = () => testEnv.authenticatedContext("op", { admin: true }).firestore();
const fan = () => testEnv.authenticatedContext("fan").firestore();

describe("대화 기록 · 설정 기록", () => {
  it("관리자는 읽는다 · 팬 · 손님은 못 읽는다", async () => {
    for (const p of ["news_planning/p1", "news_settings_log/l1"]) {
      await assertSucceeds(getDoc(doc(admin(), p)));
      await assertFails(getDoc(doc(fan(), p)));
      await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), p)));
    }
  });
  it("관리자도 브라우저로 쓰지 못한다(콜러블만)", async () => {
    for (const p of ["news_planning/p2", "news_settings_log/l2"]) await assertFails(setDoc(doc(admin(), p), { x: 2 }));
  });
});

describe("상한 칸 · 설정 문서 — 브라우저 접근 0", () => {
  it("관리자도 읽기 · 쓰기 0", async () => {
    for (const p of ["news_planning_usage/2026-12-01", "news_proof_usage/2026-12-01", "config/newsTopics", "config/newsInterim"]) {
      await assertFails(getDoc(doc(admin(), p)));
      await assertFails(setDoc(doc(admin(), p), { x: 2 }));
    }
  });
});
