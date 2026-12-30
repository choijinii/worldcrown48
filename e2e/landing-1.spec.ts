/**
 * LANDING-1 E2E — 랜딩 페이지 · 반달 교대 · 2차 베타 신청 · 사전 등록 (지시서 §10-2 의 길 그대로).
 *
 * playwright.landing.config.ts 가 에뮬레이터 안에서 같은 빌드를 셋 띄운다: 런칭 전(커튼 켜짐) · 런칭 뒤 ·
 * 런칭 뒤 + 2차 베타 닫힘. 실서비스에 닿지 않는다 — 신청은 시험 메일(@wc48.test)로 에뮬레이터에 저장된다.
 * 캡처는 test-results-landing/precheck/ 에 모은다(사전 점검 표의 증거).
 *
 * 1번 장면을 보는 시험은 `?landing=1`, 2번 장면을 보는 시험은 `?landing=2` 로 못 박는다 — 시험이 도는 날짜(반달 교대)에 흔들리지 않게.
 * 15일/16일 날짜 고정은 유닛(lib/__tests__/landing/variant.test.ts)이 증거다 — 브라우저 시계로는 서버 날짜를 못 바꾼다.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { E2E_BETA_SECRET, LANDING_PORTS } from "../playwright.landing.config";
import { adminApp, collectConsoleErrors, db, expectNoConsoleErrors, resetEmulators } from "./emulator/helpers";
import { seedLandingTournaments } from "./landingSeed";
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
  // LANDING-DEADLINE-1 — 랜딩은 대표 대회 문서를 읽어 마감 · 비공개를 뺀다. 이 시험들은 5개가 모두 진행 중인 날.
  await seedLandingTournaments();
  for (const base of [PRE, POST, CLOSED]) await hideConsentBar(page, base);
});

test.describe("런칭 전", () => {
  test("① / → /launch → 박스 2개 → [참가하기] → 2차 베타 박스로 스크롤 → 신청 → 저장 · 다시 신청은 중복", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${PRE}/?lang=ko&landing=1`);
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
    // BETA-GATE-2 — 성공 안내는 정중한 로그인 요청으로 바뀌었다(대표 승인 2026-12-07). 길 전체는 e2e/beta-gate-2.spec.ts.
    await expect(
      page.locator("#beta").getByText("신청해 주셔서 고맙습니다. 베타 테스터의 기록을 남기려면 로그인이 필요해요. 구글 로그인 부탁드립니다."),
    ).toBeVisible();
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
    // BETA-GATE-2 후속 — 다시 신청한 분에게도 로그인 요청 · 버튼 · 설문 줄(대표 2026-12-07). 길 전체는 e2e/beta-gate-2.spec.ts.
    await expect(page.locator("#beta").getByText("이미 신청하셨어요. 베타 테스터의 기록을 남기려면 로그인이 필요해요. 구글 로그인 부탁드립니다.")).toBeVisible();
    await expect(page.locator("#beta").getByText("이미 등록된 이메일입니다.")).toHaveCount(0);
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
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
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

  test("⑥ ?landing=1 → 1번 떠오르는 매치 · ?landing=2 → 2번 영화관 스크린 · 못 읽는 값은 날짜대로", async ({ page }) => {
    await page.goto(`${PRE}/launch?landing=1`);
    await expect(landing(page)).toHaveAttribute("data-landing-variant", "1");
    await expect(page.getByTestId("landing-stage")).toBeVisible();
    await expect(page.getByTestId("landing-cinema")).toHaveCount(0);

    await page.goto(`${PRE}/launch?landing=2`);
    await expect(landing(page)).toHaveAttribute("data-landing-variant", "2");
    await expect(page.getByTestId("landing-cinema")).toBeVisible();
    await expect(page.getByTestId("landing-stage")).toHaveCount(0);

    // 날짜로 정해지는 쪽(한국 날짜 1~15일 1번 · 16일~ 2번) — 경계는 유닛이 본다. 여기서는 서버가 정한 것과 화면이 맞는지만.
    await page.goto(`${PRE}/launch?landing=abc`);
    const byDate = await landing(page).getAttribute("data-landing-variant");
    expect(["1", "2"]).toContain(byDate);
    await expect(page.getByTestId(byDate === "2" ? "landing-cinema" : "landing-stage")).toBeVisible();
  });

  test("⑦ 세 언어 — 제목 · 단추가 바뀐다", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const rows = [
      ["ko", "참가하기", "2차 베타 신청", FIRST.title.ko],
      ["en", "Pick Now", "2nd Beta Sign-up", FIRST.title.en],
      ["es", "Elige ahora", "Inscripción Beta 2", FIRST.title.es],
    ] as const;
    for (const [lang, pick, beta, title] of rows) {
      await page.goto(`${PRE}/launch?lang=${lang}&landing=1`);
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
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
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
    await page.goto(`${POST}/?lang=ko&landing=1`);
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

    await page.goto(`${POST}/?lang=ko&landing=1`);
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

  // BETA-DATE-1 — 2차 베타 마감 12/30(원장 D-169). 박스와 안내 창에 새 날짜가 보이고 옛 날짜(12/20)는 화면 어디에도 없다.
  for (const [lang, deadline, intro] of [
    ["ko", "12월 30일(수)까지", "12월 30일까지 모집합니다."],
    ["en", "Dec 30 (Wed)", "Open until December 30."],
    ["es", "30 dic (mié)", "Abierto hasta el 30 de diciembre."],
  ] as const) {
    test(`/apply · ${lang} — 2차 베타 마감이 12월 30일 · 안내 창도 같은 날 · 옛 날짜 없음`, async ({ page }) => {
      const OLD = /12월 20일|Dec(ember)? 20\b|\b20 (de )?dic/i;
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${POST}/apply?lang=${lang}`);
      expect(new URL(page.url()).hash).toBe("#beta");
      await expect(page.locator("#beta").getByText(deadline, { exact: true })).toBeVisible();
      expect(await page.locator("body").innerText()).not.toMatch(OLD);
      await page.locator("#beta").scrollIntoViewIfNeeded();
      await shot(page, `beta-date-box-${lang}-1440`);
      await page.getByTestId("beta2-survey-button").click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText(intro);
      expect(await page.locator("body").innerText()).not.toMatch(OLD);
      await shot(page, `beta-date-modal-${lang}-1440`);
    });
  }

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
      await page.goto(`${POST}/?lang=ko&landing=1`);
      const bar = await page.locator(".wc-nav-bar").boundingBox();
      // 보이는 틀을 잰다 — 휴대폰에서는 무대 위쪽을 틀이 잘라 낸다(시안 M-mobile).
      const stage = await page.getByTestId("landing-frame").boundingBox();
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
    await page.goto(`${CLOSED}/?lang=ko&landing=1`);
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
        await page.goto(`${base}/${name === "pre" ? "launch" : ""}?lang=ko&landing=1`);
        const stage = await page.getByTestId("landing-stage").boundingBox();
        expect(stage).toBeTruthy();
        expect(stage!.width).toBeLessThanOrEqual(1440.5);
        // 390 은 휴대폰 배치 — 무대를 0.42 배로 두고 위쪽만 잘라 보인다(시안 M-mobile).
        expect(stage!.width).toBeCloseTo(width === 390 ? 1440 * 0.42 : Math.min(width, 1440), 0);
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
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await expect(page.getByTestId("landing-title-1")).toBeVisible();
    await expect(page.getByTestId("landing-vs-1")).toBeVisible();
    const running = await page.getByTestId("landing-frame").evaluate((el) =>
      el.parentElement!.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length,
    );
    expect(running).toBe(0);
    await page.waitForTimeout(9_000);
    await expect(page.getByTestId("landing-title-1")).toBeVisible();
    await expect(page.getByTestId("landing-pick-2")).toBeHidden();
    await shot(page, "pre-reduced-motion-1440");
  });

  test("마우스를 올리면 멈춘다", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await expect(page.getByTestId("landing-pick-1")).toBeVisible();
    await page.getByTestId("landing-stage").hover({ position: { x: 700, y: 120 } });
    await page.waitForTimeout(9_000);
    await expect(page.getByTestId("landing-pick-1")).toBeVisible();
    await expect(page.getByTestId("landing-pick-2")).toBeHidden();
  });
});

test.describe("1번 휴대폰 배치 (시안 M-mobile)", () => {
  test("㉑ 390 — 장면은 위에 잘라 넣고, 그 아래로 제목 → 폭 전체 [참가하기] → 작은 그림 5장", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    const box = async (id: string) => {
      const b = await page.getByTestId(id).boundingBox();
      expect(b, id).toBeTruthy();
      return b!;
    };
    const frame = await box("landing-frame");
    const vs = await box("landing-vs-1");
    const title = await box("landing-title-1");
    const pick = await box("landing-pick-1");
    const thumbs = await box("landing-thumbs-1");

    // 장면 — 시안: 390 폭에 높이 260, 무대는 0.42 배로 가운데.
    expect(frame.width).toBeCloseTo(390, 0);
    expect(frame.height).toBeCloseTo(260, 0);
    const stage = await box("landing-stage");
    expect(stage.width).toBeCloseTo(1440 * 0.42, 0);
    expect(vs.y).toBeGreaterThanOrEqual(frame.y);
    expect(vs.y + vs.height).toBeLessThanOrEqual(frame.y + frame.height);

    // 장면 아래 — 제목 → [참가하기] → 작은 그림.
    const frameBottom = frame.y + frame.height;
    expect(title.y).toBeGreaterThanOrEqual(frameBottom - 0.5);
    expect(title.x).toBeCloseTo(20, 0);
    expect(pick.y).toBeGreaterThanOrEqual(title.y + title.height);
    expect(pick.x).toBeCloseTo(20, 0);
    expect(pick.width).toBeCloseTo(350, 0);
    expect(pick.height).toBeGreaterThanOrEqual(52);
    expect(thumbs.y).toBeGreaterThanOrEqual(pick.y + pick.height);
    const sizes = await page.getByTestId("landing-thumbs-1").locator("> span").evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return [Math.round(r.width), Math.round(r.height), Math.round(r.left)];
      }),
    );
    // 5장은 폭에 맞춰 같은 비율로 줄어든다 — 390 폭: (350 − 간격 40) ÷ 5 = 62 × 35.
    expect(sizes).toEqual([[62, 35, 20], [62, 35, 92], [62, 35, 164], [62, 35, 236], [62, 35, 308]]);
    await expect(page.getByTestId("landing-title-1").locator("span").last()).toHaveCSS("font-size", "21px");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await shot(page, "mobile-rising-390-top");

    // [참가하기] — 런칭 전은 2차 베타 박스로.
    await page.getByTestId("landing-pick-1").click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
    await expect(page.locator("#beta")).toBeInViewport();
  });

  test("㉒ 390 — 세 언어 모두 제목이 [참가하기]와 겹치지 않는다 · 8초 뒤 둘째 매치로 넘어간다", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const lang of ["ko", "en", "es"]) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${PRE}/launch?lang=${lang}&landing=1`);
      const title = (await page.getByTestId("landing-title-1").boundingBox())!;
      const pick = (await page.getByTestId("landing-pick-1").boundingBox())!;
      expect(pick.y, lang).toBeGreaterThanOrEqual(title.y + title.height);
      await shot(page, `mobile-rising-390-${lang}`);
    }
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await expect(page.getByTestId("landing-pick-1")).toBeVisible();
    await expect(page.getByTestId("landing-pick-2")).toBeHidden();
    await expect(page.getByTestId("landing-pick-2")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("landing-pick-1")).toBeHidden();
    const title2 = (await page.getByTestId("landing-title-2").boundingBox())!;
    const pick2 = (await page.getByTestId("landing-pick-2").boundingBox())!;
    expect(pick2.y).toBeGreaterThanOrEqual(title2.y + title2.height - 1);
  });

  test("㉓ 1440 — [참가하기] 아랫변 = 작은 그림 줄 아랫변 · 제목은 버튼 위 69(원장 D-188) · 모두 장면 안", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    const frame = (await page.getByTestId("landing-frame").boundingBox())!;
    const title = (await page.getByTestId("landing-title-1").boundingBox())!;
    const pick = (await page.getByTestId("landing-pick-1").boundingBox())!;
    const thumbs = await page.getByTestId("landing-thumbs-1").locator("> span").evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return [Math.round(r.width), Math.round(r.height)];
      }),
    );
    expect(frame.height).toBeCloseTo(800, 0);
    expect(title.x).toBeCloseTo(128, 0);
    expect(Math.abs(pick.y - (title.y + title.height) - 69)).toBeLessThanOrEqual(1);
    expect(pick.x).toBeCloseTo(128, 0);
    expect(pick.y + pick.height - frame.y).toBeCloseTo(696, 0);
    expect(pick.width).toBeCloseTo(320, 0);
    expect(thumbs).toEqual([[150, 84], [150, 84], [150, 84], [150, 84], [150, 84]]);
  });
});

test.describe("2번 영화관 스크린 (PR B)", () => {
  const cinema = (page: Page) => page.getByTestId("landing-cinema");
  const offset = async (page: Page) => Number(await cinema(page).getAttribute("data-offset"));
  /** 장면 안에서 가로 비율 p(0 = 왼쪽 끝 · 0.5 = 가운데 · 1 = 오른쪽 끝) 자리로 마우스를 옮긴다. */
  async function mouseTo(page: Page, p: number) {
    const box = (await cinema(page).boundingBox())!;
    await page.mouse.move(box.x + box.width * p, box.y + box.height * 0.9, { steps: 4 });
  }

  test("⑮ 스크린 10장 · 머리글 세 언어 · 스크린 안 제목과 참가하기 → · 이웃 스크린 사이 20px", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const rows = [
      ["ko", "지금 상영 중인 매치, 스크린을 누르면 바로 들어갑니다", "참가하기 →"],
      ["en", "Now showing — tap a screen to jump right in", "Pick Now →"],
      ["es", "En cartelera: toca una pantalla para entrar", "Elige ahora →"],
    ] as const;
    for (const [lang, head, pick] of rows) {
      await page.goto(`${PRE}/launch?lang=${lang}&landing=2`);
      await expect(page.getByTestId("landing-cinema-head")).toContainText("NOW SHOWING");
      await expect(page.getByTestId("landing-cinema-head")).toContainText(head);
      await expect(page.locator('a[data-testid^="landing-screen-"]')).toHaveCount(10);
      const center = page.getByTestId("landing-screen-0");
      await expect(center).toContainText(FIRST.title[lang]);
      await expect(center).toContainText(pick);
      await shot(page, `cinema-lang-${lang}`);
    }
    // 가운데 스크린(0번)과 오른쪽 이웃(1번) · 왼쪽 이웃(마지막 9번) 사이가 화면에서 20px 벌어진다(± 1px · 대표 2026-12-30 · 원장 D-188).
    const [c, r, l] = await Promise.all(
      [0, 1, 9].map(async (i) => (await page.getByTestId(`landing-screen-${i}`).boundingBox())!),
    );
    expect(Math.abs(r.x - (c.x + c.width) - 20)).toBeLessThanOrEqual(1);
    expect(Math.abs(c.x - (l.x + l.width) - 20)).toBeLessThanOrEqual(1);
    // 박스 · 소개는 1번과 같다. 배너 자리 없음.
    await expect(page.locator("#beta")).toBeVisible();
    await expect(page.locator("#preregister")).toBeVisible();
    await expect(page.locator("[data-banner-slot]")).toHaveCount(0);
    await expectNoConsoleErrors(errors);
  });

  test("⑯ 천천히 흐른다 → 마우스 가운데면 멈춤 → 오른쪽 끝이면 멈추지 않고 한 바퀴 → 왼쪽 끝이면 거꾸로 → 떼면 다시 천천히", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko&landing=2`);
    await expect(cinema(page)).toHaveAttribute("data-ready", "true");
    await page.mouse.move(2, 2);
    const o0 = await offset(page);
    await page.waitForTimeout(2_000);
    const o1 = await offset(page);
    expect(o1 - o0).toBeGreaterThan(0.08);
    expect(o1 - o0).toBeLessThan(0.3);

    await mouseTo(page, 0.5);
    await page.waitForTimeout(2_000);
    const stopA = await offset(page);
    await page.waitForTimeout(1_500);
    expect(Math.abs((await offset(page)) - stopA)).toBeLessThan(0.01);

    await mouseTo(page, 0.99);
    const beforeSpin = await offset(page);
    await page.waitForTimeout(8_000);
    const afterSpin = await offset(page);
    expect(afterSpin - beforeSpin).toBeGreaterThan(8); // 8초에 8칸 넘게 돈다(빠르기는 스크린 수와 상관없음 · 스크린 10장)

    await mouseTo(page, 0.01);
    await page.waitForTimeout(3_000);
    expect(await offset(page)).toBeLessThan(afterSpin);

    await mouseTo(page, 0.5);
    await page.waitForTimeout(2_000);
    const stopB = await offset(page);
    await page.waitForTimeout(1_000);
    expect(Math.abs((await offset(page)) - stopB)).toBeLessThan(0.01);

    await page.mouse.move(2, 2); // 장면 밖으로 — 다시 천천히 흐른다
    await page.waitForTimeout(2_500);
    expect((await offset(page)) - stopB).toBeGreaterThan(0.05);
  });

  test("⑰ 스크린을 누르면 — 런칭 전은 2차 베타 박스로 · 런칭 뒤면 매치 무대", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${PRE}/launch?lang=ko&landing=2`);
    await expect(landing(page)).toHaveAttribute("data-pick-mode", "scroll");
    await expect(page.locator("#beta")).not.toBeInViewport();
    await page.getByTestId("landing-screen-0").click();
    await expect(page.locator("#beta")).toBeInViewport();
    expect(new URL(page.url()).pathname).toBe("/launch");

    await page.goto(`${POST}/?lang=ko&landing=2`);
    await expect(landing(page)).toHaveAttribute("data-pick-mode", "arena");
    for (const i of [0, 1, 7]) {
      const m = LANDING_MATCHES[i % LANDING_MATCHES.length];
      await expect(page.getByTestId(`landing-screen-${i}`)).toHaveAttribute("href", `/arena/${m.tournamentId}`);
    }
    await page.getByTestId("landing-screen-1").click();
    await page.waitForURL(`**/arena/${LANDING_MATCHES[1].tournamentId}**`);
  });

  test("⑱ 움직임 줄이기 — 스스로 흐르지 않고 마우스를 따라 돌지도 않는다", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${PRE}/launch?lang=ko&landing=2`);
    await expect(cinema(page)).toHaveAttribute("data-ready", "true");
    await page.waitForTimeout(2_000);
    expect(await offset(page)).toBe(0);
    await mouseTo(page, 0.99);
    await page.waitForTimeout(2_000);
    expect(await offset(page)).toBe(0);
    await shot(page, "cinema-pre-reduced-motion-1440");
  });

  test("⑲ 휴대폰 390 — 손가락으로 끌면 돌아간다 · 끈 뒤에는 스크린이 눌리지 않는다 · 가로 스크롤 없음", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${PRE}/launch?lang=ko&landing=2`);
    await expect(cinema(page)).toHaveAttribute("data-ready", "true");
    const center = (await page.getByTestId("landing-screen-0").boundingBox())!;
    expect(center.width).toBeLessThanOrEqual(390 * 0.87);
    expect(center.x).toBeGreaterThanOrEqual(0);
    expect(center.x + center.width).toBeLessThanOrEqual(390);
    // 줄어든 무대에서도 제목 글자가 화면에서 12px 이상으로 보인다.
    const titlePx = await page.getByTestId("landing-screen-title-0").evaluate((el) => {
      const scale = el.getBoundingClientRect().width / (el as HTMLElement).offsetWidth;
      return parseFloat(getComputedStyle(el).fontSize) * scale;
    });
    expect(titlePx).toBeGreaterThanOrEqual(12);

    const y = center.y + center.height / 2;
    const touch = (type: string, x: number) =>
      page.getByTestId("landing-screen-0").dispatchEvent(type, {
        pointerId: 7,
        pointerType: "touch",
        isPrimary: true,
        clientX: x,
        clientY: y,
        bubbles: true,
        cancelable: true,
      });
    await touch("pointerdown", 300);
    for (const x of [260, 220, 180, 140, 100]) await touch("pointermove", x);
    await touch("pointerup", 100);
    // 200px 끌기 ÷ (580 × 390/674) = 0.596칸 — 왼쪽으로 끌면 다음 스크린이 온다.
    expect(await offset(page)).toBeCloseTo(200 / (580 * (390 / 674)), 1);
    // 끌고 난 바로 뒤의 누름은 무시한다 — 박스로 내려가지 않는다(화면이 그대로 맨 위).
    await page.getByTestId("landing-screen-0").dispatchEvent("click", { bubbles: true, cancelable: true });
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    // 그다음 누름은 다시 듣는다 — 2차 베타 박스가 화면 위쪽으로 올라온다.
    await page.getByTestId("landing-screen-0").dispatchEvent("click", { bubbles: true, cancelable: true });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await shot(page, "cinema-pre-390-dragged");
  });

  test("⑳ 런칭 뒤 — 메뉴바가 2번 머리글을 가리지 않는다 · 1440 · 390 (대표 요청)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${POST}/?lang=ko&landing=2`);
      const bar = await page.locator(".wc-nav-bar").boundingBox();
      const head = await page.getByTestId("landing-cinema-head").boundingBox();
      const root = await cinema(page).boundingBox();
      expect(bar && head && root).toBeTruthy();
      const barBottom = bar!.y + bar!.height;
      expect(root!.y, `장면 위 끝(${width})`).toBeGreaterThanOrEqual(barBottom - 0.5);
      expect(head!.y, `머리글(${width})`).toBeGreaterThanOrEqual(barBottom);
      // 머리글이 가운데 스크린과도 겹치지 않는다.
      const center = await page.getByTestId("landing-screen-0").boundingBox();
      expect(head!.y + head!.height, `머리글 아래 끝(${width})`).toBeLessThanOrEqual(center!.y + 0.5);
      await shot(page, `cinema-post-navbar-clear-${width}`);
    }
  });

  for (const [name, base] of [["pre", PRE], ["post", POST]] as const) {
    for (const width of [1440, 1920, 2560, 390]) {
      test(`캡처 2번 ${name} · ${width} 폭 — 1920 까지 넓어지고 가운데 · 가로 스크롤 없음`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
        await page.goto(`${base}/${name === "pre" ? "launch" : ""}?lang=ko&landing=2`);
        const root = (await cinema(page).boundingBox())!;
        expect(root.width).toBeCloseTo(Math.min(width, 1920), 0);
        expect(root.x + root.width / 2).toBeCloseTo(width / 2, 0);
        const center = (await page.getByTestId("landing-screen-0").boundingBox())!;
        expect(center.x + center.width / 2).toBeCloseTo(width / 2, 0);
        if (width >= 1440) expect(center.width).toBeCloseTo(580, 0);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        await shot(page, `cinema-${name}-${width}-top`);
        await shot(page, `cinema-${name}-${width}-full`, true);
      });
    }
  }

  test("녹화 — 마우스 왼쪽 끝 · 오른쪽 끝 · 가운데에서 3초씩", async ({ browser }) => {
    const dir = path.join(SHOTS, "cinema-video");
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      recordVideo: { dir, size: { width: 1440, height: 900 } },
    });
    await context.addCookies([{ name: "wc48_consent", value: `1.0.${Date.now() - 86_400_000}`, url: PRE }]);
    const page = await context.newPage();
    await page.goto(`${PRE}/launch?lang=ko&landing=2`);
    await expect(cinema(page)).toHaveAttribute("data-ready", "true");
    for (const p of [0.01, 0.99, 0.5]) {
      await mouseTo(page, p);
      await page.waitForTimeout(3_000);
    }
    const stopped = await offset(page);
    await page.waitForTimeout(1_000);
    expect(Math.abs((await offset(page)) - stopped)).toBeLessThan(0.02);
    const video = page.video();
    await context.close();
    const saved = path.join(dir, "cinema-left-right-center.webm");
    await video!.saveAs(saved);
    await test.info().attach("cinema-left-right-center", { path: saved, contentType: "video/webm" });
  });
});

/** 1번 장면 — 지금 매치 겹의 8초 애니메이션이 어디까지 왔나(ms). */
async function risingClock(page: Page): Promise<number> {
  return page.evaluate(() => {
    const el = document.querySelector('[data-testid^="landing-match-"][data-state="on"]');
    const a = el?.getAnimations().find((x) => x.effect && (x.effect as KeyframeEffect).target === el);
    return Number(a?.currentTime ?? NaN);
  });
}

test.describe("LANDING-PERF-1 — 가볍게 · 매치 5개 자리", () => {
  test("㉔ 1번 — 지금 매치 하나만 움직인다(쉬는 매치의 겹은 애니메이션 0개) · 마우스를 올리면 멈추고 떼면 멈춘 자리에서 잇는다", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await page.mouse.move(5, 880);
    await expect(page.getByTestId("landing-pick-1")).toBeVisible();
    const perMatch = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-testid^="landing-match-"]')).map((el) => [
        el.getAttribute("data-state"),
        el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length,
      ]),
    );
    expect(perMatch[0][0]).toBe("on");
    expect(Number(perMatch[0][1])).toBeGreaterThan(0);
    for (const [state, running] of perMatch.slice(1)) {
      expect(state).toBe("off");
      expect(running).toBe(0);
    }
    await page.getByTestId("landing-stage").hover({ position: { x: 700, y: 120 } });
    const held = await risingClock(page);
    await page.waitForTimeout(2_000);
    expect(Math.abs((await risingClock(page)) - held)).toBeLessThan(50);
    await page.mouse.move(5, 880);
    await page.waitForTimeout(1_000);
    const resumed = await risingClock(page);
    expect(resumed).toBeGreaterThan(held + 500);
    expect(resumed).toBeLessThan(held + 2_000); // 처음으로 돌아가지 않았다
    await expect(page.getByTestId("landing-rising")).toHaveAttribute("data-seq", "0");
  });

  test("㉕ 장면을 화면 밖으로 내리면 1번 · 2번 모두 멈추고, 돌아오면 멈춘 자리에서 잇는다", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await page.mouse.move(5, 880);
    await expect(page.getByTestId("landing-pick-1")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByTestId("landing-rising")).toHaveAttribute("data-paused", "true");
    const away = await risingClock(page);
    await page.waitForTimeout(2_000);
    expect(Math.abs((await risingClock(page)) - away)).toBeLessThan(50);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.getByTestId("landing-rising")).not.toHaveAttribute("data-paused", "true");
    await page.mouse.move(5, 880);
    await page.waitForTimeout(1_000);
    expect(await risingClock(page)).toBeGreaterThan(away + 500);
    await expect(page.getByTestId("landing-rising")).toHaveAttribute("data-seq", "0");

    await page.goto(`${PRE}/launch?lang=ko&landing=2`);
    const cine = page.getByTestId("landing-cinema");
    await expect(cine).toHaveAttribute("data-ready", "true");
    await page.mouse.move(2, 2);
    await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(cine).toHaveAttribute("data-looping", "false");
    const o1 = Number(await cine.getAttribute("data-offset"));
    await page.waitForTimeout(2_000);
    expect(Number(await cine.getAttribute("data-offset"))).toBe(o1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(cine).toHaveAttribute("data-looping", "true");
    await page.waitForTimeout(2_000);
    expect(Number(await cine.getAttribute("data-offset")) - o1).toBeGreaterThan(0.08);
  });

  test("㉖ 2번 — 커서를 가운데에 두면 빠르기가 0 이 된 뒤 프레임 반복이 멈추고, 바깥으로 옮기면 다시 돈다 · 천천히 흐름은 살아 있다", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko&landing=2`);
    const cine = page.getByTestId("landing-cinema");
    await expect(cine).toHaveAttribute("data-ready", "true");
    await page.mouse.move(2, 2);
    await expect(cine).toHaveAttribute("data-looping", "true");
    const box = (await cine.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.9, { steps: 4 });
    await expect(cine).toHaveAttribute("data-looping", "false", { timeout: 5_000 });
    await page.mouse.move(box.x + box.width * 0.95, box.y + box.height * 0.9, { steps: 4 });
    await expect(cine).toHaveAttribute("data-looping", "true");
    await page.mouse.move(2, 2);
    const o0 = Number(await cine.getAttribute("data-offset"));
    await page.waitForTimeout(3_000);
    expect(Number(await cine.getAttribute("data-offset"))).not.toBe(o0);
    await expect(cine).toHaveAttribute("data-looping", "true");
  });

  for (const lang of ["ko", "en", "es"] as const) {
    test(`㉗ 5개 · 1440 · ${lang} — 번호 01 / 05 · 작은 그림 5장 한 줄(오른쪽 끝 1312) · 제목이 작은 그림 · [참가하기]와 겹치지 않는다`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(`${PRE}/launch?lang=${lang}&landing=1`);
      await expect(page.getByTestId("landing-title-1")).toContainText("01 / 05");
      const frame = (await page.getByTestId("landing-frame").boundingBox())!;
      const title = (await page.getByTestId("landing-title-1").boundingBox())!;
      const pick = (await page.getByTestId("landing-pick-1").boundingBox())!;
      const thumbs = await page.getByTestId("landing-thumbs-1").locator("> span").evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      );
      expect(thumbs).toHaveLength(5);
      expect(thumbs[0].x - frame.x).toBeCloseTo(522, 0);
      expect(thumbs[4].x + thumbs[4].w - frame.x).toBeCloseTo(1312, 0);
      for (const t of thumbs) {
        expect(t.y).toBeCloseTo(thumbs[0].y, 0);
        expect([Math.round(t.w), Math.round(t.h)]).toEqual([150, 84]);
      }
      const hit = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; w: number; h: number }) =>
        a.x < b.x + b.w && b.x < a.x + a.width && a.y < b.y + b.h && b.y < a.y + a.height;
      for (const t of thumbs) expect(hit(title, t), `제목 ↔ 작은 그림 ${lang}`).toBe(false);
      for (const t of thumbs) expect(hit(pick, t), `[참가하기] ↔ 작은 그림 ${lang}`).toBe(false);
      expect(pick.y, `제목 ↔ [참가하기] ${lang}`).toBeGreaterThanOrEqual(title.y + title.height - 1);
      await shot(page, `five-rising-1440-${lang}`);
    });
  }

  test("㉘ 5개 · 390 — 작은 그림 5장이 한 줄 · 가로 스크롤 없음 · 세 언어 제목이 [참가하기]와 겹치지 않는다", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const lang of ["ko", "en", "es"]) {
      await page.goto(`${PRE}/launch?lang=${lang}&landing=1`);
      const thumbs = await page.getByTestId("landing-thumbs-1").locator("> span").evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, r: r.right };
        }),
      );
      expect(thumbs).toHaveLength(5);
      for (const t of thumbs) expect(t.y).toBeCloseTo(thumbs[0].y, 0);
      expect(thumbs[4].r).toBeLessThanOrEqual(390 - 20 + 0.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const title = (await page.getByTestId("landing-title-1").boundingBox())!;
      const pick = (await page.getByTestId("landing-pick-1").boundingBox())!;
      expect(pick.y, lang).toBeGreaterThanOrEqual(title.y + title.height);
      await shot(page, `five-rising-390-${lang}`);
    }
  });

  test("㉙ 5개 — 8초마다 다음 매치 · 5번째 뒤에는 1번으로 · 스크린 10장(매치마다 두 번)", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await page.mouse.move(5, 880);
    for (const k of [1, 2, 3, 4, 5, 1]) {
      await expect(page.getByTestId(`landing-pick-${k}`)).toBeVisible({ timeout: 15_000 });
    }
    await expect(page.getByTestId("landing-rising")).toHaveAttribute("data-seq", "5");
    await page.goto(`${PRE}/launch?lang=ko&landing=2`);
    const orders = await page.locator('a[data-testid^="landing-screen-"]').evaluateAll((els) => els.map((el) => Number(el.getAttribute("data-order"))));
    expect(orders).toEqual([1, 2, 3, 4, 5, 1, 2, 3, 4, 5]);
  });

  for (const [w, lang, px] of [
    [1440, "ko", 24], [1440, "en", 24], [1440, "es", 24],
    [1024, "ko", 24], [1024, "en", 24], [1024, "es", 24], [390, "en", 21], [390, "es", 21], [390, "ko", 21],
  ] as const) {
    test(`㉚ 제목 크기 — ${w} · ${lang} = ${px}px · 매치 5개 모두 (넓은 화면은 세 줄 이하) · [참가하기] 위에서 끝난다(원장 D-158)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: w, height: 1000 });
      await page.goto(`${PRE}/launch?lang=${lang}&landing=1`);
      await expect(page.getByTestId("landing-title-1")).toContainText("01 / 05");
      for (const k of [1, 2, 3, 4, 5]) {
        const m = await page.evaluate((k) => {
          const cap = document.querySelector(`[data-testid="landing-title-${k}"]`)!;
          const title = cap.querySelector("span:last-child") as HTMLElement;
          const cs = getComputedStyle(title);
          const r = title.getBoundingClientRect();
          const q = document.querySelector(`[data-testid="landing-pick-${k}"]`)!.getBoundingClientRect();
          // 화면에 그려진 줄 수 = 상자 높이 ÷ (줄 높이 × 장면 배율). 휴대폰 배치는 배율 1.
          const scale = r.height / title.offsetHeight;
          return { px: parseFloat(cs.fontSize), lines: Math.round(title.offsetHeight / parseFloat(cs.lineHeight)), bottom: r.bottom, pickTop: q.top, scale };
        }, k);
        expect(m.px, `매치 ${k} 글자 크기`).toBe(px);
        // 줄 수 기준은 넓은 화면만(원장 D-158) — 휴대폰은 제목 아래로 [참가하기]가 밀려 내려가는 배치라 줄 수와 상관없이 겹치지 않는다.
        if (w !== 390) expect(m.lines, `매치 ${k} 줄 수`).toBeLessThanOrEqual(3);
        expect(m.bottom, `매치 ${k} 제목 ↔ [참가하기]`).toBeLessThanOrEqual(m.pickTop + 1);
      }
      if (w === 1440) await shot(page, `title-${lang}-${w}`);
    });
  }

  test("㉛ 1번 — 사라지기 1초쯤 전부터 다음 매치를 미리 그려 둔다: 안 보이고(겹 모두 opacity 0 · 멈춤) · 눌리지 않고 · 키보드로 가지 않는다 · 차례가 오면 움직임만 시작한다", async ({ page }) => {
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await page.mouse.move(5, 880);
    const next = page.getByTestId("landing-match-2");
    await expect(page.getByTestId("landing-match-2")).toHaveAttribute("data-state", "off");
    await expect(next).toHaveAttribute("data-state", "next", { timeout: 8_000 });
    await expect(page.getByTestId("landing-info-2")).toHaveAttribute("data-state", "next");
    const clock = await risingClock(page);
    expect(clock).toBeGreaterThan(6_000);
    expect(clock).toBeLessThan(7_300);
    const look = await page.evaluate(() =>
      ["landing-match-2", "landing-info-2"].map((id) => {
        const root = document.querySelector(`[data-testid="${id}"]`)!;
        const anims = root.getAnimations({ subtree: true });
        return {
          display: getComputedStyle(root).display,
          running: anims.filter((a) => a.playState === "running").length,
          paused: anims.filter((a) => a.playState === "paused").length,
          // 움직이는 겹(애니메이션이 걸린 요소) 가운데 보이는 것 — 0 이어야 한다.
          shown: anims.filter((a) => Number(getComputedStyle((a.effect as KeyframeEffect).target as Element).opacity) > 0).length,
        };
      }),
    );
    for (const l of look) {
      expect(l.display).not.toBe("none");
      expect(l.running).toBe(0);
      expect(l.paused).toBeGreaterThan(0);
      expect(l.shown).toBe(0);
    }
    const pick2 = page.getByTestId("landing-pick-2");
    await expect(pick2).toHaveAttribute("tabindex", "-1");
    const hit = await pick2.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return top === el || el.contains(top);
    });
    expect(hit).toBe(false);
    await expect(page.getByTestId("landing-rising")).toHaveAttribute("data-seq", "1", { timeout: 3_000 });
    await expect(next).toHaveAttribute("data-state", "on");
    await expect(page.getByTestId("landing-match-1")).toHaveAttribute("data-state", "off");
    const running = await next.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
    expect(running).toBeGreaterThan(0);
    await expect(pick2).not.toHaveAttribute("tabindex", "-1");
  });
});
