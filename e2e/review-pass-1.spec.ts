/**
 * REVIEW-PASS-1 E2E — 유튜브 심사 전용 통과 링크 (지시서 §7 · §11).
 *
 * playwright.review.config.ts 가 같은 빌드를 커튼 켜짐(4200) · 런칭 시각 지남(4201)으로 띄운다.
 * ① 시크릿 창 / → /launch ② 맞는 열쇠 /review?k=… → / 피치(주소에 열쇠 없음 · 쿠키 HttpOnly)
 * ③ 같은 브라우저로 /arena · /news · /records 도 열림 ④ 위조 열쇠 → /launch ⑤ 만료 열쇠 → /launch
 * ⑥ wc48_review 를 손으로 심은 창 → /launch ⑦ 런칭 뒤 /review → /
 */
import { expect, test, type Page } from "@playwright/test";
import { E2E_REVIEW_SECRET, REVIEW_PORTS } from "../playwright.review.config";
import { signReviewKey } from "../lib/launch/reviewPass";

const ON = `http://localhost:${REVIEW_PORTS.on}`;
const PAST = `http://localhost:${REVIEW_PORTS.past}`;
const DAY = 86_400_000;

async function shot(page: Page, name: string) {
  await test.info().attach(name, { body: await page.screenshot(), contentType: "image/png" });
}

const validKey = () => signReviewKey(Date.now() + 21 * DAY, E2E_REVIEW_SECRET);

test("① 시크릿 창 — / 는 /launch (커튼 그대로)", async ({ page }) => {
  await page.goto(`${ON}/`);
  expect(new URL(page.url()).pathname).toBe("/launch");
  await shot(page, "review-incognito-launch");
});

test("②③ 맞는 열쇠 → / 피치 · 아레나 · 뉴스 · 기록실도 열림", async ({ page, context }) => {
  const k = await validKey();
  const first = await page.request.get(`${ON}/review?k=${k}`, { maxRedirects: 0 });
  expect(first.status()).toBe(307);
  expect(first.headers()["x-robots-tag"]).toBe("noindex, nofollow");

  await page.goto(`${ON}/review?k=${k}&lang=ko`);
  const landed = new URL(page.url());
  expect(landed.pathname).toBe("/");
  expect(landed.search).toBe(""); // 열쇠는 주소에서 뗀다
  await expect(page.getByTestId("landing")).toBeVisible(); // LANDING-1 — 첫 화면은 랜딩 페이지
  await expect(page.getByTestId("landing")).toHaveAttribute("data-pick-mode", "arena"); // 통과한 창은 [참가하기]가 매치 무대로
  await page.goto(`${ON}/pitch?lang=ko`);
  await expect(page.locator("main.pitch")).toBeVisible();
  await shot(page, "review-valid-key-pitch-1440");

  const cookie = (await context.cookies()).find((c) => c.name === "wc48_review");
  expect(cookie?.value).toBe(k);
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.secure).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  expect(cookie?.path).toBe("/");

  for (const path of ["/arena", "/news", "/records"]) {
    await page.goto(`${ON}${path}`);
    expect(new URL(page.url()).pathname, path).toBe(path);
  }
  await shot(page, "review-valid-key-records-1440");
});

test("④ 한 글자 고친 열쇠 → /launch · 쿠키 없음", async ({ page, context }) => {
  const k = await validKey();
  const bad = `${k.slice(0, -1)}${k.at(-1) === "A" ? "B" : "A"}`;
  await page.goto(`${ON}/review?k=${bad}`);
  expect(new URL(page.url()).pathname).toBe("/launch");
  expect((await context.cookies()).find((c) => c.name === "wc48_review")).toBeUndefined();
  await page.goto(`${ON}/`);
  expect(new URL(page.url()).pathname).toBe("/launch");
});

test("⑤ 만료 지난 열쇠 → /launch", async ({ page }) => {
  const k = await signReviewKey(Date.now() - 1000, E2E_REVIEW_SECRET);
  await page.goto(`${ON}/review?k=${k}`);
  expect(new URL(page.url()).pathname).toBe("/launch");
});

test("⑥ wc48_review 를 손으로 심은 창 → /launch", async ({ page, context }) => {
  const forged = await signReviewKey(Date.now() + DAY, "attacker-secret");
  for (const value of ["1", "anything", forged]) {
    await context.clearCookies();
    await context.addCookies([{ name: "wc48_review", value, url: ON }]);
    await page.goto(`${ON}/`);
    expect(new URL(page.url()).pathname, value).toBe("/launch");
  }
});

test("⑦ 런칭 시각이 지나면 /review → / (열쇠 상관없음)", async ({ page }) => {
  await page.goto(`${PAST}/review?k=whatever`);
  const u = new URL(page.url());
  expect(u.pathname).toBe("/");
  expect(u.search).toBe("");
});
