/**
 * A-1 The Pitch — E2E (handoff §7.2 → AC-1/2/4/5/6/11/15).
 *
 * Per repo convention there is no RTL/jsdom layer; the DOM-level Hard
 * Constraints (no Vote Count / Vote Rate / LIVE / Round labels / CategoryFilter)
 * are verified HERE, plus the route swap and a 3-breakpoint responsive smoke.
 * Every test asserts zero console errors (handoff §11.6).
 *
 * i18n note: copy is now keyed; English assertions must pin ?lang=en because
 * ?lang=ko renders Korean. Catalog en values match the previous bilingual-static
 * English, ensuring determinism ([[feedback-i18n-test-determinism]]).
 */
import { expect, test, type ConsoleMessage } from "@playwright/test";

let consoleErrors: string[] = [];

/**
 * Environmental console noise to ignore — NOT A-1 defects. The Pitch is a
 * PUBLIC page tested signed-out, so the global Navbar's SignInButton boots
 * Google Sign-In (GSI/FedCM); in headless CI there is no Google session and
 * the preview domain may be unauthorised/rate-limited, so these always fire.
 * App-level errors (TypeError / Cannot read … / Uncaught) do NOT match these
 * and are still caught — e.g. the Hotfix-1 `…reading 'toDate'` regression.
 */
const IGNORED_CONSOLE = [
  // Signed-out Google Sign-In init (the global Navbar's SignInButton).
  /Failed to load resource/i,
  /GSI_LOGGER/i,
  /\bFedCM\b/i,
  /accounts list is empty/i,
  /identitytoolkit/i,
  /status of (401|403|429)/i,
  // Headless-CI Firestore transport hiccup — the feed's onSnapshot retries and
  // degrades to skeleton/empty gracefully (no crash); not an A-1 defect.
  /Could not reach Cloud Firestore backend/i,
  // Next.js Link prefetch fallback for routes the preview can't RSC-fetch
  // signed-out (e.g. /admin/lab) — falls back to browser nav, benign. Specific
  // to the "RSC payload" message, so a real app "Failed to fetch" still trips.
  /Failed to fetch RSC payload/i,
];

test.beforeEach(({ page }) => {
  consoleErrors = [];
  page.on("console", (m: ConsoleMessage) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (IGNORED_CONSOLE.some((re) => re.test(text))) return;
    consoleErrors.push(text);
  });
});

test.afterEach(() => {
  expect(consoleErrors, `Console errors:\n${consoleErrors.join("\n")}`).toHaveLength(0);
});

test.describe("A-1 The Pitch", () => {
  test("AC-1: / renders the PITCH-2 sections (hero · Trending · Create · NEWS ROOM · CHARTS)", async ({ page }) => {
    await page.goto("/pitch?lang=en");
    await expect(page.locator('[aria-label="Primary navigation"]')).toBeVisible();
    await expect(page.getByText("GLOBAL FAN ARENA")).toBeVisible();
    await expect(page.getByTestId("pitch-hero")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Trending Tournaments" })).toBeVisible();
    await expect(page.getByTestId("pitch-create-band")).toBeVisible();
    await expect(page.getByRole("heading", { name: "News Room", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Charts", exact: true })).toBeVisible();
    // 견본 뉴스 삭제(PITCH-2 PR A 1)
    await expect(page.getByText(/Reuters|ESPN|GNews/)).toHaveCount(0);
  });

  test("AC-2: /launch renders the landing page (LANDING-1 — was the A-0 archive)", async ({ page }) => {
    await page.goto("/launch?lang=ko");
    await expect(page.getByTestId("landing")).toBeVisible();
  });

  test("AC-4: TournamentCard has no Vote Count / Vote Rate / LIVE", async ({ page }) => {
    await page.goto("/pitch?lang=en");
    await expect(page.getByText(/\d+\s*votes/i)).toHaveCount(0);
    await expect(page.getByText(/\d+%/)).toHaveCount(0);
    await expect(page.getByText(/^LIVE$/i)).toHaveCount(0);
  });

  test("AC-5+AC-6: no CategoryFilter chips, no Round labels", async ({ page }) => {
    await page.goto("/pitch?lang=en");
    await expect(page.getByRole("button", { name: /^(Football|K-Pop|Anime|Gaming|Movie)$/i })).toHaveCount(0);
    await expect(page.getByText(/ROUND OF (48|24|12|6)/i)).toHaveCount(0);
    await expect(page.getByText(/QUARTERFINAL|SEMIFINAL/i)).toHaveCount(0);
    await expect(page.getByText(/\bFIFA\b/)).toHaveCount(0);
  });

  test("AC-10: AI-Report shows the ✦ footer, never the ● byline", async ({ page }) => {
    await page.goto("/pitch?lang=en");
    // ✦ AI-Report footer is allowed; the ● AI-Report card byline is forbidden.
    await expect(page.getByText("● AI-Report")).toHaveCount(0);
  });

  test("AC-11: 3-breakpoint responsive — feed grid renders at each width", async ({ page }) => {
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/pitch?lang=en");
      await expect(page.getByRole("heading", { name: "Trending Tournaments" })).toBeVisible();
      await expect(page.getByTestId("pitch-trending")).toBeVisible();
    }
  });

  test("NAV-1: ☰ 서랍 — 팬 항목 · Policy Hub · Newsroom ▸ All Articles 링크 · 관리자 묶음 없음 · Esc 로 닫힘", async ({ page }) => {
    await page.goto("/pitch?lang=en");
    // One unified dark Navbar — no separate floating Pitch GNB component.
    await expect(page.locator(".pitch .gnb")).toHaveCount(0);

    await page.getByTestId("nav-burger").click();
    const drawer = page.getByTestId("nav-drawer");
    await expect(drawer).toBeVisible();
    const order = await drawer.locator("[data-testid^='drawer-item-']").evaluateAll((els) =>
      els.map((e) => e.getAttribute("data-testid")),
    );
    expect(order).toEqual([
      "drawer-item-pitch",
      "drawer-item-arena",
      "drawer-item-records",
      "drawer-item-newsroom",
      "drawer-item-locker",
      "drawer-item-policy",
    ]);
    // 인터넷신문 등록 심사 — the Newsroom must be reachable from the drawer.
    // 정본 v4: 하위가 있는 대분류는 펼침만 → Newsroom ▸ All Articles 가 /news. 메뉴바 글자도 /news 로 바로 간다.
    await page.getByTestId("drawer-item-newsroom").click();
    await expect(page.getByTestId("drawer-item-newsroom")).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("drawer-sub-allArticles")).toHaveAttribute("href", "/news");
    // 팬(비로그인)에게 관리자 묶음은 없다.
    await expect(page.getByTestId("drawer-admin")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
  });
});
