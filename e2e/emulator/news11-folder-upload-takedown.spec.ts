/**
 * NEWS-11 PR 2 — 새 폴더 올리기 · 출처 글 · 폴더 사진 내리기 (원장 D-166 · D-167 · D-77 · D-83 · 에뮬레이터만 — 실서비스에 닿지 않는다).
 *
 * 진짜 스크립트를 돌린다: scripts/ops/news-default-upload.mjs --apply · scripts/ops/news-default-takedown.mjs --apply
 *   ① 시험 폴더(21개 폴더 csv · 새 폴더 출처.txt · 파일 이름 "사진=…" · 겹친 폴더 · 맥 자모 분리 이름 · *_files · 출처 없음 — D-174 부터 출처 빈칸으로 올림)를 올림
 *      → 기록의 출처 글 · 겹친 폴더 id(/ → ~) · 출처 없는 사진은 안 올라감 · *_files 는 걷지 않음
 *   ② 새 폴더 사진을 기사 첫 사진 + 본문 사진(세 언어)으로 씀 → 내리기 → 기록 · 파일 지워짐 · 첫 사진은 같은 폴더 다른 사진 ·
 *      본문 사진도 같은 폴더 다른 사진 · 고친 판도
 *   ③ 같은 폴더에 남는 사진이 없는 사진을 내리면 본문 사진 조각이 세 판에서 빠진다
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { BUCKET, PROJECT_ID, adminApp, db, fixture, resetEmulators } from "./helpers";

const ROOT = join(__dirname, "..", "..");
const ENV = {
  ...process.env,
  FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  GCLOUD_PROJECT: PROJECT_ID,
  NEWS_DEFAULT_BUCKET: BUCKET,
  FIREBASE_ADMIN_SDK_KEY: "", // 실서비스 열쇠는 절대 쓰지 않는다
};
const run = (script: string, args: string[]) => execFileSync("node", [join(ROOT, "scripts", "ops", script), ...args], { env: ENV, encoding: "utf8" });

const NFD = (s: string) => s.normalize("NFD");
const RISING = "라이징스타2027/유사랑_이즈나";
const idOf = (kw: string, file: string) => `kpop_${kw.replace(/\//g, "~")}_${file.replace(/\.[^.]+$/, "")}`;

function makeCandidates(): string {
  const dir = mkdtempSync(join(tmpdir(), "n11-candidates-"));
  const put = (rel: string, fix: string) => {
    const full = join(dir, rel);
    mkdirSync(join(full, ".."), { recursive: true });
    copyFileSync(fixture(fix), full);
  };
  // 21개 폴더(csv · CC) — 지금 방식 그대로
  put("kpop/chart/c1.jpg", "01.jpg");
  writeFileSync(join(dir, "kpop/chart/_sources.csv"), "file,title,creator,license,license_version,source,landing_url,query\nc1.jpg,T,Alice,by,2.0,flickr,https://f/1,q\n");
  // 겹친 새 폴더 · 출처.txt · 두 장
  put(`kpop/${RISING}/y1.jpg`, "02.jpg");
  put(`kpop/${RISING}/y2.jpg`, "03.jpg");
  writeFileSync(join(dir, `kpop/${RISING}/출처.txt`), "﻿\n인스타 @fanpage\n");
  // 맥 자모 분리 이름 폴더 · 파일 이름 출처(":" = 맥의 "/") · 출처 없는 사진 · 웹 페이지 저장 폴더
  put(`kpop/${NFD("카리나")}/${NFD("사진 = 빅히트 뮤직:넷플릭스01.jpg")}`, "04.jpg");
  put(`kpop/${NFD("카리나")}/nocredit.jpg`, "05.jpg");
  put("kpop/베스티/Instagram_files/z.jpg", "06.jpg");
  writeFileSync(join(dir, "kpop/베스티/Instagram.html"), "<html></html>");
  return dir;
}

const article = (slug: string, photo: unknown, body: unknown) => ({
  slug,
  status: "published",
  template: "column",
  origin: "cron_press",
  category: "kpop",
  photoKeyword: "chart",
  title: { ko: "t", en: "t", es: "t" },
  subhead: { ko: "", en: "", es: "" },
  photo,
  body,
});
const withPhoto = (p: unknown) => {
  const b = (l: string) => [{ type: "lead", text: l }, { type: "photo", photo: p }, { type: "closer", text: l }];
  return { ko: b("ko"), en: b("en"), es: b("es") };
};
const asArticlePhoto = (d: Record<string, unknown>) => ({
  url: d.url,
  author: "",
  licenseName: "",
  licenseUrl: "",
  sourcePageUrl: "",
  isDefault: false,
  kind: "folder",
  credit: d.credit,
  thumbUrl: d.thumbUrl,
  photoId: d.photoId,
  keyword: d.keyword,
});

test.beforeEach(async () => {
  await resetEmulators();
});

test("새 폴더 올리기 · 출처 글 · 내리기(첫 사진 · 본문 사진 · 고친 판)", async () => {
  test.setTimeout(240_000);
  const dir = makeCandidates();

  // 미리 보기 — 아무것도 올리지 않는다
  const preview = run("news-default-upload.mjs", ["--dir", dir]);
  expect(preview).toContain(`kpop/${RISING} | 2 | 0 | 2 | 0 | 0 | 0 |`);
  expect(preview).toContain("kpop/카리나 | 2 | 1 | 0 | 0 | 1 | 0 | 출처 빈칸: nocredit.jpg"); // D-174 — 출처가 없어도 올림
  expect(preview).toContain("kpop/chart | 1 | 0 | 0 | 1 | 0 | 0 |");
  expect(preview).not.toContain("Instagram_files");
  expect((await db().collection("news_default_photos").get()).size).toBe(0);

  // ① 올림(에뮬레이터)
  run("news-default-upload.mjs", ["--dir", dir, "--apply"]);
  const photos = db().collection("news_default_photos");
  const y1 = (await photos.doc(idOf(RISING, "y1.jpg")).get()).data()!;
  expect(y1).toMatchObject({ keyword: RISING, credit: "인스타 @fanpage", licenseName: "", category: "kpop" });
  const k = (await photos.doc(idOf("카리나", "사진 = 빅히트 뮤직:넷플릭스01.jpg")).get()).data()!;
  expect(k.credit).toBe("빅히트 뮤직/넷플릭스");
  expect(k.keyword).toBe("카리나"); // 표준 한글
  expect((await photos.doc("kpop_chart_c1").get()).get("licenseName")).toBe("CC BY 2.0");
  expect((await photos.get()).size).toBe(5); // c1 · y1 · y2 · 카리나 두 장 (nocredit 은 출처 빈칸으로 — D-174 · *_files 없음)
  const blank = (await photos.doc(idOf("카리나", "nocredit.jpg")).get()).data()!;
  expect(blank).toMatchObject({ credit: "", licenseName: "" });
  const bucket = adminApp().storage().bucket();
  const [y1Files] = await bucket.getFiles({ prefix: `news-default/kpop/${RISING}/` });
  expect(y1Files.map((f) => f.name).sort()).toEqual(
    [`news-default/kpop/${RISING}/_d/${idOf(RISING, "y1.jpg")}.jpg`, `news-default/kpop/${RISING}/_d/${idOf(RISING, "y2.jpg")}.jpg`, `news-default/kpop/${RISING}/_t/${idOf(RISING, "y1.jpg")}.jpg`, `news-default/kpop/${RISING}/_t/${idOf(RISING, "y2.jpg")}.jpg`, `news-default/kpop/${RISING}/y1.jpg`, `news-default/kpop/${RISING}/y2.jpg`].sort(),
  );

  // ② y1 을 첫 사진 + 본문 사진으로 쓰는 기사 · 고친 판 → 내리기
  const y2 = (await photos.doc(idOf(RISING, "y2.jpg")).get()).data()!;
  await db().collection("news").doc("20261218-aaaaa1").set(article("20261218-aaaaa1", asArticlePhoto(y1), withPhoto(asArticlePhoto(y1))));
  await db().collection("news_revisions").doc("20261218-aaaaa1").set({ body: withPhoto(asArticlePhoto(y1)), photo: asArticlePhoto(y1) });
  const plan = run("news-default-takedown.mjs", [idOf(RISING, "y1.jpg")]);
  expect(plan).toContain("기사 20261218-aaaaa1");
  run("news-default-takedown.mjs", [idOf(RISING, "y1.jpg"), "--apply"]);
  expect((await photos.doc(idOf(RISING, "y1.jpg")).get()).exists).toBe(false);
  const [left] = await bucket.getFiles({ prefix: `news-default/kpop/${RISING}/` });
  expect(left.some((f) => f.name.includes("y1"))).toBe(false);
  const a = (await db().collection("news").doc("20261218-aaaaa1").get()).data()!;
  expect(a.photo.photoId).toBe(y2.photoId);
  for (const l of ["ko", "en", "es"]) expect(a.body[l][1].photo.photoId).toBe(y2.photoId);
  const r = (await db().collection("news_revisions").doc("20261218-aaaaa1").get()).data()!;
  expect(r.photo.photoId).toBe(y2.photoId);
  expect(r.body.ko[1].photo.photoId).toBe(y2.photoId);

  // ③ 같은 폴더에 남는 사진이 없는 y2 를 내리면 본문 사진 조각이 빠진다(첫 사진은 default 폴더가 없어 비움)
  run("news-default-takedown.mjs", [idOf(RISING, "y2.jpg"), "--apply"]);
  const b = (await db().collection("news").doc("20261218-aaaaa1").get()).data()!;
  for (const l of ["ko", "en", "es"]) expect(b.body[l].map((x: { type: string }) => x.type)).toEqual(["lead", "closer"]);
  expect(b.photo).toBeUndefined();
});
