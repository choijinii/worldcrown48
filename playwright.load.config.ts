/**
 * Playwright — LOAD-1 부하 시험 차트 화면 판. `bash scripts/load/run-load-e2e.sh` 만 부른다(에뮬레이터에 판을
 * 수만 건 심은 뒤 화면을 본다). 기존 에뮬레이터 E2E(e2e/emulator · CI)와 섞이지 않게 폴더 · 설정을 따로 둔다.
 */
import { defineConfig, devices } from "@playwright/test";

// 3100 은 기존 에뮬레이터 E2E(다른 작업 창)가 쓸 수 있다 — 겹치지 않게 따로.
const PORT = Number(process.env.LOAD1_PORT ?? 3148);

export default defineConfig({
  testDir: "e2e/load",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 300_000,
  expect: { timeout: 30_000 },
  reporter: [["list"]],
  outputDir: "test-results-load",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", viewport: { width: 1440, height: 900 } },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
