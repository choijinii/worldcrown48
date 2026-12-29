/**
 * Playwright — BETA-GATE-2 판 (신청하면 바로 통과 명단 · 신청 성공 뒤 구글 로그인 · 설문 링크 네 곳 · 지시서 §11 E2E).
 *
 * 신청 함수(registerBeta2) · 명단 확인 함수(betaPass) · 로그인이 필요해서 에뮬레이터 판처럼 `firebase emulators:exec`
 * 안에서 돈다(scripts/e2e-emulator.sh 를 PW_CONFIG=playwright.beta-gate.config.ts 로). 실서비스에 닿지 않는다.
 * 같은 빌드를 셋 띄운다:
 *   런칭 전(3500 · 커튼 켜짐 · LAUNCH_AT 먼 미래) · 런칭 뒤(3501 · LAUNCH_AT 지남) · 런칭 뒤 + 2차 베타 닫힘(3502).
 * 2차 베타 마감(BETA2_CLOSE_AT)은 시험이 도는 날짜에 흔들리지 않게 먼 미래/과거로 못 박는다.
 */
import { defineConfig, devices } from "@playwright/test";

export const GATE_PORTS = { pre: 3500, post: 3501, closed: 3502 } as const;
export const E2E_BETA_SECRET = "e2e-beta-pass-secret";

const FAR = "2099-01-01T00:00:00Z";
const PAST = "2026-01-01T00:00:00Z";

function server(port: number, env: Record<string, string>) {
  return {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/launch`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { ...env, BETA_PASS_SECRET: E2E_BETA_SECRET, LANDING_MATCH_CACHE_SECONDS: "0" },
  };
}

export default defineConfig({
  testDir: "e2e",
  // BETA-GATE-3 — 큰 안내 창 · 모두의 길(e2e/beta-gate-3.spec.ts)도 같은 세 서버 위에서 돈다.
  testMatch: ["beta-gate-2.spec.ts", "beta-gate-3.spec.ts"],
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [["html", { open: "never", outputFolder: "playwright-report-beta-gate" }], ["list"]],
  outputDir: "test-results-beta-gate",
  use: {
    trace: "on-first-retry",
    viewport: { width: 1440, height: 900 },
  },
  webServer: [
    server(GATE_PORTS.pre, { LAUNCH_CURTAIN: "on", LAUNCH_AT: FAR, BETA2_CLOSE_AT: FAR }),
    server(GATE_PORTS.post, { LAUNCH_CURTAIN: "on", LAUNCH_AT: PAST, BETA2_CLOSE_AT: FAR }),
    server(GATE_PORTS.closed, { LAUNCH_CURTAIN: "on", LAUNCH_AT: PAST, BETA2_CLOSE_AT: PAST }),
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
