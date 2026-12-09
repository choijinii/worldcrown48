/**
 * Storage Rules — C-2 Crown Card (crown-cards/ path).
 *
 * Runs against the Storage emulator (CI: firebase emulators:exec --only
 * firestore,storage; locally needs Java 21). Posture (handoff 부록 C):
 * crown-cards PNGs are publicly readable (SNS/OG crawlers) but client writes
 * are denied — only onChampionConfirmed (admin SDK) uploads. All other Storage
 * paths are denied (whitelist).
 */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  it,
} from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { ref, uploadBytes, getBytes, deleteObject } from "firebase/storage";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]); // "‰PNG"
const CARD_PATH = "crown-cards/t1/voter1.png";
const OTHER_PATH = "user-uploads/voter1/avatar.png";

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "wc48-crown-storage",
    storage: {
      rules: readFileSync("storage.rules", "utf8"),
      host: "127.0.0.1",
      port: 9199,
    },
  });
});
afterAll(async () => testEnv.cleanup());
beforeEach(async () => testEnv.clearStorage());

async function seedCard(): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (c) => {
    await uploadBytes(ref(c.storage(), CARD_PATH), PNG);
  });
}

describe("crown-cards — public read", () => {
  it("lets an unauthenticated client read a Crown Card PNG (SNS/OG)", async () => {
    await seedCard();
    const storage = testEnv.unauthenticatedContext().storage();
    await assertSucceeds(getBytes(ref(storage, CARD_PATH)));
  });
});

describe("crown-cards — no client write (admin SDK only)", () => {
  it("DENIES an unauthenticated upload", async () => {
    const storage = testEnv.unauthenticatedContext().storage();
    await assertFails(uploadBytes(ref(storage, CARD_PATH), PNG));
  });

  it("DENIES an authenticated Voter upload (forgery block)", async () => {
    const storage = testEnv.authenticatedContext("voter1").storage();
    await assertFails(uploadBytes(ref(storage, CARD_PATH), PNG));
  });
});

describe("non-crown paths — denied (whitelist)", () => {
  it("DENIES reading an arbitrary non-crown path", async () => {
    const storage = testEnv.unauthenticatedContext().storage();
    await assertFails(getBytes(ref(storage, OTHER_PATH)));
  });

  it("DENIES writing an arbitrary non-crown path", async () => {
    const storage = testEnv.authenticatedContext("voter1").storage();
    await assertFails(uploadBytes(ref(storage, OTHER_PATH), PNG));
  });
});

// ─── IMAGE-1 PR 1 (원장 D-77) — 엔트리 그림 ───────────────────────────────
// drafts: 읽기 공개 · 쓰기/삭제 = 로그인(익명 아님) + 경로 uid == 나 + image/* + 10MB 이하
// tournaments: 읽기 공개 · 쓰기 금지(서버 함수 finalizeEntryImages 만)
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const DRAFT_IMG = "entry-images/drafts/host-1/d1/0.jpg";
const TOUR_IMG = "entry-images/tournaments/t1/0.jpg";
const google = (uid = "host-1") =>
  testEnv.authenticatedContext(uid, { firebase: { sign_in_provider: "google.com" } }).storage();
const jpeg = { contentType: "image/jpeg" };
/** 관리자 표시(custom claim admin: true)가 있는 구글 로그인 — firestore.rules 배너·운영자 알림과 같은 표시. */
const adminGoogle = (uid = "host-1") =>
  testEnv
    .authenticatedContext(uid, { admin: true, firebase: { sign_in_provider: "google.com" } })
    .storage();

async function seed(path: string): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (c) => {
    await uploadBytes(ref(c.storage(), path), JPG, jpeg);
  });
}

// D-77 보충(대표 2026-11-08): 그림 저장소 쓰기는 관리자만. MVP 1.5 때 일반 사용자에게 다시 연다.
describe("entry-images/drafts — 관리자 + 자기 uid 경로만", () => {
  it("① ALLOWS an admin uploading into their own uid path", async () => {
    await assertSucceeds(uploadBytes(ref(adminGoogle(), DRAFT_IMG), JPG, jpeg));
  });
  it("② DENIES a signed-in non-admin even in their own uid path (upload and delete)", async () => {
    await assertFails(uploadBytes(ref(google(), DRAFT_IMG), JPG, jpeg));
    await seed(DRAFT_IMG);
    await assertFails(deleteObject(ref(google(), DRAFT_IMG)));
  });
  it("③ DENIES an admin writing into someone else's uid path", async () => {
    await assertFails(uploadBytes(ref(adminGoogle("other"), DRAFT_IMG), JPG, jpeg));
  });
  it("DENIES uploading into someone else's uid path", async () => {
    await assertFails(uploadBytes(ref(google("other"), DRAFT_IMG), JPG, jpeg));
  });
  it("④ DENIES anonymous (guest) accounts — even with an admin flag", async () => {
    const anon = testEnv
      .authenticatedContext("host-1", { admin: true, firebase: { sign_in_provider: "anonymous" } })
      .storage();
    await assertFails(uploadBytes(ref(anon, DRAFT_IMG), JPG, jpeg));
  });
  it("DENIES signed-out upload", async () => {
    await assertFails(uploadBytes(ref(testEnv.unauthenticatedContext().storage(), DRAFT_IMG), JPG, jpeg));
  });
  it("DENIES a file over 10MB", async () => {
    const big = new Uint8Array(11 * 1024 * 1024);
    await assertFails(uploadBytes(ref(adminGoogle(), DRAFT_IMG), big, jpeg));
  });
  it("ALLOWS exactly 10MB", async () => {
    const ok = new Uint8Array(10 * 1024 * 1024);
    await assertSucceeds(uploadBytes(ref(adminGoogle(), DRAFT_IMG), ok, jpeg));
  });
  it("DENIES text/plain", async () => {
    await assertFails(uploadBytes(ref(adminGoogle(), DRAFT_IMG), JPG, { contentType: "text/plain" }));
  });
  it("ALLOWS the admin owner to delete; DENIES another admin's uid", async () => {
    await seed(DRAFT_IMG);
    await assertFails(deleteObject(ref(adminGoogle("other"), DRAFT_IMG)));
    await assertSucceeds(deleteObject(ref(adminGoogle(), DRAFT_IMG)));
  });
  it("⑤ ALLOWS public read (signed out)", async () => {
    await seed(DRAFT_IMG);
    await assertSucceeds(getBytes(ref(testEnv.unauthenticatedContext().storage(), DRAFT_IMG)));
  });
});

describe("entry-images/tournaments — 서버 함수만 쓴다", () => {
  it("DENIES any client write (even the host)", async () => {
    await assertFails(uploadBytes(ref(google(), TOUR_IMG), JPG, jpeg));
    await assertFails(uploadBytes(ref(testEnv.unauthenticatedContext().storage(), TOUR_IMG), JPG, jpeg));
  });
  it("DENIES client delete", async () => {
    await seed(TOUR_IMG);
    await assertFails(deleteObject(ref(google(), TOUR_IMG)));
  });
  it("ALLOWS public read (signed out)", async () => {
    await seed(TOUR_IMG);
    await assertSucceeds(getBytes(ref(testEnv.unauthenticatedContext().storage(), TOUR_IMG)));
  });
});

// ─── PITCH-2 PR A · 추가 지시 ② — 히어로 홍보 장(우리가 만든 영상 파일 + 정지 그림) ──────────
// pitch/promo/: 읽기 공개(홈은 로그인 전에 본다) · 쓰기 = 관리자만(코티오가 올린다 · 올리는 화면 없음)
const PROMO_VIDEO = "pitch/promo/launch.mp4";
const PROMO_POSTER = "pitch/promo/launch.jpg";
const mp4 = { contentType: "video/mp4" };

describe("pitch/promo — 읽기 공개 · 쓰기 관리자만", () => {
  it("ALLOWS anyone (signed out) to read the promo video and poster", async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await uploadBytes(ref(c.storage(), PROMO_VIDEO), JPG, mp4);
      await uploadBytes(ref(c.storage(), PROMO_POSTER), JPG, jpeg);
    });
    const anon = testEnv.unauthenticatedContext().storage();
    await assertSucceeds(getBytes(ref(anon, PROMO_VIDEO)));
    await assertSucceeds(getBytes(ref(anon, PROMO_POSTER)));
  });
  it("ALLOWS an admin to upload an mp4 and a poster image", async () => {
    await assertSucceeds(uploadBytes(ref(adminGoogle(), PROMO_VIDEO), JPG, mp4));
    await assertSucceeds(uploadBytes(ref(adminGoogle(), PROMO_POSTER), JPG, jpeg));
  });
  it("DENIES signed-out, a signed-in fan, and an anonymous account with an admin flag", async () => {
    await assertFails(uploadBytes(ref(testEnv.unauthenticatedContext().storage(), PROMO_VIDEO), JPG, mp4));
    await assertFails(uploadBytes(ref(google("fan"), PROMO_VIDEO), JPG, mp4));
    const anon = testEnv
      .authenticatedContext("host-1", { admin: true, firebase: { sign_in_provider: "anonymous" } })
      .storage();
    await assertFails(uploadBytes(ref(anon, PROMO_VIDEO), JPG, mp4));
  });
  it("DENIES a fan deleting a promo file; ALLOWS an admin", async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await uploadBytes(ref(c.storage(), PROMO_VIDEO), JPG, mp4);
    });
    await assertFails(deleteObject(ref(google("fan"), PROMO_VIDEO)));
    await assertSucceeds(deleteObject(ref(adminGoogle(), PROMO_VIDEO)));
  });
  it("DENIES non-video/image content types even for an admin", async () => {
    await assertFails(uploadBytes(ref(adminGoogle(), "pitch/promo/x.html"), JPG, { contentType: "text/html" }));
  });
  it("DENIES other pitch/ folders (whitelist stays closed)", async () => {
    await assertFails(uploadBytes(ref(adminGoogle(), "pitch/other/launch.mp4"), JPG, mp4));
    await assertFails(getBytes(ref(testEnv.unauthenticatedContext().storage(), "pitch/other/launch.mp4")));
  });
});

// LOCKER-1 PR A — 라커룸 프로필 사진.
//   users/{uid}/avatar-upload : 본인(구글 · 익명 아님)만 올리고 지운다 · jpg · png · webp · 2MB 이하 · 읽기 본인
//   users/{uid}/avatar.jpg    : 읽기 본인 · 쓰기 금지(setAvatar 함수가 256×256 으로 줄여 쓴다)
describe("users/{uid} — 프로필 사진", () => {
  const UP = "users/fan-1/avatar-upload";
  const AV = "users/fan-1/avatar.jpg";
  const png = { contentType: "image/png" };
  const webp = { contentType: "image/webp" };
  it("본인은 jpg · png · webp 원본을 올리고 지운다", async () => {
    await assertSucceeds(uploadBytes(ref(google("fan-1"), UP), JPG, jpeg));
    await assertSucceeds(uploadBytes(ref(google("fan-1"), UP), PNG, png));
    await assertSucceeds(uploadBytes(ref(google("fan-1"), UP), JPG, webp));
    await assertSucceeds(deleteObject(ref(google("fan-1"), UP)));
  });
  it("2MB 넘으면 · 그림이 아니면(gif 포함) 거부", async () => {
    await assertFails(uploadBytes(ref(google("fan-1"), UP), new Uint8Array(2 * 1024 * 1024 + 1), jpeg));
    await assertFails(uploadBytes(ref(google("fan-1"), UP), JPG, { contentType: "text/html" }));
    await assertFails(uploadBytes(ref(google("fan-1"), UP), JPG, { contentType: "image/gif" }));
  });
  it("남의 사진 자리 · 익명 · 로그인 안 함은 거부", async () => {
    await assertFails(uploadBytes(ref(google("fan-2"), UP), JPG, jpeg));
    const anon = testEnv.authenticatedContext("fan-1", { firebase: { sign_in_provider: "anonymous" } }).storage();
    await assertFails(uploadBytes(ref(anon, UP), JPG, jpeg));
    await assertFails(uploadBytes(ref(testEnv.unauthenticatedContext().storage(), UP), JPG, jpeg));
    await seed(UP);
    await assertFails(deleteObject(ref(google("fan-2"), UP)));
  });
  it("줄인 사진(avatar.jpg)은 본인만 읽고 · 아무도 직접 쓰지 못한다", async () => {
    await seed(AV);
    await assertSucceeds(getBytes(ref(google("fan-1"), AV)));
    await assertFails(getBytes(ref(google("fan-2"), AV)));
    await assertFails(getBytes(ref(testEnv.unauthenticatedContext().storage(), AV)));
    await assertFails(uploadBytes(ref(google("fan-1"), AV), JPG, jpeg));
    await assertFails(deleteObject(ref(google("fan-1"), AV)));
  });
  it("users/ 아래 다른 이름은 닫혀 있다", async () => {
    await assertFails(uploadBytes(ref(google("fan-1"), "users/fan-1/other.jpg"), JPG, jpeg));
  });
});

// ─── PRESS-1 PR 3 — 기사 사진 ──────────────────────────────────────────────
// news-default: 추린 폴더 사진 — 읽기 공개 · 쓰기 금지(올리기 스크립트 = 관리 SDK 만)
// news-photos/uploads/{uid}: 직접 넣기 임시 자리 — 관리자 + 자기 uid + image/* + 10MB 이하
// news-photos/articles/{slug}: 직접 넣은 사진의 복사본 — 읽기 공개 · 쓰기 금지(콜러블만)
const NEWS_DEFAULT = "news-default/kpop/concert/flickr_a.jpg";
const NEWS_DEFAULT_THUMB = "news-default/kpop/concert/_t/kpop_concert_flickr_a.jpg";
const NEWS_TEMP = "news-photos/uploads/host-1/1-a.jpg";
const NEWS_ARTICLE = "news-photos/articles/20261127-a1b2c3/1.jpg";

describe("news-default — 폴더 사진", () => {
  it("누구나 읽는다(원본 · 사본 폴더)", async () => {
    await seed(NEWS_DEFAULT);
    await seed(NEWS_DEFAULT_THUMB);
    await assertSucceeds(getBytes(ref(testEnv.unauthenticatedContext().storage(), NEWS_DEFAULT)));
    await assertSucceeds(getBytes(ref(testEnv.unauthenticatedContext().storage(), NEWS_DEFAULT_THUMB)));
  });
  it("관리자 브라우저도 못 쓰고 못 지운다", async () => {
    await assertFails(uploadBytes(ref(adminGoogle(), NEWS_DEFAULT), JPG, jpeg));
    await seed(NEWS_DEFAULT);
    await assertFails(deleteObject(ref(adminGoogle(), NEWS_DEFAULT)));
  });
});

describe("news-photos/uploads — 직접 넣기 임시 자리", () => {
  it("관리자는 자기 uid 자리에 그림을 올린다", async () => {
    await assertSucceeds(uploadBytes(ref(adminGoogle(), NEWS_TEMP), JPG, jpeg));
  });
  it("관리자가 아니면 · 남의 uid 자리면 · 익명이면 못 올린다", async () => {
    await assertFails(uploadBytes(ref(google(), NEWS_TEMP), JPG, jpeg));
    await assertFails(uploadBytes(ref(adminGoogle("other"), NEWS_TEMP), JPG, jpeg));
    const anon = testEnv.authenticatedContext("host-1", { admin: true, firebase: { sign_in_provider: "anonymous" } }).storage();
    await assertFails(uploadBytes(ref(anon, NEWS_TEMP), JPG, jpeg));
    await assertFails(uploadBytes(ref(testEnv.unauthenticatedContext().storage(), NEWS_TEMP), JPG, jpeg));
  });
  it("그림이 아니면 · 10MB 를 넘으면 못 올린다", async () => {
    await assertFails(uploadBytes(ref(adminGoogle(), NEWS_TEMP), JPG, { contentType: "application/pdf" }));
    await assertFails(uploadBytes(ref(adminGoogle(), NEWS_TEMP), new Uint8Array(11 * 1024 * 1024), jpeg));
  });
});

describe("news-photos/articles — 직접 넣은 사진의 복사본", () => {
  it("누구나 읽는다", async () => {
    await seed(NEWS_ARTICLE);
    await assertSucceeds(getBytes(ref(testEnv.unauthenticatedContext().storage(), NEWS_ARTICLE)));
  });
  it("관리자 브라우저도 못 쓰고 못 지운다(콜러블만)", async () => {
    await assertFails(uploadBytes(ref(adminGoogle(), NEWS_ARTICLE), JPG, jpeg));
    await seed(NEWS_ARTICLE);
    await assertFails(deleteObject(ref(adminGoogle(), NEWS_ARTICLE)));
  });
});
