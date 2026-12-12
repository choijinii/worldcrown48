/**
 * LOCKER-1 PR A — 팬 프로필 `users/{uid}` · 소식 메일 기록 `users/{uid}/newsEmailLog/{id}` 규칙.
 *
 *   본인(구글 로그인 · 익명 아님)만 읽고 쓴다 · 남의 문서 ✕
 *   표시 이름 2~24자(공백 포함) · 한글 · 로마자 · 숫자 낱말 + 사이 띄어쓰기 한 칸(LOCKER-FIX-2) · 관심 카테고리 목록 20개 이하
 *   서버 전용 칸(avatarPath · avatarUpdatedAt · badges · completedRuns)은 브라우저가 만들거나 바꾸지 못한다
 *   profileCompletedAt = 이름 + 카테고리가 갖춰진 저장에서 request.time 으로 한 번 · 그 뒤 바꾸거나 지우지 못한다
 *   소식 메일을 바꾸면 newsEmailAt == request.time · 기록은 만들기만(고치기 · 지우기 ✕)
 *
 * Emulator-backed: run via `npm run test:rules`.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { DISPLAY_NAME_BAD, DISPLAY_NAME_OK, DISPLAY_NAME_RAW_ONLY_BAD } from "../../lib/locker/displayNameCases";
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

let testEnv: RulesTestEnvironment;

const fan = (uid = "fan-1") =>
  testEnv.authenticatedContext(uid, { firebase: { sign_in_provider: "google.com" } }).firestore();
const anon = (uid = "fan-1") =>
  testEnv.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore();

const base = (uid = "fan-1", extra: Record<string, unknown> = {}) => ({ uid, updatedAt: serverTimestamp(), ...extra });

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "wc48-rules-users-profile",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(async () => testEnv?.cleanup());
beforeEach(async () => testEnv.clearFirestore());

async function seed(uid: string, data: Record<string, unknown>) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `users/${uid}`), { uid, ...data });
  });
}

describe("users — 본인만", () => {
  it("본인은 만들고 읽는다", async () => {
    await assertSucceeds(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { displayName: "새벽별" })));
    await assertSucceeds(getDoc(doc(fan(), "users/fan-1")));
  });
  it("남의 문서는 읽지도 쓰지도 못한다", async () => {
    await seed("fan-2", { displayName: "하늘빛" });
    await assertFails(getDoc(doc(fan(), "users/fan-2")));
    await assertFails(setDoc(doc(fan(), "users/fan-2"), base("fan-2", { displayName: "가로채기" })));
    await assertFails(updateDoc(doc(fan(), "users/fan-2"), { displayName: "가로채기", updatedAt: serverTimestamp() }));
  });
  it("익명 계정 · 로그인 안 함은 못 쓴다", async () => {
    await assertFails(setDoc(doc(anon(), "users/fan-1"), base("fan-1", { displayName: "새벽별" })));
    await assertFails(setDoc(doc(testEnv.unauthenticatedContext().firestore(), "users/fan-1"), base()));
  });
  it("uid 칸이 문서와 다르면 거부 · updatedAt 은 서버 시각", async () => {
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-9")));
    await assertFails(setDoc(doc(fan(), "users/fan-1"), { uid: "fan-1", updatedAt: 1 }));
  });
  it("지우기는 브라우저가 못 한다(계정 삭제 함수만)", async () => {
    await seed("fan-1", { displayName: "새벽별" });
    await assertFails(deleteDoc(doc(fan(), "users/fan-1")));
  });
  it("모르는 칸은 거부", async () => {
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { role: "admin" })));
  });
});

describe("users — 표시 이름 · 관심 카테고리 모양", () => {
  // LOCKER-FIX-2 — 화면 검사(lib/locker/profile.ts)와 같은 예시 표. 낱말 사이 띄어쓰기 한 칸 허용.
  for (const ok of DISPLAY_NAME_OK) {
    it(`표시 이름 '${ok}' 허용`, async () => {
      await assertSucceeds(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { displayName: ok })));
    });
  }
  for (const bad of [...DISPLAY_NAME_BAD, ...DISPLAY_NAME_RAW_ONLY_BAD]) {
    it(`표시 이름 ${JSON.stringify(bad)} 거부`, async () => {
      await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { displayName: bad })));
    });
  }
  it("관심 카테고리 20개까지 · 21개 거부 · 목록 아니면 거부", async () => {
    const ids = Array.from({ length: 21 }, (_, i) => `C${i}`);
    await assertSucceeds(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { favoriteCategories: ids.slice(0, 20) })));
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { favoriteCategories: ids })));
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { favoriteCategories: "KPOP" })));
  });
});

describe("users — 서버 전용 칸", () => {
  for (const k of ["avatarPath", "avatarUpdatedAt", "badges", "completedRuns"]) {
    it(`${k} 를 만들 때 넣지 못한다`, async () => {
      await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { [k]: k === "badges" ? { navy: true } : 1 })));
    });
    it(`${k} 를 바꾸거나 지우지 못한다`, async () => {
      await seed("fan-1", { displayName: "새벽별", [k]: k === "badges" ? { turquoise: 1 } : "x" });
      await assertFails(updateDoc(doc(fan(), "users/fan-1"), { [k]: k === "badges" ? { navy: true } : "y", updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(fan(), "users/fan-1"), { [k]: deleteField(), updatedAt: serverTimestamp() }));
    });
  }
  it("서버 칸이 있어도 다른 칸은 고칠 수 있다", async () => {
    await seed("fan-1", { displayName: "새벽별", avatarPath: "users/fan-1/avatar.jpg", badges: { navy: true } });
    await assertSucceeds(updateDoc(doc(fan(), "users/fan-1"), { displayName: "하늘빛", updatedAt: serverTimestamp() }));
  });
});

describe("users — 개인 설정 마친 시각 한 번만", () => {
  it("이름 + 카테고리가 갖춰진 저장에서 서버 시각으로 찍힌다", async () => {
    await assertSucceeds(
      setDoc(doc(fan(), "users/fan-1"), base("fan-1", { displayName: "새벽별", favoriteCategories: ["KPOP"], profileCompletedAt: serverTimestamp() })),
    );
  });
  it("갖춰지지 않았으면 찍지 못한다 · 서버 시각이 아니면 거부", async () => {
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { displayName: "새벽별", profileCompletedAt: serverTimestamp() })));
    await assertFails(
      setDoc(doc(fan(), "users/fan-1"), base("fan-1", { displayName: "새벽별", favoriteCategories: [], profileCompletedAt: serverTimestamp() })),
    );
    await assertFails(
      setDoc(doc(fan(), "users/fan-1"), base("fan-1", { displayName: "새벽별", favoriteCategories: ["KPOP"], profileCompletedAt: 5 })),
    );
  });
  it("나중 저장(update)에서 처음 찍는 것도 된다", async () => {
    await seed("fan-1", { displayName: "새벽별" });
    await assertSucceeds(
      updateDoc(doc(fan(), "users/fan-1"), { favoriteCategories: ["KPOP"], profileCompletedAt: serverTimestamp(), updatedAt: serverTimestamp() }),
    );
  });
  it("한 번 찍히면 다시 찍거나 지우지 못한다", async () => {
    await seed("fan-1", { displayName: "새벽별", favoriteCategories: ["KPOP"], profileCompletedAt: new Date(0) });
    await assertFails(updateDoc(doc(fan(), "users/fan-1"), { profileCompletedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(fan(), "users/fan-1"), { profileCompletedAt: deleteField(), updatedAt: serverTimestamp() }));
    // 찍힌 뒤에도 이름 · 카테고리는 고칠 수 있다(시각은 그대로)
    await assertSucceeds(updateDoc(doc(fan(), "users/fan-1"), { favoriteCategories: ["CREATOR"], updatedAt: serverTimestamp() }));
  });
});

describe("users — 소식 메일", () => {
  it("켜고 끌 때 newsEmailAt 은 서버 시각", async () => {
    await assertSucceeds(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { newsEmail: true, newsEmailAt: serverTimestamp() })));
    await assertSucceeds(updateDoc(doc(fan(), "users/fan-1"), { newsEmail: false, newsEmailAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  });
  it("newsEmailAt 없이 바꾸거나 · 불리언이 아니면 거부", async () => {
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { newsEmail: true })));
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { newsEmail: "yes", newsEmailAt: serverTimestamp() })));
  });
});

describe("LOCKER-1 PR B — badgeSeen(축하 본 기록)은 본인 · completedRunLog 는 서버만", () => {
  it("본인은 badgeSeen 을 쓴다(배지 이름 목록 · 4개 이하)", async () => {
    await assertSucceeds(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { badgeSeen: ["turquoise"] })));
    await assertSucceeds(updateDoc(doc(fan(), "users/fan-1"), { badgeSeen: ["turquoise", "crimson", "amber", "navy"], updatedAt: serverTimestamp() }));
  });
  it("모르는 이름 · 5개 이상 · 목록 아님은 거부", async () => {
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { badgeSeen: ["gold"] })));
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { badgeSeen: ["turquoise", "crimson", "amber", "navy", "navy"] })));
    await assertFails(setDoc(doc(fan(), "users/fan-1"), base("fan-1", { badgeSeen: "turquoise" })));
  });
  it("completedRunLog 는 본인도 쓰거나 지우지 못한다(읽기만)", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users/fan-1/completedRunLog/p1"), { tournamentId: "t1", at: new Date(0) });
    });
    await assertSucceeds(getDoc(doc(fan(), "users/fan-1/completedRunLog/p1")));
    await assertFails(getDoc(doc(fan("fan-2"), "users/fan-1/completedRunLog/p1")));
    await assertFails(setDoc(doc(fan(), "users/fan-1/completedRunLog/p2"), { tournamentId: "t1", at: serverTimestamp() }));
    await assertFails(deleteDoc(doc(fan(), "users/fan-1/completedRunLog/p1")));
  });
});

describe("users/{uid}/newsEmailLog — 동의 기록은 만들기만", () => {
  const entry = (extra: Record<string, unknown> = {}) => ({ on: true, at: serverTimestamp(), lang: "ko", ...extra });
  it("본인은 기록을 남기고 읽는다", async () => {
    await assertSucceeds(addDoc(collection(fan(), "users/fan-1/newsEmailLog"), entry()));
    await assertSucceeds(setDoc(doc(fan(), "users/fan-1/newsEmailLog/a1"), entry({ on: false, lang: "es" })));
    await assertSucceeds(getDoc(doc(fan(), "users/fan-1/newsEmailLog/a1")));
  });
  it("남의 기록 · 익명 · 모양이 틀린 기록은 거부", async () => {
    await assertFails(addDoc(collection(fan(), "users/fan-2/newsEmailLog"), entry()));
    await assertFails(addDoc(collection(anon(), "users/fan-1/newsEmailLog"), entry()));
    await assertFails(addDoc(collection(fan(), "users/fan-1/newsEmailLog"), entry({ at: 1 })));
    await assertFails(addDoc(collection(fan(), "users/fan-1/newsEmailLog"), entry({ on: "y" })));
    await assertFails(addDoc(collection(fan(), "users/fan-1/newsEmailLog"), entry({ lang: "fr" })));
    await assertFails(addDoc(collection(fan(), "users/fan-1/newsEmailLog"), entry({ extra: 1 })));
  });
  it("고치거나 지우지 못한다", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users/fan-1/newsEmailLog/a1"), { on: true, at: new Date(0), lang: "ko" });
    });
    await assertFails(setDoc(doc(fan(), "users/fan-1/newsEmailLog/a1"), entry({ on: false })));
    await assertFails(deleteDoc(doc(fan(), "users/fan-1/newsEmailLog/a1")));
  });
});
