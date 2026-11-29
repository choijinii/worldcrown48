/**
 * Playwright config — D-1.1 E2E.
 *
 * Targets the Vercel Preview URL passed via `PREVIEW_URL` so the same
 * spec runs locally (against `next dev`) and on GitHub Actions (against
 * the just-built Preview). Storage state is hydrated once by
 * `e2e/global-setup.ts` so individual specs start signed in.
 */
import { defineConfig, devices } from "@playwright/test";

const PREVIEW_URL = process.env.PREVIEW_URL ?? "http://localhost:3000";

// Vercel Preview Protection bypass is handled by the `_vercel_jwt` cookie
// primed in global-setup (via ?x-vercel-set-bypass-cookie=true). The cookie
// is origin-scoped and saved into storageState, so it carries across specs
// without leaking to cross-origin requests (e.g. gstatic CDN, identitytoolkit)
// — which is what an `extraHTTPHeaders` approach would do, triggering CORS
// preflights that the third-party origins don't satisfy.

export default defineConfig({
  testDir: "e2e",
  // curtain-1 · review-pass-1 은 커튼을 켠 서버가 따로 필요하다 → playwright.curtain/review.config.ts 로만 돈다.
  testIgnore: ["**/global-setup.ts", "**/global-teardown.ts", "**/curtain-1.spec.ts", "**/review-pass-1.spec.ts"],
  fullyParallel: false,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["html", { open: "never" }], ["list"]],
  globalSetup: "./e2e/global-setup.ts",
  // OPS-FIX-1 (원장 D-66) — 끊긴 실행이 남긴 시험 대회(e2e 표시 · 2시간 넘음)를 쓸어 낸다.
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL: PREVIEW_URL,
    storageState: "tests/.auth/user.json",
    trace: "on-first-retry",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
