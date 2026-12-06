/**
 * CARD-NO-1 E2E — 크라운 카드 일련번호 (설계 docs/superpowers/specs/2026-12-04-card-no-1-design.md).
 *
 * 에뮬레이터 위에서 실제 트리거(onChampionConfirmed)가 카드를 만들고 번호를 매긴다.
 *   ① 로그인 팬 판 완주 → 카드에 No. YY-0000001 → 라커룸 카드 줄 · 크게 보는 창에 번호 (1440 · 390)
 *   ② 네이비 계정 → No. YYN-…
 *   ③ 익명 계정 완주 → 번호 없음 → 구글 uid 로 다시 완주된 판(옮겨진 판) → 그 순간 번호
 *   ④ 번호가 아직 없는 카드는 번호 자리가 비어 있다
 *   ⑤ 같은 판에 완주 신호가 다시 와도 번호 하나 · 두 번째 카드는 다음 번호
 */
import { expect, test, type Page } from "@playwright/test";
import { adminApp, collectConsoleErrors, db, expectNoConsoleErrors, expectNoForbiddenWords, resetEmulators } from "./helpers";

const FAN = { uid: "cardno-fan", email: "fan.no@example.com", displayName: "Serial Fan" };
const YY = String(new Date(Date.now() + 9 * 3600_000).getUTCFullYear() % 100).padStart(2, "0");
const label = (grade: string, no: number) => `No. ${YY}${grade}-${String(no).padStart(7, "0")}`;

async function shot(page: Page, name: string) {
  await test.info().attach(name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  await page.screenshot({ path: `outputs/card-no-1-evidence/${name}.png`, fullPage: true });
}

async function openLocker(page: Page) {
  await page.goto("/account?lang=ko");
  const token = await adminApp().auth().createCustomToken(FAN.uid);
  await page.waitForFunction(() => typeof (window as unknown as { __wc48SignIn?: unknown }).__wc48SignIn === "function");
  await page.evaluate(async (t) => {
    await (window as unknown as { __wc48SignIn: (x: string) => Promise<unknown> }).__wc48SignIn(t);
  }, token);
  await expect(page.getByTestId("locker-account")).toBeVisible();
  // 동의 바는 처음 한 번만 뜬다(같은 시험 안에서 화면 크기를 바꿔 다시 열 때는 없다)
  const reject = page.locator("button", { hasText: /Reject non-essential|Rechazar/ }).first();
  await reject.waitFor({ state: "visible", timeout: 4000 }).catch(() => undefined);
  if (await reject.isVisible().catch(() => false)) await reject.click();
}

async function seedTournament(tid: string, name: string) {
  await db().doc(`tournaments/${tid}`).set({ title: `대회 ${tid}`, status: "active", category: "KPOP", hostUid: "host" });
  await db().doc(`contestants/${tid}c1`).set({ tournamentId: tid, hostUid: "host", order: 1, name, nameI18n: { ko: name, en: name, es: name }, nationality: "KR" });
}

/** 실제 완주 — roundProgress complete false → true. 트리거가 카드를 만든다. */
async function completeRun(uid: string, tid: string) {
  const ref = db().doc(`roundProgress/${uid}_${tid}`);
  await ref.set({ userId: uid, tournamentId: tid, runIndex: 1, complete: false });
  await ref.update({ complete: true, championId: `${tid}c1` });
}

async function waitCard(uid: string, tid: string) {
  const ref = db().doc(`crown_cards/${uid}_${tid}`);
  await expect.poll(async () => (await ref.get()).exists, { timeout: 60_000 }).toBe(true);
  return (await ref.get()).data()!;
}

test.beforeEach(async () => {
  await resetEmulators();
  const auth = adminApp().auth();
  for (const uid of [FAN.uid, "cardno-anon"]) await auth.deleteUser(uid).catch(() => undefined);
  await auth.importUsers([
    { uid: FAN.uid, email: FAN.email, emailVerified: true, displayName: FAN.displayName, providerData: [{ uid: "g-no-1", providerId: "google.com", email: FAN.email }] },
  ]);
  await db().collection("categories").doc("KPOP").set({ name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 1 });
  await db().doc(`users/${FAN.uid}`).set({ uid: FAN.uid, displayName: "하늘빛", updatedAt: new Date() });
});

for (const [w, h] of [
  [1440, 900],
  [390, 844],
] as const) {
  test(`① 로그인 팬 완주 → 라커룸 카드 줄 · 크게 보는 창에 번호 (${w})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = collectConsoleErrors(page);
    await seedTournament("t1", "Seora");
    await completeRun(FAN.uid, "t1");
    const card = await waitCard(FAN.uid, "t1");
    expect(card).toMatchObject({ serialYear: Number(YY), serialNo: 1, serialGrade: "", serialLabel: label("", 1) });
    expect(card.serialAt).toBeTruthy();
    expect((await db().doc(`card_serials/20${YY}`).get()).data()?.last).toBe(1);

    await openLocker(page);
    await page.getByTestId("locker-card").first().scrollIntoViewIfNeeded(); // 그림은 화면에 들어온 카드만 그린다
    const serial = page.getByTestId("locker-card").first().getByTestId("locker-card-serial");
    await expect(serial).toHaveText(label("", 1));
    await expect(page.getByTestId("locker-card-img").first()).toBeVisible();
    // 번호가 카드 칸 밖으로 나가지 않는다
    const cardBox = (await page.getByTestId("locker-card").first().boundingBox())!;
    const serialBox = (await serial.boundingBox())!;
    expect(serialBox.x).toBeGreaterThanOrEqual(cardBox.x);
    expect(serialBox.x + serialBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 0.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, `locker-rail-${w}`);

    await page.getByTestId("locker-card").first().click();
    await expect(page.getByTestId("locker-card-view-serial")).toHaveText(label("", 1));
    await expect(page.getByTestId("locker-card-big")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, `locker-view-${w}`);
    await expectNoForbiddenWords(page);
    await expectNoConsoleErrors(errors);
  });
}

test("② 네이비 계정 → N 글자 (1440 · 390)", async ({ page }) => {
  await db().doc(`users/${FAN.uid}`).set({ badges: { navy: { grantedAt: new Date(Date.now() - 86_400_000), cohort: 1 } }, badgeSeen: ["navy"] }, { merge: true });
  await seedTournament("t1", "Juno");
  await completeRun(FAN.uid, "t1");
  expect((await waitCard(FAN.uid, "t1")).serialLabel).toBe(label("N", 1));
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await openLocker(page);
    await page.getByTestId("locker-card").first().scrollIntoViewIfNeeded();
    await expect(page.getByTestId("locker-card-serial").first()).toHaveText(label("N", 1));
    await expect(page.getByTestId("locker-card-img").first()).toBeVisible();
    await shot(page, `locker-rail-navy-${w}`);
    await page.getByTestId("locker-card").first().click();
    await expect(page.getByTestId("locker-card-view-serial")).toHaveText(label("N", 1));
    await shot(page, `locker-view-navy-${w}`);
    await page.getByTestId("locker-card-close").click();
  }
});

test("③ 익명 계정 카드는 번호 없음 → 구글 uid 로 옮겨진 판이 그 순간 번호를 받는다", async () => {
  await adminApp().auth().createUser({ uid: "cardno-anon" }); // 로그인 수단 없음 = 익명 계정
  await seedTournament("t1", "Aren");
  await completeRun("cardno-anon", "t1");
  const guest = await waitCard("cardno-anon", "t1");
  for (const k of ["serialYear", "serialNo", "serialGrade", "serialLabel", "serialAt"]) expect(guest).not.toHaveProperty(k);
  expect((await db().collection("card_serials").get()).size).toBe(0);
  expect((await db().doc("users/cardno-anon").get()).exists).toBe(false);

  // 로그인 뒤 linkSessionVote 가 하는 일 — 구글 uid 의 판을 false → true 로 다시 완주시킨다
  await completeRun(FAN.uid, "t1");
  expect(await waitCard(FAN.uid, "t1")).toMatchObject({ serialNo: 1, serialLabel: label("", 1) });
  expect((await db().doc("crown_cards/cardno-anon_t1").get()).data()).not.toHaveProperty("serialNo");
});

test("④ 번호가 아직 없는 카드는 번호 자리가 비어 있다", async ({ page }) => {
  await seedTournament("t1", "Rin");
  await db().doc(`crown_cards/${FAN.uid}_t1`).set({
    id: `${FAN.uid}_t1`, voterUid: FAN.uid, tournamentId: "t1", runIndex: 1, championContestantId: "t1c1",
    tournamentTitle: "대회 t1", tournamentCategory: "KPOP", imageUrl: "https://example.invalid/x.png", format: "link", createdAt: new Date(),
  });
  await openLocker(page);
  await expect(page.getByTestId("locker-card")).toHaveCount(1);
  await expect(page.getByTestId("locker-card-serial")).toHaveCount(0);
  await page.getByTestId("locker-card").first().click();
  await expect(page.getByTestId("locker-card-view")).toBeVisible();
  await expect(page.getByTestId("locker-card-view-serial")).toHaveCount(0);
});

test("⑤ 같은 판에 완주 신호가 다시 와도 번호 하나 · 다음 카드는 다음 번호", async () => {
  await seedTournament("t1", "Kael");
  await seedTournament("t2", "Dami");
  await completeRun(FAN.uid, "t1");
  expect((await waitCard(FAN.uid, "t1")).serialNo).toBe(1);
  const ref = db().doc(`roundProgress/${FAN.uid}_t1`);
  await ref.update({ complete: false });
  await ref.update({ complete: true });
  await completeRun(FAN.uid, "t2");
  expect((await waitCard(FAN.uid, "t2")).serialLabel).toBe(label("", 2));
  expect((await db().doc(`crown_cards/${FAN.uid}_t1`).get()).data()?.serialNo).toBe(1);
  expect((await db().doc(`card_serials/20${YY}`).get()).data()?.last).toBe(2);
  // 완주 수도 판마다 한 번
  await expect.poll(async () => (await db().doc(`users/${FAN.uid}`).get()).data()?.completedRuns, { timeout: 30_000 }).toBe(2);
});
