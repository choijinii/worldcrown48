/**
 * LOCKER-1 PR A E2E — 라커룸 틀 · 프로필 · 계정 설정 (설계 문서 docs/superpowers/specs/2026-11-30-locker-1-pr-a-design.md 시험 목록).
 *
 * 에뮬레이터(auth · firestore · storage · functions) 위에서 구글 계정처럼 메일이 있는 보통 팬으로 로그인한다.
 *   ① 로그인 전 라커룸 1440 · 390 — 새 문구 · 배너 2곳(로그인 유도) · 캡처
 *   ② 처음 온 팬 1440 · 390 — 프로필 칸 · 배너 2곳 기본 공지(누르지 않는 글자) · 프로필 칸 안 배너 0 · "기록이 보이지 않나요?" 숨김 · 캡처
 *   ③ 표시 이름 — 1자 오류 · 기호 오류 · 저장 → users/{uid} · 메뉴바 알약 이름
 *   ④ 관심 카테고리 저장 → 개인 설정 마친 시각 한 번 · "개인 설정을 마쳤어요"
 *   ⑤ 사진 올리기 → 256×256 JPEG · 알약 사진 · 지우기 → 첫 글자
 *   ⑥ 계정 설정 — 이메일 · [바꾸기] = 실제 쿠키 동의 창 · 소식 메일 켜고 끈 기록 2줄 · [보기] 5줄 · 정책 링크 2개
 *   ⑦ 로그아웃 — 확인 창 [취소] 그대로 · [로그아웃] → 로그인 전 라커룸
 */
import { expect, test, type Page } from "@playwright/test";
import { adminApp, collectConsoleErrors, db, expectNoConsoleErrors, expectNoForbiddenWords, fixture, resetEmulators } from "./helpers";

const FAN = { uid: "locker-fan-1", email: "fan.one@example.com", displayName: "Google Fan" };

async function shot(page: Page, name: string) {
  await test.info().attach(name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
}

async function signInFan(page: Page) {
  const token = await adminApp().auth().createCustomToken(FAN.uid);
  await page.waitForFunction(() => typeof (window as unknown as { __wc48SignIn?: unknown }).__wc48SignIn === "function");
  await page.evaluate(async (t) => {
    await (window as unknown as { __wc48SignIn: (x: string) => Promise<unknown> }).__wc48SignIn(t);
  }, token);
}

async function openLocker(page: Page, opts: { consent?: "reject" | "none" } = {}) {
  await page.goto("/account?lang=ko");
  await signInFan(page);
  await expect(page.getByTestId("locker-account")).toBeVisible();
  // 쿠키 동의 바가 화면 아래를 덮지 않게 "필수만"으로 닫는다(동의 저장 → 마지막 저장 날짜가 생긴다).
  if (opts.consent !== "none") await page.getByRole("button", { name: /Reject non-essential/ }).click();
}

test.beforeEach(async () => {
  await resetEmulators();
  const auth = adminApp().auth();
  await auth.deleteUser(FAN.uid).catch(() => undefined);
  await auth.createUser({ uid: FAN.uid, email: FAN.email, emailVerified: true, displayName: FAN.displayName });
  for (const [id, ko, order] of [["KPOP", "K-POP", 1], ["CREATOR", "CREATOR", 2]] as const) {
    await db().collection("categories").doc(id).set({ name: { ko, en: ko, es: ko }, status: "live", phase: 1, order });
  }
});

test("① 로그인 전 라커룸 — 새 문구 · 배너 2곳 · 1440 · 390", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto("/account?lang=ko");
  await page.getByRole("button", { name: /Reject non-essential/ }).click();
  const guest = page.getByTestId("locker-guest");
  await expect(guest).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "LOCKER ROOM" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "로그인하고 내 라커룸을 열어 보세요" })).toBeVisible();
  await expect(guest).toContainText("완주 기록 · 배지 · 크라운 카드를 한곳에서 볼 수 있어요.");
  await expect(page.getByTestId("locker-guest-relogin")).toContainText("같은 구글 계정으로 다시 로그인하면");
  for (const slot of ["locker-side", "locker-below"]) {
    await expect(page.locator(`[data-banner-slot="${slot}"]`)).toHaveAttribute("data-banner-source", "default");
  }
  const side = await page.locator('[data-banner-slot="locker-side"]').boundingBox();
  expect([side?.width, side?.height]).toEqual([300, 250]);
  await expectNoForbiddenWords(page);
  await shot(page, "locker-guest-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await shot(page, "locker-guest-390");
  await expectNoConsoleErrors(errors);
});

test("② 처음 온 팬 — 프로필 칸 · 배너 2곳 글자 · 프로필 칸 안 배너 0 · 1440 · 390", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await openLocker(page);
  const profile = page.getByTestId("locker-profile");
  await expect(profile.getByRole("heading", { name: "내 프로필" })).toBeVisible();
  await expect(page.getByTestId("locker-pill")).toContainText(FAN.displayName);
  await expect(profile).toContainText("라커룸에서 쓰는 내 이름이에요.");
  await expect(page.getByTestId("locker-cat-KPOP")).toBeVisible();
  // 배너 2곳 — 로그인 팬 기본 공지는 누르지 않는 글자(라커룸 자신을 가리키는 링크 ✕)
  for (const slot of ["locker-side", "locker-below"]) {
    const b = page.locator(`[data-banner-slot="${slot}"]`);
    await expect(b).toHaveAttribute("data-banner-source", "default");
    await expect(b).toContainText("대회를 마치면 크라운 카드가 생겨요");
    await expect(b.locator("a, button")).toHaveCount(0);
  }
  await expect(profile.locator("[data-banner-slot]")).toHaveCount(0);
  const side = await page.locator('[data-banner-slot="locker-side"]').boundingBox();
  expect([side?.width, side?.height]).toEqual([300, 250]);
  // "기록이 보이지 않나요?" — PR B: 0번 완주 · 배지 없음이면 보인다(대표 2026-11-30)
  await expect(page.getByTestId("locker-zero-hint")).toContainText("기록이 보이지 않나요?");
  await expectNoForbiddenWords(page);
  await shot(page, "locker-first-fan-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // 휴대폰 쌓는 순서: 프로필 → 뉴스 칸 → 맨 아래 배너
  const yProfile = (await profile.boundingBox())!.y;
  const yNews = (await page.getByTestId("locker-news").boundingBox())!.y;
  const below = await page.locator('[data-banner-slot="locker-below"]').boundingBox();
  expect(yProfile).toBeLessThan(yNews);
  expect(yNews).toBeLessThan(below!.y);
  expect([below?.width, below?.height]).toEqual([320, 100]);
  await shot(page, "locker-first-fan-390");
  await expectNoConsoleErrors(errors);
});

test("③ 표시 이름 — 짧음 · 기호 오류 · 저장하면 문서와 메뉴바 알약이 바뀐다", async ({ page }) => {
  await openLocker(page);
  const input = page.getByTestId("locker-name-input");
  await input.fill("가");
  await page.getByTestId("locker-name-save").click();
  await expect(page.getByTestId("locker-name-error")).toHaveText("2자 이상 써 주세요.");
  await input.fill("hi!"); // LOCKER-FIX-2 — 낱말 사이 띄어쓰기는 이제 된다(locker-fix-2.spec) · 기호는 그대로 막힌다
  await page.getByTestId("locker-name-save").click();
  await expect(page.getByTestId("locker-name-error")).toHaveText("2~24자 · 한글, 영문, 숫자만 쓸 수 있어요.");
  await input.fill("새벽별");
  await expect(page.getByTestId("locker-name-error")).toHaveCount(0);
  await page.getByTestId("locker-name-save").click();
  await expect.poll(async () => (await db().doc(`users/${FAN.uid}`).get()).data()?.displayName).toBe("새벽별");
  await expect(page.getByTestId("locker-pill")).toContainText("새벽별");
  await expect(page.getByTestId("user-avatar")).toContainText("새벽별");
  // 카테고리를 아직 안 골랐으니 마친 시각은 없다
  expect((await db().doc(`users/${FAN.uid}`).get()).data()?.profileCompletedAt).toBeUndefined();
});

test("④ 관심 카테고리 — 저장하면 개인 설정 마친 시각이 한 번 찍힌다", async ({ page }) => {
  await openLocker(page);
  await page.getByTestId("locker-name-input").fill("새벽별");
  await page.getByTestId("locker-name-save").click();
  await expect.poll(async () => (await db().doc(`users/${FAN.uid}`).get()).data()?.displayName).toBe("새벽별");
  await page.getByTestId("locker-cat-KPOP").click();
  await expect(page.getByTestId("locker-cat-KPOP")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("locker-categories-save").click();
  await expect(page.getByTestId("locker-profile-complete")).toHaveText("개인 설정을 마쳤어요");
  const first = (await db().doc(`users/${FAN.uid}`).get()).data();
  expect(first?.favoriteCategories).toEqual(["KPOP"]);
  expect(first?.profileCompletedAt).toBeTruthy();
  // 다시 저장해도 마친 시각은 그대로
  await page.getByTestId("locker-cat-CREATOR").click();
  await page.getByTestId("locker-categories-save").click();
  await expect.poll(async () => (await db().doc(`users/${FAN.uid}`).get()).data()?.favoriteCategories).toEqual(["KPOP", "CREATOR"]);
  const again = (await db().doc(`users/${FAN.uid}`).get()).data();
  expect(again?.profileCompletedAt.toMillis()).toBe(first?.profileCompletedAt.toMillis());
});

test("⑤ 사진 — 올리면 정사각 256 JPEG · 알약에 사진 · 지우면 첫 글자", async ({ page }) => {
  await openLocker(page);
  await page.getByTestId("locker-photo-input").setInputFiles(fixture("01.jpg"));
  await expect.poll(async () => (await db().doc(`users/${FAN.uid}`).get()).data()?.avatarPath, { timeout: 30_000 }).toBe(`users/${FAN.uid}/avatar.jpg`);
  const [bytes] = await adminApp().storage().bucket().file(`users/${FAN.uid}/avatar.jpg`).download();
  expect(bytes.subarray(0, 3).toString("hex")).toBe("ffd8ff");
  const { width, height } = jpegSize(bytes);
  expect([width, height]).toEqual([256, 256]);
  const [uploadLeft] = await adminApp().storage().bucket().file(`users/${FAN.uid}/avatar-upload`).exists();
  expect(uploadLeft).toBe(false);
  await expect(page.getByTestId("locker-pill").locator("img")).toBeVisible();
  await shot(page, "locker-photo-uploaded");
  await page.getByTestId("locker-photo-remove").click();
  await expect.poll(async () => (await db().doc(`users/${FAN.uid}`).get()).data()?.avatarPath, { timeout: 30_000 }).toBeUndefined();
  await expect(page.getByTestId("locker-pill").locator("img")).toHaveCount(0);
  await expect(page.getByTestId("locker-pill")).toContainText("G");
});

test("⑥-0 동의를 저장한 적이 없으면 쿠키 4줄은 필수만 켜짐", async ({ page }) => {
  await openLocker(page, { consent: "none" });
  await page.getByTestId("locker-settings-open").click();
  const list = page.getByTestId("locker-cookie-list");
  await expect(list.locator("dd")).toHaveText(["항상 켜짐", "꺼짐", "꺼짐", "꺼짐"]);
  // 줄 이름 = 실제 쿠키 창의 이름(대표 2026-11-30)
  await expect(list.locator("dt")).toHaveText(["필수", "기능", "분석", "마케팅 · 광고"]);
  await expect(page.getByTestId("locker-cookie-saved")).toHaveText("마지막 저장: —");
});

test("⑥ 계정 설정 — 이메일 · 실제 쿠키 동의 창 · 소식 메일 기록 · 내 정보 5줄 · 정책 링크", async ({ page }) => {
  await openLocker(page);
  await page.getByTestId("locker-settings-open").click();
  const settings = page.getByTestId("locker-settings");
  await expect(settings.getByRole("heading", { name: "계정 설정" })).toBeVisible();
  await expect(page.getByTestId("locker-email")).toHaveText(FAN.email);
  await expect(page.getByTestId("locker-cookie-list")).toContainText("항상 켜짐");
  await expect(page.getByTestId("locker-cookie-list").locator("dd")).toHaveText(["항상 켜짐", "꺼짐", "꺼짐", "꺼짐"]);
  await expect(page.getByTestId("locker-cookie-saved")).toHaveText(/^마지막 저장: \d{4}-\d{2}-\d{2}$/);
  await shot(page, "locker-settings-1440");

  // [바꾸기] = 사이트의 실제 쿠키 동의 창(ConsentModal)
  await page.getByTestId("locker-cookie-change").click();
  const modal = page.locator(".modal[role='dialog']");
  await expect(modal).toBeVisible();
  await expect(modal).toContainText("ESSENTIAL");
  await modal.getByRole("button", { name: "Close cookie preferences" }).click();
  await expect(modal).toHaveCount(0);

  // 소식 메일 켜고 끄기 — 문서 + 동의 기록 2줄
  const sw = page.getByTestId("locker-news-email");
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  const logs = await db().collection(`users/${FAN.uid}/newsEmailLog`).orderBy("at").get();
  expect(logs.docs.map((d) => d.data().on)).toEqual([true, false]);
  expect(logs.docs.every((d) => d.data().lang === "ko")).toBe(true);

  // 내 정보 보기 — 5줄
  await page.getByTestId("locker-mydata-open").click();
  const dlg = page.getByTestId("locker-mydata");
  await expect(dlg.getByRole("heading", { name: "내 정보" })).toBeVisible();
  for (const label of ["이메일", "표시 이름", "관심 카테고리", "가입한 날", "동의를 저장한 날"]) {
    await expect(dlg.locator("dt", { hasText: label })).toBeVisible();
  }
  await expect(dlg).toContainText(FAN.email);
  await shot(page, "locker-mydata-1440");
  await page.getByTestId("locker-mydata-close").click();
  await expect(dlg).toHaveCount(0);

  // [계정 삭제](대표 승인 11-30) → 지금의 삭제 창 그대로
  await expect(page.getByTestId("locker-delete")).toHaveText("계정 삭제");
  await page.getByTestId("locker-delete").click();
  const del = page.getByRole("dialog");
  await expect(del).toContainText("내 데이터 삭제 요청");
  await del.getByRole("button", { name: /취소|cancel/i }).click();
  await expect(del).toHaveCount(0);

  await expect(settings.getByRole("link", { name: "개인정보처리방침" })).toHaveAttribute("href", /\/policies\/privacy/);
  await expect(settings.getByRole("link", { name: "쿠키 정책" })).toHaveAttribute("href", /\/policies\/cookies/);
  await expectNoForbiddenWords(page);
});

test("⑦ 로그아웃 — 확인 창 · 취소면 그대로 · 로그아웃이면 로그인 전 라커룸", async ({ page }) => {
  await openLocker(page);
  await page.getByTestId("locker-settings-open").click();
  await page.getByTestId("locker-logout").click();
  const confirm = page.getByTestId("locker-logout-confirm");
  await expect(confirm).toContainText("로그아웃할까요?");
  await shot(page, "locker-logout-confirm-1440");
  await page.getByTestId("locker-logout-cancel").click();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByTestId("locker-settings")).toBeVisible();
  await page.getByTestId("locker-logout").click();
  await page.getByTestId("locker-logout-yes").click();
  await expect(page.getByTestId("locker-guest")).toBeVisible();
});

/** JPEG SOF 마커에서 가로 · 세로를 읽는다. */
function jpegSize(buf: Buffer): { width: number; height: number } {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error("no SOF");
}
