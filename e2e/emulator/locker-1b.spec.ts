/**
 * LOCKER-1 PR B E2E — 완주 기록 · 배지 · 젬 자리 (설계 docs/superpowers/specs/2026-11-30-locker-1-pr-b-design.md).
 *
 * 에뮬레이터 위 구글 계정 팬(로그인 수단 google.com — 익명이 아님).
 *   ① 실제 완주(roundProgress complete false → true) → onRunCompleted 가 +1 → 라커룸 "1번 완주"
 *   ② 배지 경계 99 → 없음 · 100 → 터쿼이즈 · 999 → 터쿼이즈 · 1,000 → 크림슨(이름 옆) · 네이비 → 이름 옆 네이비
 *   ③ 축하 한 번 — 처음 보면 "축하해요! …" · 다시 열면 없음 · badgeSeen 에 적힘
 *   ④ "기록이 보이지 않나요?" — 0번 · 배지 없음일 때만
 *   ⑤ 세 팬(처음 온 · 열심인 · 파운딩) × 1440 · 390 캡처 · 젬 자리(가) · 메뉴바에 배지 없음
 */
import { expect, test, type Page } from "@playwright/test";
import { adminApp, collectConsoleErrors, db, expectNoConsoleErrors, expectNoForbiddenWords, resetEmulators } from "./helpers";

const FAN = { uid: "locker-b-fan", email: "fan.b@example.com", displayName: "Badge Fan" };

async function shot(page: Page, name: string) {
  await test.info().attach(name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
}

async function openLocker(page: Page) {
  await page.goto("/account?lang=ko");
  const token = await adminApp().auth().createCustomToken(FAN.uid);
  await page.waitForFunction(() => typeof (window as unknown as { __wc48SignIn?: unknown }).__wc48SignIn === "function");
  await page.evaluate(async (t) => {
    await (window as unknown as { __wc48SignIn: (x: string) => Promise<unknown> }).__wc48SignIn(t);
  }, token);
  await expect(page.getByTestId("locker-account")).toBeVisible();
  await page.getByRole("button", { name: /Reject non-essential/ }).click();
}

async function setProfile(data: Record<string, unknown>) {
  await db().doc(`users/${FAN.uid}`).set({ uid: FAN.uid, displayName: "하늘빛", updatedAt: new Date(), ...data });
}

test.beforeEach(async () => {
  await resetEmulators();
  const auth = adminApp().auth();
  await auth.deleteUser(FAN.uid).catch(() => undefined);
  // 구글로 로그인한 계정처럼(로그인 수단 google.com) — 익명 계정 판은 세지 않으므로
  await auth.importUsers([
    { uid: FAN.uid, email: FAN.email, emailVerified: true, displayName: FAN.displayName, providerData: [{ uid: "g-123", providerId: "google.com", email: FAN.email }] },
  ]);
  await db().collection("categories").doc("KPOP").set({ name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 1 });
});

test("① 실제 완주 → 트리거가 한 번 센다 → 라커룸 1번 완주", async ({ page }) => {
  const ref = db().doc(`roundProgress/${FAN.uid}_t1`);
  await ref.set({ userId: FAN.uid, tournamentId: "t1", runIndex: 1, complete: false });
  await ref.update({ complete: true, championId: "c1" });
  await expect.poll(async () => (await db().doc(`users/${FAN.uid}`).get()).data()?.completedRuns, { timeout: 30_000 }).toBe(1);
  expect((await db().doc(`users/${FAN.uid}/completedRunLog/${FAN.uid}_t1`).get()).exists).toBe(true);
  await openLocker(page);
  await expect(page.getByTestId("locker-completed-n")).toHaveText("1");
  await expect(page.getByTestId("locker-completed")).toContainText("번 완주");
  await expect(page.getByTestId("locker-zero-hint")).toHaveCount(0);
});

for (const [n, earned, next, top] of [
  [99, [], "다음 배지: 터쿼이즈 크라운 · 1번 남음", null],
  [100, ["turquoise"], "다음 배지: 크림슨 크라운 · 900번 남음", "turquoise"],
  [999, ["turquoise"], "다음 배지: 크림슨 크라운 · 1번 남음", "turquoise"],
  [1000, ["turquoise", "crimson"], "다음 배지: 앰버 크라운 · 2,000번 남음", "crimson"],
] as const) {
  test(`② 배지 경계 ${n}번 완주`, async ({ page }) => {
    await setProfile({ completedRuns: n, badgeSeen: ["turquoise", "crimson"] });
    await openLocker(page);
    await expect(page.getByTestId("locker-badges-count")).toHaveText(`${earned.length} / 4`);
    for (const id of ["turquoise", "crimson", "amber", "navy"]) {
      const li = page.getByTestId(`locker-badge-${id}`);
      if (earned.length === 0) await expect(li).toHaveCount(0);
      else if ((earned as readonly string[]).includes(id)) await expect(li).toHaveAttribute("data-earned", "");
      else await expect(li).not.toHaveAttribute("data-earned", "");
    }
    if (earned.length === 0) await expect(page.getByTestId("locker-badges")).toContainText("100번 완주하면 첫 배지를 받아요.");
    await expect(page.getByTestId("locker-next-badge")).toContainText(next);
    if (n === 1000) await expect(page.getByTestId("locker-next-badge")).toContainText("+ 내가 만든 대회 중 1,000번 이상 완주된 대회 20개");
    const pillBadge = page.getByTestId("locker-pill-badge");
    if (top) await expect(pillBadge.locator("img")).toHaveAttribute("src", `/brand/badge-${top}-96.png`);
    else await expect(pillBadge).toHaveCount(0);
    // 배지는 라커룸 프로필에만 — 메뉴바 알약에는 없다
    await expect(page.getByTestId("user-avatar").locator("img[src*='badge-']")).toHaveCount(0);
  });
}

test("② 네이비 — badges.navy 가 있으면 이름 옆 네이비(완주 0이어도)", async ({ page }) => {
  await setProfile({ completedRuns: 0, badges: { navy: { grantedAt: new Date(), cohort: 1 } }, badgeSeen: ["navy"] });
  await openLocker(page);
  await expect(page.getByTestId("locker-pill-badge").locator("img")).toHaveAttribute("src", "/brand/badge-navy-96.png");
  await expect(page.getByTestId("locker-badge-navy")).toHaveAttribute("data-earned", "");
  await expect(page.getByTestId("locker-zero-hint")).toHaveCount(0);
});

test("③ 축하는 한 번 — 처음 보면 문구 · 다시 열면 없음 · badgeSeen 에 적힘", async ({ page }) => {
  await setProfile({ completedRuns: 100 });
  await openLocker(page);
  await expect(page.getByTestId("locker-congrats")).toHaveText("축하해요! 터쿼이즈 크라운을 받았어요.");
  await expect.poll(async () => (await db().doc(`users/${FAN.uid}`).get()).data()?.badgeSeen).toEqual(["turquoise"]);
  await page.reload();
  await expect(page.getByTestId("locker-account")).toBeVisible();
  await expect(page.getByTestId("locker-completed-n")).toHaveText("100");
  await expect(page.getByTestId("locker-congrats")).toHaveCount(0);
});

test("④ '기록이 보이지 않나요?' — 0번 · 배지 없음일 때만 · [다른 계정으로 로그인]", async ({ page }) => {
  await setProfile({ completedRuns: 0 });
  await openLocker(page);
  const hint = page.getByTestId("locker-zero-hint");
  await expect(hint).toContainText("기록이 보이지 않나요? 전에 쓰던 구글 계정이 맞는지 확인해 주세요.");
  await expect(page.getByTestId("locker-other-account")).toHaveText("다른 계정으로 로그인");
  await expect(hint).toContainText("hello@worldcrown48.com");
});

for (const [who, data] of [
  ["처음 온 팬", { completedRuns: 0 }],
  ["열심인 팬", { completedRuns: 127, badgeSeen: ["turquoise"] }],
  ["파운딩 팬", { completedRuns: 1200, badges: { navy: { grantedAt: new Date(), cohort: 1 } }, badgeSeen: ["turquoise", "crimson", "navy"] }],
] as const) {
  test(`⑤ ${who} — 1440 · 390 캡처 · 젬 자리(가)`, async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await setProfile({ ...data, favoriteCategories: ["KPOP"], profileCompletedAt: new Date() });
    await openLocker(page);
    await expect(page.getByTestId("locker-gems")).toContainText("크라운 젬은 곧 열려요.");
    await expect(page.getByTestId("locker-gems")).toContainText("10번 완주하면 첫 젬을 받아요.");
    await expect(page.getByTestId("locker-gems").locator("button")).toHaveCount(0);
    await expectNoForbiddenWords(page);
    await shot(page, `locker-b-${who}-1440`);
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // 휴대폰 순서: 프로필 → 완주 기록 → 내 배지 → 내 젬
    const y = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
    expect(await y("locker-profile")).toBeLessThan(await y("locker-completed"));
    expect(await y("locker-completed")).toBeLessThan(await y("locker-badges"));
    expect(await y("locker-badges")).toBeLessThan(await y("locker-gems"));
    await shot(page, `locker-b-${who}-390`);
    await expectNoConsoleErrors(errors);
  });
}
