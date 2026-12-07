/**
 * beta2Applicants 규칙 — 브라우저는 읽기 · 쓰기 모두 못 한다 (LANDING-1 §4-8).
 *
 * 2차 베타 신청은 등록 함수 registerBeta2(Admin SDK)만 쓴다. 비로그인 · 익명 · 로그인 · 관리자 표지(admin 클레임)
 * 어느 쪽도 신청 명단(진짜 · 시험)을 만들거나 읽거나 고치거나 지우지 못한다.
 * 그리고 등록 함수의 저장 핵심(registerBeta2Core)을 진짜 Firestore(에뮬레이터)에 대고 돌린다 — 중복 · 동시 신청.
 *
 * Emulator-backed: run via `npm run test:rules` (wraps firebase emulators:exec).
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore as ClientFirestore,
} from "firebase/firestore";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import {
  BETA2_COLLECTION,
  BETA2_TEST_COLLECTION,
  BETA_ALLOWLIST_PATH,
  registerBeta2Core,
} from "../../functions/src/core/beta2Core";
import { waitlistDocId } from "../../functions/src/core/waitlistCore";

const PROJECT_ID = "wc48-rules-beta2";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";

let testEnv: RulesTestEnvironment;
let adminApp: App;
let db: Firestore;

const EMAIL = "fan@example.com";
const ID = waitlistDocId(EMAIL);
const deps = {
  serverTime: () => FieldValue.serverTimestamp(),
  arrayUnion: (...values: string[]) => FieldValue.arrayUnion(...values),
};

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
  adminApp = initializeApp({ projectId: PROJECT_ID }, "beta2-admin");
  db = getFirestore(adminApp);
});
afterAll(async () => {
  await testEnv?.cleanup();
  if (adminApp) await deleteApp(adminApp);
});
beforeEach(async () => {
  await testEnv.clearFirestore();
});

const contexts: Record<string, () => ClientFirestore> = {
  비로그인: () => testEnv.unauthenticatedContext().firestore() as unknown as ClientFirestore,
  익명: () =>
    testEnv.authenticatedContext("anon-1", { firebase: { sign_in_provider: "anonymous" } }).firestore() as unknown as ClientFirestore,
  로그인: () => testEnv.authenticatedContext("fan-1").firestore() as unknown as ClientFirestore,
  "관리자 표지": () => testEnv.authenticatedContext("admin-1", { admin: true }).firestore() as unknown as ClientFirestore,
};

describe("브라우저는 신청 명단을 읽지도 쓰지도 못한다", () => {
  for (const col of [BETA2_COLLECTION, BETA2_TEST_COLLECTION]) {
    for (const [who, ctx] of Object.entries(contexts)) {
      it(`${col} · ${who} — 생성 · 읽기 · 목록 · 수정 · 삭제 모두 거부`, async () => {
        await db.collection(col).doc(ID).set({ email: EMAIL, createdAt: FieldValue.serverTimestamp() });
        const c = ctx();
        await assertFails(setDoc(doc(c, col, "new-doc"), { email: "x@example.com", createdAt: serverTimestamp() }));
        await assertFails(getDoc(doc(c, col, ID)));
        await assertFails(getDocs(collection(c, col)));
        await assertFails(updateDoc(doc(c, col, ID), { email: "y@example.com" }));
        await assertFails(deleteDoc(doc(c, col, ID)));
      });
    }
  }
});

describe("registerBeta2Core — 진짜 Firestore(에뮬레이터)", () => {
  it("저장하고, 같은 메일은 duplicate — 문서는 하나", async () => {
    expect(await registerBeta2Core(db, { email: EMAIL, lang: "ko", utm: { source: "email" } }, deps)).toEqual({ status: "registered" });
    expect(await registerBeta2Core(db, { email: ` ${EMAIL.toUpperCase()} ` }, deps)).toEqual({ status: "duplicate" });
    const all = await db.collection(BETA2_COLLECTION).get();
    expect(all.size).toBe(1);
    const data = all.docs[0].data();
    expect(all.docs[0].id).toBe(ID);
    expect(data.email).toBe(EMAIL);
    expect(data.lang).toBe("ko");
    expect(data.first_utm_source).toBe("email");
    expect(data.createdAt.toMillis()).toBeGreaterThan(0);
    expect(data).not.toHaveProperty("founding_rank");
  });

  it("같은 메일이 동시에 5번 들어와도 한 번만 registered", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => registerBeta2Core(db, { email: EMAIL }, deps)),
    );
    expect(results.filter((r) => r.status === "registered")).toHaveLength(1);
    expect(results.filter((r) => r.status === "duplicate")).toHaveLength(4);
    expect((await db.collection(BETA2_COLLECTION).get()).size).toBe(1);
  });

  it("시험 메일은 시험 모음에만 — 진짜 명단은 비어 있다", async () => {
    await registerBeta2Core(db, { email: "e2e-1@wc48.test" }, deps);
    expect((await db.collection(BETA2_COLLECTION).get()).size).toBe(0);
    expect((await db.collection(BETA2_TEST_COLLECTION).get()).size).toBe(1);
  });
});

describe("신청이 저장되면 통과 명단에도 — 진짜 Firestore(에뮬레이터) · BETA-GATE-2 §3-1", () => {
  const list = async () => (await db.doc(BETA_ALLOWLIST_PATH).get()).get("emails") as string[] | undefined;
  const seedList = (emails: string[]) => db.doc(BETA_ALLOWLIST_PATH).set({ emails });

  it("신청 저장 + 명단 추가가 함께 일어난다 — 소문자로 · 앞서 있던 주소는 그대로", async () => {
    await seedList(["first@example.com"]);
    expect(await registerBeta2Core(db, { email: " Fan@Example.COM " }, deps)).toEqual({ status: "registered" });
    expect((await db.collection(BETA2_COLLECTION).doc(ID).get()).exists).toBe(true);
    expect(await list()).toEqual(["first@example.com", EMAIL]);
  });

  it("같은 메일로 다시 · 동시에 5번 신청해도 명단에는 한 번만", async () => {
    await seedList([]);
    await Promise.all(Array.from({ length: 5 }, () => registerBeta2Core(db, { email: EMAIL }, deps)));
    await registerBeta2Core(db, { email: EMAIL.toUpperCase() }, deps);
    expect(await list()).toEqual([EMAIL]);
  });

  it("이미 명단에 있는 주소(손으로 넣은 분)가 신청해도 명단은 그대로", async () => {
    await seedList([EMAIL]);
    expect(await registerBeta2Core(db, { email: EMAIL }, deps)).toEqual({ status: "registered" });
    expect(await list()).toEqual([EMAIL]);
  });

  it("다시 신청한 메일이 명단에 없으면 그때도 더한다 · 이미 있으면 그대로", async () => {
    await seedList(["first@example.com"]);
    // 명단 추가 없이 신청만 저장돼 있던 분.
    await db.collection(BETA2_COLLECTION).doc(ID).set({ email: EMAIL, createdAt: FieldValue.serverTimestamp() });
    expect(await registerBeta2Core(db, { email: EMAIL.toUpperCase() }, deps)).toEqual({ status: "duplicate" });
    expect(await list()).toEqual(["first@example.com", EMAIL]);
    expect(await registerBeta2Core(db, { email: EMAIL }, deps)).toEqual({ status: "duplicate" });
    expect(await list()).toEqual(["first@example.com", EMAIL]);
    expect((await db.collection(BETA2_COLLECTION).get()).size).toBe(1);
  });

  it("시험 메일은 다시 신청해도 명단에 들어가지 않는다", async () => {
    await seedList([]);
    await registerBeta2Core(db, { email: "e2e-1@wc48.test" }, deps);
    expect(await registerBeta2Core(db, { email: "e2e-1@wc48.test" }, deps)).toEqual({ status: "duplicate" });
    expect(await list()).toEqual([]);
  });

  it("시험 메일은 명단에 들어가지 않는다", async () => {
    await seedList([]);
    await registerBeta2Core(db, { email: "e2e-1@wc48.test" }, deps);
    expect(await list()).toEqual([]);
  });

  it("명단 문서가 없으면 만들지 않는다 — 신청은 저장된다", async () => {
    expect(await registerBeta2Core(db, { email: EMAIL }, deps)).toEqual({ status: "registered" });
    expect((await db.doc(BETA_ALLOWLIST_PATH).get()).exists).toBe(false);
    expect((await db.collection(BETA2_COLLECTION).doc(ID).get()).exists).toBe(true);
  });

  it("명단 추가가 실패해도 신청은 registered 로 돌아온다 — 실패는 알림으로", async () => {
    await seedList([]);
    const seen: unknown[] = [];
    const res = await registerBeta2Core(db, { email: EMAIL }, {
      ...deps,
      arrayUnion: () => {
        throw new Error("boom");
      },
      onAllowlistError: (err) => seen.push(err),
    });
    expect(res).toEqual({ status: "registered" });
    expect((await db.collection(BETA2_COLLECTION).doc(ID).get()).exists).toBe(true);
    expect(await list()).toEqual([]);
    expect(seen).toHaveLength(1);
  });

  it("브라우저는 여전히 명단을 읽지도 쓰지도 못한다 — 신청으로 들어간 뒤에도", async () => {
    await seedList([]);
    await registerBeta2Core(db, { email: EMAIL }, deps);
    for (const ctx of Object.values(contexts)) {
      const c = ctx();
      await assertFails(getDoc(doc(c, BETA_ALLOWLIST_PATH)));
      await assertFails(setDoc(doc(c, BETA_ALLOWLIST_PATH), { emails: ["x@example.com"] }));
      await assertFails(updateDoc(doc(c, BETA_ALLOWLIST_PATH), { emails: [] }));
    }
  });
});
