/**
 * PRESS-1 PR 3 — 기사 사진 · 고친 판의 규칙(설계 5-1 · 5-3a · 5-7).
 *   news.photo · news.revisedAt: 서버(콜러블 · 트리거)만 쓴다 — 관리자 브라우저도 못 쓴다. 다른 칸 저장은 그대로.
 *   news_revisions/{slug}: 고친 판 — 관리자만 읽고 · 브라우저 쓰기는 아무도 못 함
 *   news_default_photos/{photoId}: 폴더 사진 기록 — 브라우저는 읽지도 쓰지도 못함(콜러블 · 스크립트만)
 *
 * Emulator-backed: run via `npm run test:rules`.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

let testEnv: RulesTestEnvironment;

const photo = {
  url: "https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg",
  author: "Jane",
  licenseName: "CC BY 2.0",
  licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
  sourcePageUrl: "https://www.flickr.com/photos/jane/1",
  isDefault: true,
  kind: "folder",
  photoId: "kpop_chart_a",
  keyword: "chart",
};

const article = (status: "draft" | "published") => ({
  slug: `press-${status}`,
  template: "column",
  status,
  origin: "cron_press",
  title: { ko: "제목", en: "Title", es: "Título" },
  subhead: { ko: "", en: "", es: "" },
  body: { ko: [{ type: "lead", text: "x" }], en: [], es: [] },
  evidence: { asOf: "now", stats: [] },
  category: "kpop",
  sources: [],
  photoKeyword: "chart",
  photo,
  publishedAt: null,
});

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "wc48-rules-press-photo",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(async () => testEnv?.cleanup());
beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "news/press-draft"), article("draft"));
    await setDoc(doc(db, "news/press-published"), article("published"));
    await setDoc(doc(db, "news_revisions/press-published"), { slug: "press-published", photo: { ...photo, photoId: "kpop_chart_b" } });
    await setDoc(doc(db, "news_default_photos/kpop_chart_a"), { category: "kpop", keyword: "chart", url: photo.url });
  });
});

const guest = () => testEnv.unauthenticatedContext().firestore();
const fan = () => testEnv.authenticatedContext("fan").firestore();
const admin = () => testEnv.authenticatedContext("op", { admin: true }).firestore();

describe("news — 사진 · 고친 시각은 서버만 쓴다", () => {
  it("관리자 브라우저는 사진 칸을 못 바꾼다(초안 · 발행 기사)", async () => {
    await assertFails(updateDoc(doc(admin(), "news/press-draft"), { photo: { ...photo, photoId: "x" } }));
    await assertFails(updateDoc(doc(admin(), "news/press-published"), { photo: { ...photo, photoId: "x" } }));
  });
  it("NEWS-9 — 관리자 브라우저는 사진 자리 · 폭 · 높이도 못 바꾼다(사진 칸 안 · 콜러블 setPressPhoto place 만)", async () => {
    await assertFails(updateDoc(doc(admin(), "news/press-draft"), { "photo.placement": "left" }));
    await assertFails(updateDoc(doc(admin(), "news/press-draft"), { "photo.width": 600, "photo.height": 900 }));
    await assertFails(updateDoc(doc(admin(), "news/press-published"), { "photo.placement": "right" }));
    await assertFails(updateDoc(doc(fan(), "news/press-draft"), { "photo.placement": "left" }));
  });
  it("관리자 브라우저는 고친 시각을 못 적는다", async () => {
    await assertFails(updateDoc(doc(admin(), "news/press-published"), { revisedAt: serverTimestamp() }));
  });
  it("사진이 이미 있는 기사의 글 저장은 그대로 된다", async () => {
    await assertSucceeds(updateDoc(doc(admin(), "news/press-draft"), { title: { ko: "새 제목", en: "New", es: "Nuevo" } }));
    await assertSucceeds(updateDoc(doc(admin(), "news/press-published"), { title: { ko: "새 제목", en: "New", es: "Nuevo" } }));
  });
  it("관리자 브라우저는 사진 칸이 든 새 초안을 못 만든다", async () => {
    await assertFails(setDoc(doc(admin(), "news/press-new"), { ...article("draft"), slug: "press-new" }));
    const { photo: _p, ...noPhoto } = article("draft");
    await assertSucceeds(setDoc(doc(admin(), "news/press-new"), { ...noPhoto, slug: "press-new" }));
  });
});

describe("news_revisions — 고친 판", () => {
  it("관리자만 읽는다", async () => {
    await assertSucceeds(getDoc(doc(admin(), "news_revisions/press-published")));
    await assertFails(getDoc(doc(fan(), "news_revisions/press-published")));
    await assertFails(getDoc(doc(guest(), "news_revisions/press-published")));
  });
  it("브라우저 쓰기는 관리자도 못 한다", async () => {
    await assertFails(setDoc(doc(admin(), "news_revisions/press-published"), { slug: "press-published", photo }));
    await assertFails(updateDoc(doc(admin(), "news_revisions/press-published"), { photo: null }));
    await assertFails(deleteDoc(doc(admin(), "news_revisions/press-published")));
    await assertFails(setDoc(doc(fan(), "news_revisions/x"), { slug: "x" }));
  });
});

describe("news_default_photos — 폴더 사진 기록", () => {
  it("브라우저는 관리자도 읽지도 쓰지도 못한다", async () => {
    await assertFails(getDoc(doc(admin(), "news_default_photos/kpop_chart_a")));
    await assertFails(getDoc(doc(guest(), "news_default_photos/kpop_chart_a")));
    await assertFails(setDoc(doc(admin(), "news_default_photos/kpop_chart_z"), { category: "kpop" }));
    await assertFails(deleteDoc(doc(admin(), "news_default_photos/kpop_chart_a")));
  });
});
