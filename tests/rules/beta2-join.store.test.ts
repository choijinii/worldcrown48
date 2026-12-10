/**
 * BETA-GATE-3 — 로그인한 계정의 메일로 하는 자동 베타 신청 · 에뮬레이터 통합.
 *
 * 콜러블 joinBeta2 가 부르는 joinBeta2Core · isBeta2Applicant 를 진짜 Firestore(에뮬레이터)에 대고 돌린다. 지키는 것:
 *   · 로그인 뒤 자동 베타 신청이 신청 명단(beta2Applicants)과 통과 명단(config/betaAllowlist)에 **함께** 들어간다
 *   · 메일 칸으로 먼저 신청한 분은 문서가 하나 그대로다(대문자가 섞여도)
 *   · 시험 메일 계정은 시험 모음에만 · 익명 계정은 아무것도 쓰지 못한다
 *   · 브라우저는 여전히 신청 명단 · 통과 명단을 읽지 못한다 — 신청 여부는 함수로만 알 수 있다
 *
 * Emulator-backed: run via `npm run test:rules` (wraps firebase emulators:exec).
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc } from "firebase/firestore";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import {
  BETA2_COLLECTION,
  BETA2_TEST_COLLECTION,
  BETA_ALLOWLIST_PATH,
  Beta2AuthError,
  isBeta2Applicant,
  joinBeta2Core,
  registerBeta2Core,
} from "../../functions/src/core/beta2Core";
import { waitlistDocId } from "../../functions/src/core/waitlistCore";

const PROJECT_ID = "wc48-rules-beta2-join";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";

let testEnv: RulesTestEnvironment;
let adminApp: App;
let db: Firestore;

const deps = {
  serverTime: () => FieldValue.serverTimestamp(),
  arrayUnion: (...values: string[]) => FieldValue.arrayUnion(...values),
};
const google = (uid: string, email: string) => ({
  uid,
  token: { email, email_verified: true, firebase: { sign_in_provider: "google.com" } },
});
const allowlist = async () => (await db.doc(BETA_ALLOWLIST_PATH).get()).get("emails") as string[];
const applicantCount = async (col = BETA2_COLLECTION) => (await db.collection(col).get()).size;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
  adminApp = initializeApp({ projectId: PROJECT_ID }, "beta2-join-test");
  db = getFirestore(adminApp);
});
afterAll(async () => {
  await testEnv?.cleanup();
  if (adminApp) await deleteApp(adminApp);
});
beforeEach(async () => {
  await testEnv.clearFirestore();
  await db.doc(BETA_ALLOWLIST_PATH).set({ emails: ["first.tester@example.com"] });
});

describe("로그인 뒤 자동 베타 신청", () => {
  it("새 계정 → 신청 명단과 통과 명단에 함께 들어간다 · 그 뒤로는 신청한 사람이다", async () => {
    expect(await isBeta2Applicant(db, "fan@example.com")).toBe(false);
    expect(await joinBeta2Core(db, google("u1", "Fan@Example.com"), { lang: "en" }, deps)).toEqual({ status: "registered" });

    const snap = await db.collection(BETA2_COLLECTION).doc(waitlistDocId("fan@example.com")).get();
    expect(snap.get("email")).toBe("fan@example.com");
    expect(snap.get("lang")).toBe("en");
    expect(snap.get("createdAt").toMillis()).toBeGreaterThan(Date.now() - 60_000);
    expect(await allowlist()).toEqual(["first.tester@example.com", "fan@example.com"]);
    expect(await isBeta2Applicant(db, "fan@example.com")).toBe(true);
  });

  it("메일 칸으로 먼저 신청한 분이 그 계정으로 로그인 → duplicate · 문서 하나 · 통과 명단에 한 번만", async () => {
    await registerBeta2Core(db, { email: "fan@example.com" }, deps);
    expect(await joinBeta2Core(db, google("u1", "FAN@example.com"), {}, deps)).toEqual({ status: "duplicate" });
    expect(await applicantCount()).toBe(1);
    expect(await allowlist()).toEqual(["first.tester@example.com", "fan@example.com"]);
  });

  it("다른 계정으로 로그인 → 그 계정의 메일로 한 번 더 신청된다(적은 메일의 신청은 그대로)", async () => {
    await registerBeta2Core(db, { email: "typed@example.com" }, deps);
    expect(await joinBeta2Core(db, google("u2", "other@example.com"), {}, deps)).toEqual({ status: "registered" });
    expect(await applicantCount()).toBe(2);
    expect(await allowlist()).toEqual(["first.tester@example.com", "typed@example.com", "other@example.com"]);
  });

  it("시험 메일 계정은 시험 모음에만 · 통과 명단에 들어가지 않는다", async () => {
    await joinBeta2Core(db, google("u3", "e2e-join@wc48.test"), {}, deps);
    expect(await applicantCount()).toBe(0);
    expect(await applicantCount(BETA2_TEST_COLLECTION)).toBe(1);
    expect(await allowlist()).toEqual(["first.tester@example.com"]);
    expect(await isBeta2Applicant(db, "e2e-join@wc48.test")).toBe(true);
  });

  it("익명 계정 · 로그인 없음은 아무것도 쓰지 못한다", async () => {
    const anon = { uid: "anon1", token: { firebase: { sign_in_provider: "anonymous" } } };
    await expect(joinBeta2Core(db, anon, {}, deps)).rejects.toBeInstanceOf(Beta2AuthError);
    await expect(joinBeta2Core(db, undefined, {}, deps)).rejects.toBeInstanceOf(Beta2AuthError);
    expect(await applicantCount()).toBe(0);
    expect(await allowlist()).toEqual(["first.tester@example.com"]);
  });
});

describe("브라우저는 여전히 명단을 읽지 못한다 — 신청 여부는 함수로만", () => {
  it("로그인한 본인도 자기 신청 문서 · 통과 명단을 읽을 수 없다", async () => {
    await joinBeta2Core(db, google("u1", "fan@example.com"), {}, deps);
    const client = testEnv.authenticatedContext("u1", { email: "fan@example.com", email_verified: true }).firestore();
    await assertFails(getDoc(doc(client, BETA2_COLLECTION, waitlistDocId("fan@example.com"))));
    await assertFails(getDoc(doc(client, BETA_ALLOWLIST_PATH)));
  });
});
