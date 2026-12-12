/**
 * FLAKY-FIX · 콘솔 오류 도우미(collectConsoleErrors)가 "시험이 시작한 페이지 이동으로 떠나는 페이지"의
 * Firestore 연결 실패 한 줄만 빼고, 머무는 페이지에서 찍힌 같은 줄은 그대로 잡는다.
 *
 * 원인(2026-12-12 기록으로 확인): page.goto 로 다른 주소로 넘어가면 브라우저가 떠나는 페이지의 Firestore 연결을 끊는다
 * (ERR_ABORTED). 컴퓨터가 바쁘면 페이지가 사라지기 전 1~5ms 사이에 Firestore 가
 * "Could not reach Cloud Firestore backend. Connection failed 1 times" 를 콘솔 오류로 찍었다
 * (e2e/beta-gate-2.spec.ts ⑦ 가 가끔 깨진 원인 · 브라우저를 6배 느리게 하면 20번 중 2번).
 * 팬이 보는 결함이 아니다 — 떠난 페이지의 흔적이다.
 *
 * 에뮬레이터를 쓰지 않는다 — 가짜 주소 두 개를 시험 안에서 만들어 같은 순서를 매번 일으킨다.
 */
import { expect, test } from "@playwright/test";
import { collectConsoleErrors } from "./helpers";

const FIRESTORE_LINE =
  "@firebase/firestore: Firestore (12.14.0): Could not reach Cloud Firestore backend. Connection failed 1 times. Most recent error: FirebaseError: [code=unavailable]: The operation could not be completed";

test.beforeEach(async ({ page }) => {
  // 떠날 때(pagehide) 그 줄을 찍는 페이지 · 그냥 머무는 페이지
  await page.route("http://fake.wc48.test/**", (route) => {
    const url = new URL(route.request().url());
    const leaveLog = url.pathname === "/leaving"
      ? `<script>addEventListener("pagehide", () => console.error(${JSON.stringify(FIRESTORE_LINE)}));</script>`
      : "";
    const stayLog = url.pathname === "/staying" ? `<script>console.error(${JSON.stringify(FIRESTORE_LINE)});</script>` : "";
    return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><title>${url.pathname}</title>${leaveLog}${stayLog}` });
  });
});

test("시험이 다른 주소로 넘어가며 떠나는 페이지가 찍은 Firestore 연결 실패는 오류로 세지 않는다", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto("http://fake.wc48.test/leaving");
  await page.goto("http://fake.wc48.test/next");
  await expect(page).toHaveTitle("/next");
  expect(errors).toEqual([]);
});

test("머무는 페이지에서 찍힌 같은 Firestore 연결 실패는 그대로 오류로 센다", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto("http://fake.wc48.test/staying");
  await expect(page).toHaveTitle("/staying");
  await expect.poll(() => errors.length).toBe(1);
  expect(errors[0]).toContain("Could not reach Cloud Firestore backend");
});

test("떠나는 페이지라도 다른 오류는 그대로 오류로 센다", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.route("http://fake.wc48.test/other-leaving", (route) =>
    route.fulfill({ contentType: "text/html; charset=utf-8", body: `<script>addEventListener("pagehide", () => console.error("진짜 오류"));</script>` }),
  );
  await page.goto("http://fake.wc48.test/other-leaving");
  await page.goto("http://fake.wc48.test/next");
  await expect.poll(() => errors).toEqual(["진짜 오류"]);
});
