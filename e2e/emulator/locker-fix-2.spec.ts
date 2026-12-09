/**
 * LOCKER-FIX-2 E2E — 표시 이름 띄어쓰기 · 프로필 사진 큰 파일 (지시서 §10 · 설계 docs/superpowers/specs/2026-12-09-locker-fix-2-design.md).
 *
 * 에뮬레이터(auth · firestore · storage · functions) 위에서 구글 계정처럼 메일이 있는 보통 팬으로 로그인한다.
 *   ① `Jinii Choi` · `Hyunjin Choi` · `최 현진` 저장 → 새로 고침 뒤에도 그대로 · 메뉴바 알약도 같이 바뀜
 *   ② 구글 이름(띄어쓰기 있음 · 시험 계정은 Google Fan)을 그대로 [저장] 할 수 있다
 *   ③ `  Jinii   Choi  ` → `Jinii Choi` · 1자 · 25자 · 특수문자는 지금처럼 막힘
 *   ④ 2.8MB · 9MB · 20MB 사진 → 올라가는 파일은 긴 변 512 JPEG · 2MB 미만 · 동그라미와 메뉴바 알약에 보임
 *   ⑤ 21MB → 오류 안내 · 그림이 아닌 파일 → 오류 안내(아무 말 없이 멈추지 않는다)
 *   ⑥ 세로로 찍은 휴대폰 사진(방향 꼬리표)이 눕지 않는다
 *   ⑦ 1440 · 390 캡처
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { adminApp, collectConsoleErrors, db, expectNoConsoleErrors, expectNoForbiddenWords, fixture, resetEmulators } from "./helpers";
import { jpegSize, padJpeg, withOrientation } from "./jpegPad";

const FAN = { uid: "locker-fix2-fan", email: "fan.fix2@example.com", displayName: "Google Fan" };
const MB = 1024 * 1024;
const NAME_RULE = "2~24자 · 한글, 영문, 숫자만 쓸 수 있어요.";

const EVIDENCE = join(__dirname, "..", "..", "outputs", "locker-fix-2-evidence");

/** 캡처 — 시험 보고서에 붙이고, 대표가 볼 수 있게 outputs/locker-fix-2-evidence/ 에도 둔다. */
async function shot(page: Page, name: string) {
  const body = await page.screenshot({ fullPage: true });
  await test.info().attach(name, { body, contentType: "image/png" });
  mkdirSync(EVIDENCE, { recursive: true });
  writeFileSync(join(EVIDENCE, `${name}.png`), body);
}

async function signInFan(page: Page) {
  const token = await adminApp().auth().createCustomToken(FAN.uid);
  await page.waitForFunction(() => typeof (window as unknown as { __wc48SignIn?: unknown }).__wc48SignIn === "function");
  await page.evaluate(async (t) => {
    await (window as unknown as { __wc48SignIn: (x: string) => Promise<unknown> }).__wc48SignIn(t);
  }, token);
}

/**
 * 브라우저가 Storage 로 보내는 사진(avatar-upload) 본문을 그대로 받아 둔다 — 줄인 파일의 가로 · 세로 · 크기를 보려고.
 * (올린 원본 자리는 setAvatar 함수가 곧바로 지우므로 Storage 에서 다시 읽을 수 없다.)
 */
async function recordAvatarUploads(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __avatarUploads: string[] };
    w.__avatarUploads = [];
    const open = XMLHttpRequest.prototype.open;
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (this: XMLHttpRequest & { __url?: string }, method: string, url: string | URL, ...rest: unknown[]) {
      this.__url = String(url);
      return (open as (...a: unknown[]) => void).call(this, method, url, ...rest);
    } as typeof XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.send = function (this: XMLHttpRequest & { __url?: string }, body?: Document | XMLHttpRequestBodyInit | null) {
      if (body && /avatar-upload/.test(decodeURIComponent(this.__url ?? ""))) {
        void new Response(body as BodyInit).arrayBuffer().then((ab) => {
          let s = "";
          const bytes = new Uint8Array(ab);
          for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          w.__avatarUploads.push(btoa(s));
        });
      }
      return send.call(this, body);
    };
  });
}

/** 받아 둔 올리기 본문에서 JPEG 만 꺼낸다(본문 = 설명 조각 + 그림 조각). */
async function uploadedJpegs(page: Page): Promise<Buffer[]> {
  const list = await page.evaluate(() => (window as unknown as { __avatarUploads: string[] }).__avatarUploads);
  return list
    .map((b64) => Buffer.from(b64, "base64"))
    .map((body) => body.subarray(body.indexOf(Buffer.from([0xff, 0xd8, 0xff]))))
    .filter((b) => b.length > 3);
}

async function openLocker(page: Page) {
  await page.goto("/account?lang=ko");
  await signInFan(page);
  await expect(page.getByTestId("locker-account")).toBeVisible();
  await page.getByRole("button", { name: /Reject non-essential/ }).click();
}

const userDoc = async () => (await db().doc(`users/${FAN.uid}`).get()).data();

async function saveName(page: Page, name: string) {
  await page.getByTestId("locker-name-input").fill(name);
  await page.getByTestId("locker-name-save").click();
}

/** 시험 그림(1600×900 · 27KB)으로 만든 파일을 시험 결과 폴더에 쓴다. */
function makeFile(name: string, bytes: Buffer): string {
  const path = test.info().outputPath(name);
  writeFileSync(path, bytes);
  return path;
}
const base = () => readFileSync(fixture("01.jpg"));

test.beforeEach(async () => {
  await resetEmulators();
  const auth = adminApp().auth();
  await auth.deleteUser(FAN.uid).catch(() => undefined);
  await auth.createUser({ uid: FAN.uid, email: FAN.email, emailVerified: true, displayName: FAN.displayName });
  for (const [id, ko, order] of [["KPOP", "K-POP", 1], ["CREATOR", "CREATOR", 2]] as const) {
    await db().collection("categories").doc(id).set({ name: { ko, en: ko, es: ko }, status: "live", phase: 1, order });
  }
});

test("① 띄어쓰기 있는 이름 — Jinii Choi · Hyunjin Choi · 최 현진 저장 → 새로 고침 뒤에도 그대로 · 메뉴바 알약", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await openLocker(page);
  for (const name of ["Jinii Choi", "Hyunjin Choi", "최 현진"]) {
    await saveName(page, name);
    await expect(page.getByTestId("locker-name-error")).toHaveCount(0);
    await expect.poll(async () => (await userDoc())?.displayName).toBe(name);
    await expect(page.getByTestId("locker-pill")).toContainText(name);
    await expect(page.getByTestId("user-avatar")).toContainText(name);
    await page.reload();
    await expect(page.getByTestId("locker-account")).toBeVisible();
    await expect(page.getByTestId("locker-name-input")).toHaveValue(name);
    await expect(page.getByTestId("locker-pill")).toContainText(name);
    await expect(page.getByTestId("user-avatar")).toContainText(name);
  }
  await expectNoForbiddenWords(page);
  await shot(page, "fix2-name-saved-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("locker-name-input")).toHaveValue("최 현진");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await shot(page, "fix2-name-saved-390");
  await expectNoConsoleErrors(errors);
});

test("② 구글 이름(띄어쓰기 있음 · Google Fan)이 칸에 그대로 들어와 있을 때 바로 [저장] 된다", async ({ page }) => {
  await openLocker(page);
  await expect(page.getByTestId("locker-name-input")).toHaveValue("Google Fan");
  await page.getByTestId("locker-name-save").click();
  await expect(page.getByTestId("locker-name-error")).toHaveCount(0);
  await expect.poll(async () => (await userDoc())?.displayName).toBe("Google Fan");
});

test("③ 앞뒤 · 이어진 공백은 정리해서 저장 · 1자 · 25자 · 특수문자는 지금처럼 막힌다", async ({ page }) => {
  await openLocker(page);
  await saveName(page, "  Jinii   Choi  ");
  await expect.poll(async () => (await userDoc())?.displayName).toBe("Jinii Choi");
  await expect(page.getByTestId("locker-name-input")).toHaveValue("Jinii Choi");
  await expect(page.getByTestId("locker-pill")).toContainText("Jinii Choi");

  await saveName(page, "가");
  await expect(page.getByTestId("locker-name-error")).toHaveText("2자 이상 써 주세요.");
  await saveName(page, "Jinii!");
  await expect(page.getByTestId("locker-name-error")).toHaveText(NAME_RULE);
  await shot(page, "fix2-name-error-1440");
  // 25자 — 칸이 24자에서 끊는다(maxLength · 지금 그대로). 25자 값 자체의 거절은 유닛 · 규칙 시험이 본다.
  await expect(page.getByTestId("locker-name-input")).toHaveAttribute("maxlength", "24");
  await page.getByTestId("locker-name-input").fill("");
  await page.getByTestId("locker-name-input").pressSequentially("a".repeat(12) + " " + "b".repeat(12));
  await expect(page.getByTestId("locker-name-input")).toHaveValue("a".repeat(12) + " " + "b".repeat(11));
  // 막힌 이름은 저장되지 않았다
  expect((await userDoc())?.displayName).toBe("Jinii Choi");
});

test("④ 2.8MB · 9MB · 20MB 사진 — 긴 변 512 JPEG 로 줄여 올라가고 동그라미 · 메뉴바 알약에 보인다", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectConsoleErrors(page);
  await recordAvatarUploads(page);
  await openLocker(page);
  const sizes: [string, number][] = [["2.8MB", Math.round(2.8 * MB)], ["9MB", 9 * MB], ["20MB", 20 * MB]];
  let lastStamp = 0;
  for (let i = 0; i < sizes.length; i++) {
    const [label, bytes] = sizes[i];
    const file = makeFile(`photo-${label}.jpg`, padJpeg(base(), bytes));
    await page.getByTestId("locker-photo-input").setInputFiles(file);
    await expect
      .poll(async () => (await userDoc())?.avatarUpdatedAt?.toMillis() ?? 0, { timeout: 60_000, message: `${label} 사진이 저장됨` })
      .toBeGreaterThan(lastStamp);
    lastStamp = (await userDoc())?.avatarUpdatedAt.toMillis();
    await expect(page.getByTestId("locker-photo-error")).toHaveCount(0);
    expect((await userDoc())?.avatarPath).toBe(`users/${FAN.uid}/avatar.jpg`);

    // 올라간 파일 = 줄인 것(원본이 아니다): 긴 변 512 · 2MB 미만
    const uploads = await uploadedJpegs(page);
    expect(uploads, `${label} — 올리기 ${i + 1}번`).toHaveLength(i + 1);
    const sent = uploads[i];
    expect(jpegSize(sent)).toEqual({ width: 512, height: 288 });
    expect(sent.length).toBeLessThan(2 * MB);
    expect(sent.length).toBeLessThan(300 * 1024);

    // 저장된 사진 = 정사각 256 JPEG · 2MB 미만 · 원본 자리는 비어 있다
    const [saved] = await adminApp().storage().bucket().file(`users/${FAN.uid}/avatar.jpg`).download();
    expect(jpegSize(saved)).toEqual({ width: 256, height: 256 });
    expect(saved.length).toBeLessThan(2 * MB);
    const [left] = await adminApp().storage().bucket().file(`users/${FAN.uid}/avatar-upload`).exists();
    expect(left).toBe(false);
    await expect(page.getByTestId("locker-pill").locator("img")).toBeVisible();
    await expect(page.getByTestId("user-avatar").locator("img")).toBeVisible();
  }
  await shot(page, "fix2-photo-uploaded-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("locker-pill").locator("img")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await shot(page, "fix2-photo-uploaded-390");
  await expectNoConsoleErrors(errors);
});

test("⑤ 21MB 사진 · 그림이 아닌 파일 — 오류 안내가 보이고 이전 사진은 그대로", async ({ page }) => {
  await recordAvatarUploads(page);
  await openLocker(page);
  await page.getByTestId("locker-photo-input").setInputFiles(makeFile("photo-21MB.jpg", padJpeg(base(), 21 * MB)));
  await expect(page.getByTestId("locker-photo-error")).toHaveText("20MB 이하 사진만 올릴 수 있어요.");
  await expectNoForbiddenWords(page);
  await shot(page, "fix2-photo-error-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("locker-photo-error")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await shot(page, "fix2-photo-error-390");
  await page.setViewportSize({ width: 1440, height: 900 });

  // 이름만 jpg 인 파일(그림이 아니다)
  await page.getByTestId("locker-photo-input").setInputFiles(makeFile("not-a-photo.jpg", Buffer.from("this is not a picture")));
  await expect(page.getByTestId("locker-photo-error")).toHaveText("jpg · png · webp 사진만 올릴 수 있어요.");
  // 받지 않는 형식(gif)
  await page.getByTestId("locker-photo-input").setInputFiles({ name: "a.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
  await expect(page.getByTestId("locker-photo-error")).toHaveText("jpg · png · webp 사진만 올릴 수 있어요.");

  // 아무것도 올라가지 않았다
  expect(await uploadedJpegs(page)).toHaveLength(0);
  expect((await userDoc())?.avatarPath).toBeUndefined();

  // 올바른 사진을 고르면 안내가 사라지고 올라간다
  await page.getByTestId("locker-photo-input").setInputFiles(fixture("01.jpg"));
  await expect.poll(async () => (await userDoc())?.avatarPath, { timeout: 60_000 }).toBe(`users/${FAN.uid}/avatar.jpg`);
  await expect(page.getByTestId("locker-photo-error")).toHaveCount(0);
});

test("⑥ 세로로 찍은 휴대폰 사진(방향 꼬리표 6)이 눕지 않는다 — 올라가는 파일이 세로", async ({ page }) => {
  await recordAvatarUploads(page);
  await openLocker(page);
  // 픽셀은 가로 1600×900 인데 "시계 방향으로 90도 돌려 보라"는 꼬리표가 붙은 사진 — 휴대폰을 세워 찍으면 이렇게 저장된다.
  const portrait = makeFile("portrait-exif6.jpg", padJpeg(withOrientation(base(), 6), 3 * MB));
  await page.getByTestId("locker-photo-input").setInputFiles(portrait);
  await expect.poll(async () => (await userDoc())?.avatarPath, { timeout: 60_000 }).toBe(`users/${FAN.uid}/avatar.jpg`);
  const [sent] = await uploadedJpegs(page);
  expect(jpegSize(sent)).toEqual({ width: 288, height: 512 });
  // 다시 저장한 파일에는 방향 꼬리표가 없다(픽셀이 이미 똑바로다)
  expect(sent.includes(Buffer.from("Exif\0\0", "latin1"))).toBe(false);
  await expect(page.getByTestId("locker-pill").locator("img")).toBeVisible();
  await shot(page, "fix2-photo-portrait-1440");
});
