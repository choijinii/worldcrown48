/**
 * Playwright — 유튜브 심사 전용 통과 링크 판 (REVIEW-PASS-1 · 지시서 §11 E2E).
 *
 * 커튼 판(playwright.curtain.config.ts)처럼 같은 빌드를 `next start` 로 둘 띄운다:
 * 커튼 켜짐(4200) · 켜짐+런칭 시각 지남(4201). 비밀 REVIEW_PASS_SECRET 은 시험용 가짜 값이다.
 * 로그인 저장 상태는 쓰지 않는다 — 시크릿 창(쿠키 없음)이 기본이다.
 */
import { defineConfig, devices } from "@playwright/test";

export const REVIEW_PORTS = { on: 4200, past: 4201 } as const;
export const E2E_REVIEW_SECRET = "e2e-review-secret-not-real";

function server(port: number, env: Record<string, string>) {
  return {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/launch`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { REVIEW_PASS_SECRET: E2E_REVIEW_SECRET, ...env },
  };
}

export default defineConfig({
  testDir: "e2e",
  testMatch: "review-pass-1.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["html", { open: "never", outputFolder: "playwright-report-review" }], ["list"]],
  outputDir: "test-results-review",
  use: {
    trace: "on-first-retry",
    viewport: { width: 1440, height: 900 },
  },
  webServer: [
    server(REVIEW_PORTS.on, { LAUNCH_CURTAIN: "on", LAUNCH_AT: "2099-01-01T00:00:00Z" }),
    server(REVIEW_PORTS.past, { LAUNCH_CURTAIN: "on", LAUNCH_AT: "2026-01-01T00:00:00Z" }),
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
