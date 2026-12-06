/**
 * LANDING-1 E2E — 랜딩 페이지 · 반달 교대 · 2차 베타 신청 · 사전 등록 (지시서 §10-2 의 길 그대로).
 *
 * playwright.landing.config.ts 가 에뮬레이터 안에서 같은 빌드를 셋 띄운다: 런칭 전(커튼 켜짐) · 런칭 뒤 ·
 * 런칭 뒤 + 2차 베타 닫힘. 실서비스에 닿지 않는다 — 신청은 시험 메일(@wc48.test)로 에뮬레이터에 저장된다.
 * 캡처는 test-results-landing/precheck/ 에 모은다(사전 점검 표의 증거).
 *
 * PR A — 2번 "영화관 스크린"은 아직 없다(PR B). `?landing=2` · 16일 이후에도 1번이 보이는 것까지만 본다.
 * 15일/16일 날짜 고정은 유닛(lib/__tests__/landing/variant.test.ts)이 증거다 — 브라우저 시계로는 서버 날짜를 못 바꾼다.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { E2E_BETA_SECRET, LANDING_PORTS } from "../playwright.landing.config";
import { adminApp, collectConsoleErrors, db, expectNoConsoleErrors, resetEmulators } from "./emulator/helpers";
import { signBetaPass } from "../lib/launch/betaPass";
import { LANDING_MATCHES } from "../lib/landing/matches";

const PRE = `http://localhost:${LANDING_PORTS.pre}`;
const POST = `http://localhost:${LANDING_PORTS.post}`;
const CLOSED = `http://localhost:${LANDING_PORTS.closed}`;
const SHOTS = path.join(__dirname, "..", "test-results-landing", "precheck");
const RUN = `${Date.now()}`;
const FIRST = LANDING_MATCHES[0];

mkdirSync(SHOTS, { recursive: true });

async function shot(page: Page, name: string, fullPage = false) {
  const body = await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
  await test.info().attach(name, { body, contentType: "image/png" });
}

/** 동의 바를 숨긴다(흔적 쿠키) — 분석 동의 기록은 없다. */
async function hideConsentBar(page: Page, base: string) {
  await page.context().addCookies([{ name: "wc48_consent", value: `1.0.${Date.now() - 86_400_000}`, url: base }]);
}

const landing = (page: Page) => page.getByTestId("landing");
const sha256 = async (s: string) => (await import("node:crypto")).createHash("sha256").update(s).digest("hex");

test.beforeEach(async ({ page }) => {
  await resetEmulators();
  for (const base of [PRE, POST, CLOSED]) await hideConsentBar(page, base);
});

test.describe("런칭 전", () => {
  test("① / → /launch → 박스 2개 → [참가하기] → 2차 베타 박스로 스크롤 → 신청 → 저장 · 다시 신청은 중복", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${PRE}/?lang=ko`);
    expect(new URL(page.url()).pathname).toBe("/launch");
    await expect(landing(page)).toHaveAttribute("data-landing-phase", "pre");
    await expect(landing(page)).toHaveAttribute("data-landing-variant", "1");
    await expect(landing(page)).toHaveAttribute("data-pick-mode", "scroll");
    await expect(page.locator("header.wc-nav")).toBeHidden();
    await expect(page.locator("#beta")).toBeVisible();
    await expect(page.locator("#preregister")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("이건 고를 수 없다! 48 엔트리 중에 내 최애가 하나");
    // 만들지 않기로 한 것 — [모든 대회 보기] 단추 · 배너 자리.
    await expect(page.getByText("모든 대회 보기")).toHaveCount(0);
    await expect(page.locator("[data-banner-slot]")).toHaveCount(0);
    // 2차 베타 박스에도 보관 기간 줄(대표 12/06 — 승인 문구 launch.waitlist.retention 그대로 · 끝 낱말 = 처리방침 링크).
    const beta2Retention = page.locator("#beta .wl-retention");
    await expect(beta2Retention).toHaveText("등록 정보는 정식 개막 후 12개월 보관 · 요청하면 바로 삭제 · 개인정보처리방침");
    await expect(beta2Retention.locator("a")).toHaveAttribute("href", /\/policies\/privacy.*#1\.1$/);

    const pick = page.getByTestId("landing-pick-1");
    await expect(pick).toHaveText("참가하기");
    await expect(page.locator("#beta")).not.toBeInViewport();
    await pick.click();
    await expect(page.locator("#beta")).toBeInViewport();
    expect(new URL(page.url()).pathname).toBe("/launch");

    const email = `e2e-${RUN}-beta@wc48.test`;
    await page.getByTestId("beta2-email").fill(email);
    await page.getByTestId("beta2-submit").click();
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
    await expect(page.locator("#beta").getByText("명단에 등록되었습니다!")).toBeVisible();
    const saved = await db().collection("beta2Applicants_test").doc(await sha256(email)).get();
    expect(saved.exists).toBe(true);
    expect(saved.get("email")).toBe(email);
    expect(saved.get("lang")).toBe("ko");
    expect((await db().collection("beta2Applicants").get()).size).toBe(0);
    await shot(page, "pre-beta2-success-1440");

    await page.reload();
    await page.getByTestId("beta2-email").fill(email.toUpperCase());
    await page.getByTestId("beta2-submit").click();
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "duplicate");
    await expect(page.locator("#beta").getByText("이미 등록된 이메일입니다.")).toBeVisible();
    expect((await db().collection("beta2Applicants_test").get()).size).toBe(1);
    await expectNoConsoleErrors(errors);
  });

  test("② 형식이 틀린 메일은 보내지 않고 안내한다", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko`);
    await page.getByTestId("beta2-email").fill("not-an-email");
    await page.getByTestId("beta2-submit").click();
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "invalid");
    await expect(page.locator("#beta").getByText("올바른 이메일 주소를 입력하세요.")).toBeVisible();
    expect((await db().collection("beta2Applicants_test").get()).size).toBe(0);
  });

  test("③ 사전 등록 박스 — 시험 메일이 waitlist_test 에 저장된다 · 보관 기간 · 삭제 요청 줄이 있다", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko&utm_source=email`);
    const box = page.locator("#preregister");
    await expect(box.locator(".wl-retention")).toContainText("정식 개막 후 12개월 보관");
    await expect(box.locator(".wl-deletion")).toContainText("policy@worldcrown48.com");
    const email = `e2e-${RUN}-pre@wc48.test`;
    await box.getByLabel("이메일 주소").fill(email);
    await box.getByRole("button", { name: "사전 등록" }).click();
    await expect(box.locator("section.waitlist")).toHaveAttribute("data-state", "success");
    const saved = await db().collection("waitlist_test").doc(await sha256(email)).get();
    expect(saved.exists).toBe(true);
    expect((await db().collection("beta2Applicants_test").get()).size).toBe(0);
  });

  test("④ 베타 통과 쿠키가 있으면 [참가하기] → 매치 무대", async ({ page }) => {
    const exp = Date.now() + 86_400_000;
    const token = await signBetaPass("beta-tester-1", exp, E2E_BETA_SECRET);
    await page.context().addCookies([{ name: "wc48_beta", value: token, url: PRE }]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${PRE}/launch?lang=ko`);
    await expect(landing(page)).toHaveAttribute("data-pick-mode", "arena");
    await expect(page.getByTestId("landing-pick-1")).toHaveAttribute("href", `/arena/${FIRST.tournamentId}`);
    await page.getByTestId("landing-pick-1").click();
    await page.waitForURL(`**/arena/${FIRST.tournamentId}**`);
  });

  test("⑤ /apply?utm_source=email → /launch?utm_source=email#beta · 박스가 화면 안", async ({ page, request }) => {
    const res = await request.get(`${PRE}/apply?utm_source=email`, { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/launch\?utm_source=email#beta$/);
    expect(res.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    await page.goto(`${PRE}/apply?utm_source=email`);
    expect(new URL(page.url()).pathname).toBe("/launch");
    expect(new URL(page.url()).search).toBe("?utm_source=email");
    expect(new URL(page.url()).hash).toBe("#beta");
    await expect(page.locator("#beta")).toBeInViewport();
  });

  test("⑥ ?landing=1 · ?landing=2 — PR A 에서는 둘 다 1번(2번은 PR B)", async ({ page }) => {
    for (const q of ["1", "2", "abc"]) {
      await page.goto(`${PRE}/launch?landing=${q}`);
      await expect(landing(page)).toHaveAttribute("data-landing-variant", "1");
      await expect(page.getByTestId("landing-stage")).toBeVisible();
    }
  });

  test("⑦ 세 언어 — 제목 · 단추가 바뀐다", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const rows = [
      ["ko", "참가하기", "2차 베타 신청", FIRST.title.ko],
      ["en", "Pick Now", "2nd Beta Sign-up", FIRST.title.en],
      ["es", "Elige ahora", "Inscripción Beta 2", FIRST.title.es],
    ] as const;
    for (const [lang, pick, beta, title] of rows) {
      await page.goto(`${PRE}/launch?lang=${lang}`);
      await expect(page.getByTestId("landing-pick-1")).toHaveText(pick);
      await expect(page.locator("#beta").getByRole("heading", { level: 2 })).toHaveText(beta);
      await expect(page.getByTestId("landing-title-1")).toContainText(title);
      await shot(page, `pre-lang-${lang}-1440`);
    }
  });

  test("⑧ 랜딩을 열고 끝까지 내려도 익명 계정이 생기지 않는다(원장 D-41)", async ({ page }) => {
    await page.goto(`${PRE}/launch`);
    await page.mouse.wheel(0, 4000);
    await page.waitForTimeout(1500);
    const users = await adminApp().auth().listUsers(10);
    expect(users.users).toHaveLength(0);
  });

  test("⑨ 움직임 — 첫 매치가 떠올라 [참가하기]가 보이고, 8초 뒤 둘째 매치로 넘어간다", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko`);
    await expect(page.getByTestId("landing-pick-1")).toBeVisible();
    await expect(page.getByTestId("landing-pick-2")).toBeHidden();
    await page.mouse.move(5, 880); // 무대 밖 — 올리면 멈추므로
    await expect(page.getByTestId("landing-pick-2")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("landing-pick-1")).toBeHidden();
  });
});

test.describe("런칭 뒤", () => {
  test("⑩ / → 랜딩(박스 1개) · 메뉴바 보임 · [참가하기] → 매치 무대 · /pitch 는 피치", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${POST}/?lang=ko`);
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(landing(page)).toHaveAttribute("data-landing-phase", "post");
    await expect(landing(page)).toHaveAttribute("data-pick-mode", "arena");
    await expect(page.locator("header.wc-nav")).toBeVisible();
    await expect(page.locator("#beta")).toBeVisible();
    await expect(page.locator("#preregister")).toHaveCount(0);
    await expect(page.getByText("모든 대회 보기")).toHaveCount(0);
    await expect(page.getByTestId("landing-pick-1")).toHaveAttribute("href", `/arena/${FIRST.tournamentId}`);

    // 메뉴의 The Pitch 는 /pitch 로 간다 — 피치로 가는 길은 메뉴바 하나.
    await expect(page.locator('header.wc-nav a[href="/pitch"]').first()).toBeVisible();
    await page.goto(`${POST}/pitch?lang=ko`);
    await expect(landing(page)).toHaveCount(0);
    await expect(page.getByTestId("pitch-hero")).toBeVisible();

    await page.goto(`${POST}/?lang=ko`);
    await page.getByTestId("landing-pick-1").click();
    await page.waitForURL(`**/arena/${FIRST.tournamentId}**`);
  });

  test("⑪ /launch 도 런칭 뒤판 · /apply → /#beta(utm 유지)", async ({ page, request }) => {
    await page.goto(`${POST}/launch`);
    await expect(landing(page)).toHaveAttribute("data-landing-phase", "post");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /worldcrown48\.com\/?$/);
    const res = await request.get(`${POST}/apply?utm_source=email`, { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/^(https?:\/\/[^/]+)?\/\?utm_source=email#beta$/);
    await page.goto(`${POST}/apply?utm_source=email`);
    expect(new URL(page.url()).hash).toBe("#beta");
    await expect(page.locator("#beta")).toBeInViewport();
  });

  test("⑫ 2차 베타 신청이 런칭 뒤에도 저장된다", async ({ page }) => {
    await page.goto(`${POST}/?lang=en`);
    await expect(page.locator("#beta .wl-retention")).toHaveText(
      "Kept for 12 months after the official opening · deleted right away on request · Privacy Policy",
    );
    const email = `e2e-${RUN}-post@wc48.test`;
    await page.getByTestId("beta2-email").fill(email);
    await page.getByTestId("beta2-submit").click();
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
    const saved = await db().collection("beta2Applicants_test").doc(await sha256(email)).get();
    expect(saved.get("lang")).toBe("en");
  });

  test("⑬ 메뉴바가 장면을 가리지 않는다 — 1440 · 390 (대표 요청)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${POST}/?lang=ko`);
      const bar = await page.locator(".wc-nav-bar").boundingBox();
      const stage = await page.getByTestId("landing-stage").boundingBox();
      const title = await page.getByTestId("landing-title-1").boundingBox();
      const vs = await page.getByTestId("landing-vs-1").boundingBox();
      expect(bar && stage && title && vs).toBeTruthy();
      const barBottom = bar!.y + bar!.height;
      expect(stage!.y, `무대 위 끝(${width})`).toBeGreaterThanOrEqual(barBottom - 0.5);
      expect(title!.y, `제목(${width})`).toBeGreaterThanOrEqual(barBottom);
      expect(vs!.y, `VS(${width})`).toBeGreaterThanOrEqual(barBottom);
      await shot(page, `post-navbar-clear-${width}`);
    }
  });

  test("⑭ 2차 베타가 닫히면 박스가 없고 /apply 는 조각 없이 첫 화면으로", async ({ page, request }) => {
    await page.goto(`${CLOSED}/?lang=ko`);
    await expect(landing(page)).toBeVisible();
    await expect(page.locator("#beta")).toHaveCount(0);
    await expect(page.locator("#preregister")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const res = await request.get(`${CLOSED}/apply?utm_source=email`, { maxRedirects: 0 });
    expect(res.headers()["location"]).toMatch(/^(https?:\/\/[^/]+)?\/\?utm_source=email$/);
    await shot(page, "post-beta2-closed-1440", true);
  });
});

test.describe("사전 점검 캡처 — 폭 · 움직임 줄이기", () => {
  for (const [name, base] of [["pre", PRE], ["post", POST]] as const) {
    for (const width of [1440, 1920, 2560, 390]) {
      test(`${name} · ${width} 폭 — 무대는 1440 에서 멈추고 가운데 · 가로 스크롤 없음`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
        await page.goto(`${base}/${name === "pre" ? "launch" : ""}?lang=ko`);
        const stage = await page.getByTestId("landing-stage").boundingBox();
        expect(stage).toBeTruthy();
        expect(stage!.width).toBeLessThanOrEqual(1440.5);
        expect(stage!.width).toBeCloseTo(Math.min(width, 1440), 0);
        expect(stage!.x + stage!.width / 2).toBeCloseTo(width / 2, 0);
        expect(stage!.height / stage!.width).toBeCloseTo(800 / 1440, 2);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        await shot(page, `${name}-${width}-top`);
        await shot(page, `${name}-${width}-full`, true);
      });
    }
  }

  test("움직임 줄이기 — 1번 매치가 움직임 없이 그대로 보인다", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${PRE}/launch?lang=ko`);
    await expect(page.getByTestId("landing-title-1")).toBeVisible();
    await expect(page.getByTestId("landing-vs-1")).toBeVisible();
    const running = await page.getByTestId("landing-stage").evaluate((el) =>
      el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length,
    );
    expect(running).toBe(0);
    await page.waitForTimeout(9_000);
    await expect(page.getByTestId("landing-title-1")).toBeVisible();
    await expect(page.getByTestId("landing-pick-2")).toBeHidden();
    await shot(page, "pre-reduced-motion-1440");
  });

  test("마우스를 올리면 멈춘다", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko`);
    await expect(page.getByTestId("landing-pick-1")).toBeVisible();
    await page.getByTestId("landing-stage").hover({ position: { x: 700, y: 120 } });
    await page.waitForTimeout(9_000);
    await expect(page.getByTestId("landing-pick-1")).toBeVisible();
    await expect(page.getByTestId("landing-pick-2")).toBeHidden();
  });
});
