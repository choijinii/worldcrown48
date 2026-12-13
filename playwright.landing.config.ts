/**
 * Playwright — 랜딩 페이지 판 (LANDING-1 · 지시서 §10-2 · §11 E2E).
 *
 * 2차 베타 신청 · 사전 등록이 등록 함수를 거쳐 저장되는지 봐야 해서 에뮬레이터 판처럼 `firebase emulators:exec`
 * 안에서 돈다(scripts/e2e-emulator.sh 를 PW_CONFIG=playwright.landing.config.ts 로). 실서비스에 닿지 않는다.
 * 같은 빌드를 셋 띄운다:
 *   런칭 전(3400 · 커튼 켜짐 · LAUNCH_AT 먼 미래) · 런칭 뒤(3401 · LAUNCH_AT 지남) · 런칭 뒤 + 2차 베타 닫힘(3402) ·
 *   런칭 전 + 가짜 5번째 매치(3403 · LANDING_TEST_FIFTH=1 — LANDING-PERF-1 · 5개 자리 시험).
 * 2차 베타 마감(BETA2_CLOSE_AT)은 시험이 도는 날짜에 흔들리지 않게 먼 미래/과거로 못 박는다.
 */
import { defineConfig, devices } from "@playwright/test";

export const LANDING_PORTS = { pre: 3400, post: 3401, closed: 3402, five: 3403 } as const;
export const E2E_BETA_SECRET = "e2e-beta-pass-secret";

const FAR = "2099-01-01T00:00:00Z";
const PAST = "2026-01-01T00:00:00Z";

function server(port: number, env: Record<string, string>) {
  return {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/launch`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { ...env, BETA_PASS_SECRET: E2E_BETA_SECRET },
  };
}

export default defineConfig({
  testDir: "e2e",
  testMatch: "landing-1.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [["html", { open: "never", outputFolder: "playwright-report-landing" }], ["list"]],
  outputDir: "test-results-landing",
  use: {
    trace: "on-first-retry",
    viewport: { width: 1440, height: 900 },
  },
  webServer: [
    server(LANDING_PORTS.pre, { LAUNCH_CURTAIN: "on", LAUNCH_AT: FAR, BETA2_CLOSE_AT: FAR }),
    server(LANDING_PORTS.post, { LAUNCH_CURTAIN: "on", LAUNCH_AT: PAST, BETA2_CLOSE_AT: FAR }),
    server(LANDING_PORTS.closed, { LAUNCH_CURTAIN: "on", LAUNCH_AT: PAST, BETA2_CLOSE_AT: PAST }),
    server(LANDING_PORTS.five, { LAUNCH_CURTAIN: "on", LAUNCH_AT: FAR, BETA2_CLOSE_AT: FAR, LANDING_TEST_FIFTH: "1" }),
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
