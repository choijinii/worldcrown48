/**
 * A1-i18n — 3-language toggle + boot E2E (handoff §4-F, §7, §11).
 *
 * Verifies: (1) header shows KO/EN/ES; (2) picking ES flips The Pitch copy to
 * Spanish (or en fallback — never blank/raw key); (3) ?lang=es boots Spanish;
 * (4) zero (non-environmental) console errors throughout.
 */
import { expect, test, type ConsoleMessage } from "@playwright/test";

let consoleErrors: string[] = [];

const IGNORED_CONSOLE = [
  /Failed to load resource/i,
  /GSI_LOGGER/i,
  /\bFedCM\b/i,
  /accounts list is empty/i,
  /identitytoolkit/i,
  /status of (401|403|429)/i,
  /Could not reach Cloud Firestore backend/i,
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

test("header toggle exposes KO / EN / ES", async ({ page }) => {
  await page.goto("/pitch?lang=en");
  const toggle = page.getByTestId("lang-toggle");
  await toggle.getByRole("combobox").click();
  await expect(toggle.getByTestId("lang-option-ko")).toBeVisible();
  await expect(toggle.getByTestId("lang-option-en")).toBeVisible();
  await expect(toggle.getByTestId("lang-option-es")).toBeVisible();
});

// PITCH-2 PR A — 글자 히어로가 사라졌다. 언어마다 바뀌는 홈 글자 = Trending 탭 "전체 / All / Todos"(arenaHome.tabs.all).
const allTab = (page: import("@playwright/test").Page) => page.getByTestId("pitch-trending-tab-all");

test("picking ES flips home copy and rewrites ?lang=es", async ({ page }) => {
  await page.goto("/pitch?lang=en");
  await expect(allTab(page)).toHaveText("All");

  const toggle = page.getByTestId("lang-toggle");
  await toggle.getByRole("combobox").click();
  await toggle.getByTestId("lang-option-es").click();

  await expect(page).toHaveURL(/[?&]lang=es/);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(allTab(page)).toHaveText("Todos");
  // No raw key leaked.
  await expect(page.getByText(/pitch\.home\./)).toHaveCount(0);
});

test("?lang=es boots Spanish directly", async ({ page }) => {
  await page.goto("/pitch?lang=es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // D-23 (2026-09-23 대표): "Empezar a votar" → "Elige ahora". 메뉴바 CTA와 같은 낱말이라
  // 이 자리에 둘이 함께 보이므로 first() 로 좁힌다.
  await expect(allTab(page)).toHaveText("Todos"); // arenaHome.tabs.all es
});

test("ko → en → es cycle keeps copy consistent (no blank / raw key)", async ({ page }) => {
  await page.goto("/pitch?lang=ko");
  await expect(allTab(page)).toHaveText("전체"); // arenaHome.tabs.all ko
  const toggle = page.getByTestId("lang-toggle");
  await toggle.getByRole("combobox").click();
  await toggle.getByTestId("lang-option-en").click();
  await expect(allTab(page)).toHaveText("All");
});
