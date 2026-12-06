/**
 * LOCKER-1 PR C E2E — 내 크라운 카드 줄 · 크게 보는 창 · [공유하기] · 관심 뉴스 (설계 docs/superpowers/specs/2026-12-03-locker-1-pr-c-design.md).
 *
 *   ① 카드 0장 — 빈 상태 글자 + [참가하기] → The Pitch · "0장"
 *   ② 카드 수 단수 · 복수 — 1 card / 1 tarjeta / 1장 · 2 cards / 2 tarjetas(대표 12-03)
 *   ③ 7장 — 최근 것부터 · 9:16 스토리형 그림(시안 정본 · 대표 눈검사 2026-12-04) · 한 화면 5장 · ‹ › ·
 *      크게 보기("1 / 7" · 9:16 · 첫 장 ‹ 막힘 · › 로 2 / 7) · Esc 로 닫힘
 *   ④ [공유하기] → 같은 창 안 지금 공유 흐름(ShareMenu · 스토리가 먼저 골라짐) · 뒤로 → 크게 보기
 *   ⑤ 관심 뉴스 — 기사 3개 → 300×250 → 그 아래 기사 3개 · 관심 카테고리(KPOP · 외신 포함)가 먼저, 모자라면 전체 최신
 *   ⑥ 1440 · 390 캡처 · 가로 넘침 0 · 휴대폰 순서 젬 → 카드 → 뉴스 · 프로필 칸 안 배너 0
 */
import { expect, test, type Page } from "@playwright/test";
import { adminApp, collectConsoleErrors, db, expectNoConsoleErrors, expectNoForbiddenWords, resetEmulators } from "./helpers";

const FAN = { uid: "locker-c-fan", email: "fan.c@example.com", displayName: "Card Fan" };
const NAMES = ["Seora", "Juno", "Aren", "Rin", "Mika", "Dawon", "Hana"];

async function shot(page: Page, name: string) {
  await test.info().attach(name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
}

async function openLocker(page: Page, lang: "ko" | "en" | "es" = "ko") {
  await page.goto(`/account?lang=${lang}`);
  const token = await adminApp().auth().createCustomToken(FAN.uid);
  await page.waitForFunction(() => typeof (window as unknown as { __wc48SignIn?: unknown }).__wc48SignIn === "function");
  await page.evaluate(async (t) => {
    await (window as unknown as { __wc48SignIn: (x: string) => Promise<unknown> }).__wc48SignIn(t);
  }, token);
  await expect(page.getByTestId("locker-account")).toBeVisible();
  await page.locator("button", { hasText: /Reject non-essential|Rechazar/ }).first().click();
}

async function setProfile(data: Record<string, unknown> = {}) {
  await db().doc(`users/${FAN.uid}`).set({ uid: FAN.uid, displayName: "하늘빛", updatedAt: new Date(), ...data });
}

/** 카드 n장 — i 가 클수록 최근(ms). 짝수 KPOP · 홀수 CREATOR. */
async function seedCards(n: number) {
  for (let i = 0; i < n; i++) {
    const tid = `t${i + 1}`;
    const cid = `c${i + 1}`;
    const category = i % 2 === 0 ? "KPOP" : "CREATOR";
    await db().doc(`tournaments/${tid}`).set({ title: `대회 ${i + 1}`, status: "active", category, hostUid: "host" });
    await db().doc(`contestants/${cid}`).set({ tournamentId: tid, hostUid: "host", order: 1, name: NAMES[i], nameI18n: { ko: NAMES[i], en: NAMES[i], es: NAMES[i] }, nationality: "KR" });
    await db().doc(`crown_cards/${FAN.uid}_${tid}`).set({
      id: `${FAN.uid}_${tid}`,
      voterUid: FAN.uid,
      tournamentId: tid,
      runIndex: 1,
      championContestantId: cid,
      tournamentTitle: `대회 ${i + 1}`,
      tournamentCategory: category,
      imageUrl: "https://example.invalid/x.png",
      format: "link",
      createdAt: new Date(Date.UTC(2026, 10, 10 + i, 3)),
    });
  }
  // 남의 카드 — 내 줄에 섞이면 안 된다
  await db().doc("crown_cards/someone_t1").set({ voterUid: "someone", tournamentId: "t1", championContestantId: "c1", tournamentTitle: "x", createdAt: new Date() });
}

test.beforeEach(async () => {
  await resetEmulators();
  const auth = adminApp().auth();
  await auth.deleteUser(FAN.uid).catch(() => undefined);
  await auth.importUsers([
    { uid: FAN.uid, email: FAN.email, emailVerified: true, displayName: FAN.displayName, providerData: [{ uid: "g-456", providerId: "google.com", email: FAN.email }] },
  ]);
  for (const [id, ko, order] of [["KPOP", "K-POP", 1], ["CREATOR", "CREATOR", 2]] as const) {
    await db().collection("categories").doc(id).set({ name: { ko, en: ko, es: ko }, status: "live", phase: 1, order });
  }
});

test("① 카드 0장 — 빈 상태 · [참가하기] → The Pitch", async ({ page }) => {
  await setProfile();
  await openLocker(page);
  const box = page.getByTestId("locker-cards");
  await expect(box.getByRole("heading", { name: "내 크라운 카드" })).toBeVisible();
  await expect(page.getByTestId("locker-cards-count")).toHaveText("0장");
  await expect(page.getByTestId("locker-cards-empty")).toContainText("아직 크라운 카드가 없어요. 첫 대회를 완주해 보세요.");
  await expect(page.getByTestId("locker-cards-cta")).toHaveText("참가하기");
  await expect(page.getByTestId("locker-cards-cta")).toHaveAttribute("href", "/pitch");
});

for (const [n, lang, text] of [
  [1, "en", "1 card"],
  [1, "es", "1 tarjeta"],
  [1, "ko", "1장"],
  [2, "en", "2 cards"],
  [2, "es", "2 tarjetas"],
] as const) {
  test(`② 카드 수 ${lang} ${n}장 → "${text}"`, async ({ page }) => {
    await setProfile();
    await seedCards(n);
    await openLocker(page, lang);
    await expect(page.getByTestId("locker-cards-count")).toHaveText(text);
    await expect(page.getByTestId("locker-card")).toHaveCount(n);
  });
}

test("③ 7장 — 최근 것부터 · 9:16 그림 · 한 화면 5장 · 줄 넘기기 · 크게 보기 · Esc", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await setProfile();
  await seedCards(7);
  await openLocker(page);
  await expect(page.getByTestId("locker-cards-count")).toHaveText("7장");
  const cards = page.getByTestId("locker-card");
  await expect(cards).toHaveCount(7);
  await expect(cards.first()).toHaveAttribute("data-card-id", `${FAN.uid}_t7`);
  await expect(cards.last()).toHaveAttribute("data-card-id", `${FAN.uid}_t1`);
  // 첫 장 그림 — 9:16 스토리형 · 대체 글 "{이름} 크라운 카드"
  const img = page.getByTestId("locker-card-img").first();
  await expect(img).toHaveAttribute("alt", "Hana 크라운 카드");
  const ratio = await img.evaluate((el) => (el as HTMLImageElement).naturalWidth / (el as HTMLImageElement).naturalHeight);
  expect(ratio).toBeCloseTo(1080 / 1920, 3);
  // 칸 모양도 9:16 · 한 화면 5장(6번째 카드는 줄 밖)
  const b0 = (await cards.first().boundingBox())!;
  expect(b0.width / b0.height).toBeCloseTo(9 / 16, 2);
  const rail = (await page.getByTestId("locker-cards-rail").boundingBox())!;
  const b4 = (await cards.nth(4).boundingBox())!;
  const b5 = (await cards.nth(5).boundingBox())!;
  expect(b4.x + b4.width).toBeLessThanOrEqual(rail.x + rail.width + 1);
  expect(b5.x).toBeGreaterThanOrEqual(rail.x + rail.width - 3);
  await expect(cards.first()).toContainText("K-POP");
  await expect(cards.first()).toContainText("2026.11.16");
  // › 로 줄이 넘어간다
  await expect(page.getByRole("button", { name: "다음 카드" }).first()).toBeVisible();
  await page.getByTestId("locker-cards-next").click();
  await expect.poll(() => page.getByTestId("locker-cards-rail").evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await page.getByTestId("locker-cards-prev").click();
  await expect.poll(() => page.getByTestId("locker-cards-rail").evaluate((el) => el.scrollLeft)).toBe(0);
  // 크게 보기
  await cards.first().click();
  const view = page.getByTestId("locker-card-view");
  await expect(view).toBeVisible();
  await expect(page.getByTestId("locker-card-pos")).toHaveText("1 / 7");
  await expect(page.getByTestId("locker-card-big")).toHaveAttribute("alt", "Hana 크라운 카드");
  await expect(page.getByTestId("locker-card-prev")).toBeDisabled();
  await expect(page.getByTestId("locker-card-close")).toHaveAttribute("aria-label", "닫기");
  await expect(view.getByRole("button", { name: "공유하기" })).toBeVisible();
  const big = (await page.getByTestId("locker-card-big").boundingBox())!;
  expect(big.width / big.height).toBeCloseTo(9 / 16, 2);
  await shot(page, "locker-c-view-1440");
  await page.getByTestId("locker-card-next").click();
  await expect(page.getByTestId("locker-card-pos")).toHaveText("2 / 7");
  await expect(page.getByTestId("locker-card-big")).toHaveAttribute("alt", "Dawon 크라운 카드");
  await page.keyboard.press("Escape");
  await expect(view).toHaveCount(0);
  // 마지막 장은 › 가 막힌다
  await cards.last().click();
  await expect(page.getByTestId("locker-card-pos")).toHaveText("7 / 7");
  await expect(page.getByTestId("locker-card-next")).toBeDisabled();
  await page.getByTestId("locker-card-close").click();
  await expect(view).toHaveCount(0);
  await expectNoConsoleErrors(errors);
});

test("④ [공유하기] → 같은 창 안 지금 공유 흐름 · 뒤로 → 크게 보기", async ({ page }) => {
  await setProfile();
  await seedCards(2);
  await openLocker(page);
  await page.getByTestId("locker-card").first().click();
  await page.getByTestId("locker-card-share-open").click();
  const menu = page.getByTestId("share-menu");
  await expect(menu).toBeVisible();
  await expect(menu).toContainText("Share your Crown Card");
  // 사이트 다른 곳과 같게 스토리(9:16)가 먼저 골라져 열린다
  await expect(menu).toContainText("1080 × 1920 px · PNG");
  await expect(menu.getByRole("button", { name: "Download" })).toBeEnabled();
  await shot(page, "locker-c-share-1440");
  await menu.getByRole("button", { name: "Back to card" }).click();
  await expect(page.getByTestId("locker-card-big")).toBeVisible();
  await expect(page.getByTestId("share-menu")).toHaveCount(0);
});

async function seedNews() {
  const rows: [string, number, Record<string, unknown>][] = [
    ["creator-new", 90, { tournamentId: "t2" }], // CREATOR 대회 기사(가장 최근)
    ["press-kpop", 80, { category: "kpop" }], // 외신 KPOP
    ["kpop-1", 70, { tournamentId: "t1" }],
    ["weekly", 60, {}],
    ["kpop-2", 50, { tournamentId: "t1" }],
    ["kpop-3", 40, { tournamentId: "t1" }],
  ];
  for (const [slug, day, extra] of rows) {
    await db().doc(`news/${slug}`).set({
      slug,
      status: "published",
      publishedAt: new Date(Date.UTC(2026, 10, 1) + day * 3600_000),
      title: { ko: `기사 ${slug}`, en: `News ${slug}`, es: `Noticia ${slug}` },
      body: { ko: [], en: [], es: [] },
      ...extra,
    });
  }
}

test("⑤ 관심 뉴스 — 기사 3개 → 300×250 → 기사 3개 · KPOP 기사가 먼저(외신 포함), 모자란 자리는 전체 최신", async ({ page }) => {
  await setProfile({ favoriteCategories: ["KPOP"] });
  await seedCards(2);
  await seedNews();
  await openLocker(page);
  const items = page.getByTestId("locker-news-item");
  await expect(items).toHaveCount(6);
  expect(await items.evaluateAll((els) => els.map((e) => e.getAttribute("data-slug")))).toEqual(["press-kpop", "kpop-1", "kpop-2", "kpop-3", "creator-new", "weekly"]);
  await expect(items.first()).toContainText("K-POP");
  await expect(page.getByTestId("locker-news-list").getByTestId("locker-news-item")).toHaveCount(3);
  await expect(page.getByTestId("locker-news-list-below").getByTestId("locker-news-item")).toHaveCount(3);
  const third = (await items.nth(2).boundingBox())!;
  const fourth = (await items.nth(3).boundingBox())!;
  const side = (await page.locator('[data-banner-slot="locker-side"]').boundingBox())!;
  expect(side.y).toBeGreaterThan(third.y + third.height - 1);
  expect(fourth.y).toBeGreaterThan(side.y + side.height - 1);
  expect([side.width, side.height]).toEqual([300, 250]);
});

test("⑤ 관심 뉴스 — 맞는 기사가 없으면 전체 최신으로 채운다 · 기사가 3개 이하면 배너 아래는 비움", async ({ page }) => {
  await db().collection("categories").doc("KDRAMA").set({ name: { ko: "K-DRAMA", en: "K-DRAMA", es: "K-DRAMA" }, status: "live", phase: 2, order: 3 });
  await setProfile({ favoriteCategories: ["KDRAMA"] });
  await seedCards(2);
  await seedNews();
  await openLocker(page);
  const items = page.getByTestId("locker-news-item");
  await expect(items).toHaveCount(6);
  expect(await items.evaluateAll((els) => els.map((e) => e.getAttribute("data-slug")))).toEqual(["creator-new", "press-kpop", "kpop-1", "weekly", "kpop-2", "kpop-3"]);
  await expect(page.getByTestId("locker-news")).toContainText("관심 카테고리 뉴스");
  for (const slug of ["weekly", "kpop-2", "kpop-3"]) await db().doc(`news/${slug}`).delete();
  await page.reload();
  await expect(items).toHaveCount(3);
  await expect(page.getByTestId("locker-news-list-below")).toHaveCount(0);
  await expect(page.locator('[data-banner-slot="locker-side"]')).toBeVisible();
});

test("⑥ 1440 · 390 — 가로 넘침 0 · 휴대폰 순서 젬 → 카드 → 뉴스 · 배너 2곳 · 프로필 칸 안 배너 0", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await setProfile({ favoriteCategories: ["KPOP"], profileCompletedAt: new Date(), completedRuns: 7 });
  await seedCards(7);
  await seedNews();
  await openLocker(page);
  await expect(page.getByTestId("locker-card-img").first()).toBeVisible();
  for (const slot of ["locker-side", "locker-below"]) {
    await expect(page.locator(`[data-banner-slot="${slot}"]`)).toHaveAttribute("data-banner-source", "default");
  }
  await expect(page.getByTestId("locker-profile").locator("[data-banner-slot]")).toHaveCount(0);
  await expect(page.getByTestId("locker-cards").locator("[data-banner-slot]")).toHaveCount(0);
  // 넓은 화면: 카드 칸은 1·2칸 폭(프로필 왼쪽 끝 ~ 진행 칸 오른쪽 끝)
  const prof = (await page.getByTestId("locker-profile").boundingBox())!;
  const mid = (await page.getByTestId("locker-col-progress").boundingBox())!;
  const box = (await page.getByTestId("locker-cards").boundingBox())!;
  expect(Math.abs(box.x - prof.x)).toBeLessThan(2);
  expect(Math.abs(box.x + box.width - (mid.x + mid.width))).toBeLessThan(2);
  await expectNoForbiddenWords(page);
  await shot(page, "locker-c-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const y = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
  expect(await y("locker-gems")).toBeLessThan(await y("locker-cards"));
  expect(await y("locker-cards")).toBeLessThan(await y("locker-news"));
  // 휴대폰 카드 칸 = 168px · 9:16(시안)
  const m0 = (await page.getByTestId("locker-card").first().boundingBox())!;
  expect(Math.round(m0.width)).toBe(168);
  expect(m0.width / m0.height).toBeCloseTo(9 / 16, 2);
  await shot(page, "locker-c-390");
  await page.getByTestId("locker-card").first().click();
  await expect(page.getByTestId("locker-card-big")).toBeVisible();
  const mb = (await page.getByTestId("locker-card-big").boundingBox())!;
  expect(mb.width / mb.height).toBeCloseTo(9 / 16, 2);
  expect(mb.x).toBeGreaterThanOrEqual(0);
  expect(mb.x + mb.width).toBeLessThanOrEqual(390);
  const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow2).toBeLessThanOrEqual(0);
  await shot(page, "locker-c-view-390");
  await expectNoConsoleErrors(errors);
});
