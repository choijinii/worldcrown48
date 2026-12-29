/**
 * BETA-GATE-2 E2E — 신청하면 바로 통과 명단 · 신청 성공 뒤 구글 로그인 · 구글 메일 안내 · 설문 링크 네 곳 (지시서 §8 · §11).
 *
 * playwright.beta-gate.config.ts 가 에뮬레이터 안에서 같은 빌드를 셋 띄운다: 런칭 전(커튼 켜짐) · 런칭 뒤 ·
 * 런칭 뒤 + 2차 베타 닫힘. 실서비스에 닿지 않는다(프로젝트 id demo-wc48). 설문 링크는 주소 · 새 창 표시만 보고 누르지 않는다
 * (바깥 사이트를 부르지 않는다). 캡처는 test-results-beta-gate/precheck/ 에 모은다(사전 점검 표의 증거).
 *
 * ① 신청 → 성공 문구 · 버튼 · 설문 줄 ② 버튼 → /beta ③ 명단에 들어간 메일로 커튼 통과 ④ 런칭 뒤에도 [구글로 로그인하기] →
 * 그 자리에서 구글 로그인 → / ⑤ 2차 베타 칸 안내 글 3언어(사전 등록 칸은 그대로) ⑥ 설문 링크 네 곳이 같은 주소
 * ⑦ 완주 화면 설문 단추가 마감 전후로 보이고 사라짐.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as admin from "firebase-admin";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { GATE_PORTS } from "../playwright.beta-gate.config";
import {
  adminApp,
  collectConsoleErrors,
  db,
  expectNoConsoleErrors,
  resetEmulators,
  seedCategories,
  seedImageTournament,
} from "./emulator/helpers";
import { BETA2_SURVEY_URL } from "../lib/beta/survey";
import { seedLandingTournaments } from "./landingSeed";

const PRE = `http://localhost:${GATE_PORTS.pre}`;
const POST = `http://localhost:${GATE_PORTS.post}`;
const CLOSED = `http://localhost:${GATE_PORTS.closed}`;
const SHOTS = path.join(__dirname, "..", "test-results-beta-gate", "precheck");
const RUN = `${Date.now()}`;
const ALLOWLIST = "config/betaAllowlist";

mkdirSync(SHOTS, { recursive: true });

const COPY = {
  ko: {
    placeholder: "구글 이메일 주소 부탁드립니다",
    hint: "로그인할 때 쓰는 계정이에요",
    thanks: "신청해 주셔서 고맙습니다. 베타 테스터의 기록을 남기려면 로그인이 필요해요. 구글 로그인 부탁드립니다.",
    again: "이미 신청하셨어요. 베타 테스터의 기록을 남기려면 로그인이 필요해요. 구글 로그인 부탁드립니다.",
    signIn: "구글로 로그인하기",
    survey: "설문 참여하기",
    surveyNote: "여러 판 하시고 답해 주셔도 되고, 지금 답하셔도 돼요",
    step3: "짧은 설문에 답하기",
    preregPlaceholder: "이메일 주소",
  },
  en: {
    placeholder: "Your Google email address, please",
    hint: "It's the account you'll sign in with",
    thanks: "Thank you for applying. To keep your beta tester record, please sign in with Google.",
    again: "You've already applied. To keep your beta tester record, please sign in with Google.",
    signIn: "Sign in with Google",
    survey: "Take the survey",
    surveyNote: "Answer now, or after you play a few brackets",
    step3: "Answer a short survey",
    preregPlaceholder: "Email address",
  },
  es: {
    placeholder: "Tu correo de Google, por favor",
    hint: "Es la cuenta con la que iniciarás sesión",
    thanks: "Gracias por apuntarte. Para guardar tu registro de beta tester, inicia sesión con Google, por favor.",
    again: "Ya te apuntaste. Para guardar tu registro de beta tester, inicia sesión con Google, por favor.",
    signIn: "Iniciar sesión con Google",
    survey: "Responder la encuesta",
    surveyNote: "Responde ahora o después de jugar varias veces",
    step3: "Responde una breve encuesta",
    preregPlaceholder: "Correo electrónico",
  },
} as const;

async function shot(page: Page, name: string, fullPage = false) {
  const body = await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
  await test.info().attach(name, { body, contentType: "image/png" });
}

/** 동의 바를 숨긴다(흔적 쿠키) — 분석 동의 기록은 없다. */
async function hideConsentBar(page: Page) {
  const value = `1.0.${Date.now() - 86_400_000}`;
  await page.context().addCookies([PRE, POST, CLOSED].map((url) => ({ name: "wc48_consent", value, url })));
}

const sha256 = async (s: string) => (await import("node:crypto")).createHash("sha256").update(s).digest("hex");
const allowlist = async () => ((await db().doc(ALLOWLIST).get()).get("emails") as string[] | undefined) ?? null;

async function ensureUser(u: { uid: string; email: string }) {
  const auth = adminApp().auth();
  await auth.deleteUser(u.uid).catch(() => undefined);
  await auth.createUser({ uid: u.uid, email: u.email, emailVerified: true });
}

async function signIn(page: Page, uid: string) {
  const token = await adminApp().auth().createCustomToken(uid);
  await page.waitForFunction(() => typeof (window as unknown as { __wc48SignIn?: unknown }).__wc48SignIn === "function");
  await page.evaluate(async (t) => {
    await (window as unknown as { __wc48SignIn: (x: string) => Promise<unknown> }).__wc48SignIn(t);
  }, token);
}

async function apply(page: Page, email: string) {
  await page.getByTestId("beta2-email").fill(email);
  await page.getByTestId("beta2-submit").click();
}

/** 설문 링크 — 같은 주소 · 새 창으로 연다. */
/** 신청은 했지만 아직 로그인 전 — 설문 링크 두 곳(마감 줄 아래 단추 · 로그인 버튼 아래 줄)이 숨는다(대표 2026-12-10). */
async function expectSurveyHiddenUntilSignIn(page: Page) {
  await expect(page.getByTestId("beta2-after")).toBeVisible();
  await expect(page.getByTestId("beta2-signin")).toBeVisible();
  await expect(page.getByTestId("beta2-survey-button")).toHaveCount(0);
  await expect(page.getByTestId("beta2-survey-after")).toHaveCount(0);
  await expect(page.getByTestId("beta2-survey-line")).toHaveCount(0);
  await expect(page.getByTestId("beta2-after").locator("a, button")).toHaveCount(1); // 버튼은 [구글로 로그인하기] 하나
}

async function expectSurveyLink(link: Locator, label: string) {
  await expect(link, label).toBeVisible();
  await expect(link, label).toHaveAttribute("href", BETA2_SURVEY_URL);
  await expect(link, label).toHaveAttribute("target", "_blank");
  await expect(link, label).toHaveAttribute("rel", /noopener/);
}

function kstToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** 1판을 완주한 상태로 완주 화면을 연다(완주 화면 시험 e2e/emulator/complete-screen.spec.ts 와 같은 시드). */
async function openComplete(page: Page, base: string, tid: string, champion: string) {
  const uid = `e2e-gate2-fan-${tid}`;
  await page.goto(`${base}/pitch?lang=ko`);
  await signIn(page, uid);
  const now = admin.firestore.FieldValue.serverTimestamp();
  const batch = db().batch();
  batch.set(db().doc(`tournament_runs/${uid}_${tid}`), { runIndex: 1, runsToday: 1, lastRunDate: kstToday(), updatedAt: now });
  batch.set(db().doc(`roundProgress/${uid}_${tid}`), { userId: uid, tournamentId: tid, runIndex: 1, complete: true, championId: champion, updatedAt: now });
  await batch.commit();
  await page.goto(`${base}/arena/${tid}?lang=ko`);
  // ENTER-FIX-1 — 다른 곳에서 끝낸 대회 주소를 새로 열면 새 판 첫 매치가 열린다. 완주 화면은 그 자리 새로고침으로 본다.
  // 첫 화면(새 판 무대)이 다 그려진 뒤 새로고침한다 — 불러오는 중에 끊으면 Firestore 가 콘솔 오류를 찍는다.
  await expect(page.locator('[data-arena-surface="vs"]')).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByTestId("crown-modal")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: /다시 참여/ })).toBeEnabled({ timeout: 30_000 });
}

test.beforeEach(async ({ page }) => {
  await resetEmulators();
  // 통과 명단 문서는 실서비스처럼 이미 있다 — 함수는 없는 문서를 만들지 않는다.
  await db().doc(ALLOWLIST).set({ emails: ["first.tester@example.com"] });
  await hideConsentBar(page);
});

test.describe("런칭 전 — 신청하면 바로 들어간다", () => {
  test("①②③ 신청 → 성공 문구 · 버튼 · 설문 줄 → [구글로 로그인하기] → /beta → 그 메일의 구글 계정으로 로그인 → 확인됐습니다! → [월크48 들어가기] → 매치 무대", async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    const fan = { uid: `gate2-fan-${RUN}`, email: `Gate2.Fan.${RUN}@Example.com` };
    const email = fan.email.toLowerCase();
    await ensureUser(fan);
    await page.emulateMedia({ reducedMotion: "reduce" });

    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await expect(page.getByTestId("landing")).toHaveAttribute("data-pick-mode", "scroll");
    await expect(page.getByTestId("beta2-email")).toHaveAttribute("placeholder", COPY.ko.placeholder);
    await expect(page.getByTestId("beta2-hint")).toHaveText(COPY.ko.hint);
    await page.locator("#beta").scrollIntoViewIfNeeded();
    await shot(page, "pre-beta2-box-ko-1440");

    // 신청자가 넣은 대문자 섞인 주소 — 신청 명단 · 통과 명단에는 소문자로 들어간다.
    await apply(page, fan.email);
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
    const after = page.getByTestId("beta2-after");
    await expect(after.locator(".wl-thanks")).toHaveText(COPY.ko.thanks);
    await expect(page.locator("#beta").getByText("명단에 등록되었습니다!")).toHaveCount(0);
    const button = page.getByTestId("beta2-signin");
    await expect(button).toHaveText(COPY.ko.signIn);
    await expectSurveyHiddenUntilSignIn(page);
    await shot(page, "pre-beta2-after-apply-1440");

    expect((await db().collection("beta2Applicants").doc(await sha256(email)).get()).get("email")).toBe(email);
    expect(await allowlist()).toEqual(["first.tester@example.com", email]);

    // ② 버튼 → /beta
    await button.click();
    await page.waitForURL(`${PRE}/beta`);
    await expect(page.getByTestId("beta-page")).toBeVisible();
    await expect(page.getByTestId("beta-signin")).toBeVisible();

    // ③ 그 메일의 구글 계정으로 로그인(에뮬레이터 계정 · 구글 창으로 들어와도 같은 길) → 명단 확인 → 통과증
    await signIn(page, fan.uid);
    await expect(page.getByTestId("beta-allowed")).toHaveText("확인됐습니다! 이제 들어가실 수 있어요.");
    await shot(page, "pre-beta-allowed-1440");
    await page.getByTestId("beta-enter").click();
    await page.waitForURL(`${PRE}/`);
    await expect(page.getByTestId("landing")).toHaveAttribute("data-pick-mode", "arena");
    // 한국 날짜 16일부터는 2번 장면(영화관 스크린)이라 [참가하기] 단추가 없다 — 1번 장면으로 못 박고 같은 통과증으로 다시 연다
    // (landing-1.spec.ts 와 같은 규칙 · 시험이 도는 날짜에 흔들리지 않게).
    // 랜딩은 대표 매치의 대회 문서를 읽어 마감 · 비공개를 빼고, 0개면 매치 장면을 그리지 않는다(LANDING-DEADLINE-1 ·
    // 대표 2026-12-27) — 대표 대회 5개를 진행 중으로 심어 [참가하기]가 있게 한다.
    await seedLandingTournaments();
    await page.goto(`${PRE}/?lang=ko&landing=1`);
    await expect(page.getByTestId("landing")).toHaveAttribute("data-pick-mode", "arena");
    // [참가하기] → 매치 무대 주소가 열린다(커튼이 /launch 로 되돌리지 않는다).
    await page.getByTestId("landing-pick-1").click();
    await page.waitForURL(/\/arena\//);
    expect(new URL(page.url()).pathname).toMatch(/^\/arena\/[^/]+$/);
    await shot(page, "pre-entered-arena-1440");
    await expectNoConsoleErrors(errors);
  });

  test("같은 메일로 다시 신청 → 이미 신청 안내 · [구글로 로그인하기] · 설문 줄 → /beta → 로그인 → 입장 · 통과 명단에는 한 번만", async ({ page }) => {
    const fan = { uid: `gate2-twice-${RUN}`, email: `gate2-twice-${RUN}@example.com` };
    const email = fan.email;
    await ensureUser(fan);
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await apply(page, email);
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");

    // 창을 닫았다가 돌아온 분 — 같은 메일(대문자 섞임)로 다시 신청.
    await page.reload();
    await apply(page, email.toUpperCase());
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "duplicate");
    const after = page.getByTestId("beta2-after");
    await expect(after.locator(".wl-thanks")).toHaveText(COPY.ko.again);
    await expect(page.locator("#beta").getByText("이미 등록된 이메일입니다.")).toHaveCount(0);
    await expect(page.locator("#beta").getByText(COPY.ko.thanks)).toHaveCount(0);
    await expect(page.getByTestId("beta2-signin")).toHaveText(COPY.ko.signIn);
    await expectSurveyHiddenUntilSignIn(page);
    await page.locator("#beta").scrollIntoViewIfNeeded();
    await shot(page, "pre-beta2-again-1440");
    expect((await db().collection("beta2Applicants").get()).size).toBe(1);
    expect(await allowlist()).toEqual(["first.tester@example.com", email]);

    await page.getByTestId("beta2-signin").click();
    await page.waitForURL(`${PRE}/beta`);
    await signIn(page, fan.uid);
    await expect(page.getByTestId("beta-allowed")).toBeVisible();
    await page.getByTestId("beta-enter").click();
    await page.waitForURL(`${PRE}/`);
    await expect(page.getByTestId("landing")).toHaveAttribute("data-pick-mode", "arena");
  });

  test("신청은 돼 있는데 통과 명단에 없던 분이 다시 신청 → 그때 명단에 들어가고 로그인하면 통과", async ({ page }) => {
    const fan = { uid: `gate2-early-${RUN}`, email: `gate2-early-${RUN}@example.com` };
    await ensureUser(fan);
    // 명단 추가 없이 신청만 저장돼 있던 상태.
    await db().collection("beta2Applicants").doc(await sha256(fan.email)).set({ email: fan.email, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    expect(await allowlist()).toEqual(["first.tester@example.com"]);

    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await apply(page, fan.email);
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "duplicate");
    await expect(page.getByTestId("beta2-after").locator(".wl-thanks")).toHaveText(COPY.ko.again);
    expect(await allowlist()).toEqual(["first.tester@example.com", fan.email]);
    expect((await db().collection("beta2Applicants").get()).size).toBe(1);

    await page.getByTestId("beta2-signin").click();
    await page.waitForURL(`${PRE}/beta`);
    await signIn(page, fan.uid);
    await expect(page.getByTestId("beta-allowed")).toBeVisible();
  });

  for (const lang of ["ko", "en", "es"] as const) {
    test(`다시 신청한 분 안내 문구 · 버튼 · 설문 줄 — ${lang}`, async ({ page }) => {
      const c = COPY[lang];
      const email = `e2e-${RUN}-again-${lang}@wc48.test`;
      await page.goto(`${PRE}/launch?lang=${lang}&landing=1`);
      await apply(page, email);
      await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
      await page.reload();
      await apply(page, email);
      const after = page.getByTestId("beta2-after");
      await expect(after.locator(".wl-thanks")).toHaveText(c.again);
      await expect(page.getByTestId("beta2-signin")).toHaveText(c.signIn);
      await expectSurveyHiddenUntilSignIn(page);
      // 시험 메일은 다시 신청해도 통과 명단에 들어가지 않는다.
      expect(await allowlist()).toEqual(["first.tester@example.com"]);
      await page.locator("#beta").scrollIntoViewIfNeeded();
      await shot(page, `pre-beta2-again-${lang}-1440`);
    });
  }

  test("런칭 뒤 — 다시 신청한 분에게도 같은 안내 · 그 자리에서 구글 로그인하는 버튼", async ({ page }) => {
    const email = `e2e-${RUN}-again-post@wc48.test`;
    await page.goto(`${POST}/launch?lang=ko&landing=1`);
    await apply(page, email);
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
    await page.reload();
    await apply(page, email);
    const after = page.getByTestId("beta2-after");
    await expect(after).toHaveAttribute("data-entry", "sign-in");
    await expect(after.locator(".wl-thanks")).toHaveText(COPY.ko.again);
    await expect(page.getByTestId("beta2-signin")).toHaveText(COPY.ko.signIn);
    await shot(page, "post-beta2-again-1440");
  });

  test("시험 메일(@wc48.test)로 신청 → 시험 모음에만 · 통과 명단에 들어가지 않는다", async ({ page }) => {
    const email = `e2e-${RUN}-gate2@wc48.test`;
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await apply(page, email);
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
    expect((await db().collection("beta2Applicants_test").doc(await sha256(email)).get()).exists).toBe(true);
    expect((await db().collection("beta2Applicants").get()).size).toBe(0);
    expect(await allowlist()).toEqual(["first.tester@example.com"]);
  });

  test("명단에 없는 계정은 여전히 들어가지 못한다 — 신청하지 않은 메일로 로그인", async ({ page }) => {
    const stranger = { uid: `gate2-stranger-${RUN}`, email: `gate2-stranger-${RUN}@example.com` };
    await ensureUser(stranger);
    await page.goto(`${PRE}/beta`);
    await signIn(page, stranger.uid);
    await expect(page.getByTestId("beta-denied")).toBeVisible();
    await page.goto(`${PRE}/`);
    expect(new URL(page.url()).pathname).toBe("/launch");
  });

  for (const lang of ["ko", "en", "es"] as const) {
    test(`⑤ 2차 베타 칸 안내 글 · 칸 아래 한 줄 · 신청 성공 뒤 문구 — ${lang} · 사전 등록 칸은 그대로`, async ({ page }) => {
      const c = COPY[lang];
      await page.goto(`${PRE}/launch?lang=${lang}&landing=1`);
      await expect(page.getByTestId("beta2-email")).toHaveAttribute("placeholder", c.placeholder);
      await expect(page.getByTestId("beta2-hint")).toHaveText(c.hint);
      await expect(page.getByTestId("beta2-survey-step")).toHaveText(c.step3);
      await expect(page.getByTestId("beta2-survey-button")).toHaveText(c.survey);
      // 사전 등록 칸 — 안내 글 그대로 · 구글 메일 한 줄 없음 · 3번은 링크가 아니다.
      const prereg = page.locator("#preregister");
      await expect(prereg.locator("input[type=email]")).toHaveAttribute("placeholder", c.preregPlaceholder);
      await expect(prereg.locator(".wl-hint")).toHaveCount(0);
      await expect(prereg.locator("a[target=_blank]")).toHaveCount(0);
      await page.locator("#beta").scrollIntoViewIfNeeded();
      await shot(page, `pre-beta2-box-${lang}-1440`);

      await apply(page, `e2e-${RUN}-${lang}@wc48.test`);
      const after = page.getByTestId("beta2-after");
      await expect(after.locator(".wl-thanks")).toHaveText(c.thanks);
      await expect(page.getByTestId("beta2-signin")).toHaveText(c.signIn);
      await expectSurveyHiddenUntilSignIn(page);
      await shot(page, `pre-beta2-after-apply-${lang}-1440`);
    });
  }

  test("휴대폰 폭(390) — 신청 칸 · 신청 성공 뒤가 화면을 넘치지 않는다", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await page.locator("#beta").scrollIntoViewIfNeeded();
    await shot(page, "pre-beta2-box-ko-390");
    await apply(page, `e2e-${RUN}-390@wc48.test`);
    await expect(page.getByTestId("beta2-after")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByTestId("beta2-after").scrollIntoViewIfNeeded();
    await shot(page, "pre-beta2-after-apply-ko-390");
  });
});

test.describe("런칭 뒤 — 같은 문구 · 같은 버튼", () => {
  test("④ 신청 → [구글로 로그인하기] → 그 자리에서 구글 로그인 → / 로 간다", async ({ page }) => {
    await page.goto(`${POST}/launch?lang=ko&landing=1`);
    await expect(page.getByTestId("landing")).toHaveAttribute("data-landing-phase", "post");
    await expect(page.getByTestId("beta2-email")).toHaveAttribute("placeholder", COPY.ko.placeholder);
    await apply(page, `e2e-${RUN}-post@wc48.test`);
    const after = page.getByTestId("beta2-after");
    await expect(after).toHaveAttribute("data-entry", "sign-in");
    await expect(after.locator(".wl-thanks")).toHaveText(COPY.ko.thanks);
    const button = page.getByTestId("beta2-signin");
    await expect(button).toHaveText(COPY.ko.signIn);
    await expectSurveyHiddenUntilSignIn(page);
    await shot(page, "post-beta2-after-apply-1440");

    // 버튼이 구글 로그인 창을 연다(에뮬레이터의 구글 로그인 창) — /beta 로 보내지 않는다.
    const [popup] = await Promise.all([page.waitForEvent("popup"), button.click()]);
    expect(new URL(page.url()).pathname).toBe("/launch");
    await popup.waitForLoadState("domcontentloaded");
    await popup.getByText("Add new account").click();
    await popup.getByText("Auto-generate user information").click();
    await popup.getByRole("button", { name: /Sign in with Google\.com/ }).click();

    await page.waitForURL(`${POST}/`);
    await expect(page.getByTestId("landing")).toBeVisible();
    // 구글 계정으로 로그인된 채다(익명 아님). 새 화면이 뜰 때 Firebase 가 저장된 계정을 잠깐 지웠다 다시 쓰므로(저장 자리 옮기기)
    // 한 번만 읽으면 그 틈에 걸린다(CI 에서 두 번 실패) — 자리를 잡을 때까지 본다.
    const signedIn = () =>
      page.evaluate(() => {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i)!;
          if (k.startsWith("firebase:authUser:")) {
            const u = JSON.parse(localStorage.getItem(k)!) as { isAnonymous?: boolean; providerData?: { providerId: string }[] };
            return !u.isAnonymous && (u.providerData ?? []).some((p) => p.providerId === "google.com");
          }
        }
        return false;
      });
    await expect.poll(signedIn, { timeout: 15_000 }).toBe(true);
    await shot(page, "post-after-google-signin-1440");
  });
});

test.describe("설문 링크", () => {
  test("⑥ 네 곳이 모두 같은 주소 · 새 창 — 랜딩 박스(둘) · 신청 성공 뒤 · 완주 화면 · /beta(둘)", async ({ page }) => {
    test.setTimeout(180_000);
    // ① 랜딩 페이지 2차 베타 박스
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await expectSurveyLink(page.getByTestId("beta2-survey-step"), "① 참여 순서 3번");
    await expectSurveyLink(page.getByTestId("beta2-survey-button"), "① 마감 줄 아래 [설문 참여하기]");
    // [설문 참여하기]는 마감 줄 아래 · 노란 신청 버튼보다 작다.
    const btn = (await page.getByTestId("beta2-survey-button").boundingBox())!;
    const deadline = (await page.locator("#beta").getByText("12월 30일(수)까지").boundingBox())!;
    const submit = (await page.getByTestId("beta2-submit").boundingBox())!;
    expect(btn.y).toBeGreaterThan(deadline.y);
    expect(btn.height).toBeLessThan(submit.height);

    // ② 신청 성공 뒤
    await apply(page, `e2e-${RUN}-links@wc48.test`);
    // 로그인 전에는 설문 링크 두 곳이 숨는다 — 로그인한 분의 신청 성공 뒤 링크는 beta-gate-3 가 본다.
    await expectSurveyHiddenUntilSignIn(page);

    // ④ /beta — 설문 버튼 두 곳(글자는 그대로 · 주소만 2차 설문)
    await page.goto(`${PRE}/beta`);
    await expectSurveyLink(page.getByTestId("beta-survey-top"), "④ /beta 위");
    await expect(page.getByTestId("beta-survey-top")).toHaveText("설문 참여하기 (5분) →");
    await expectSurveyLink(page.getByTestId("beta-survey-bottom"), "④ /beta 아래");
    await expect(page.locator('a[href*="docs.google.com/forms"]')).toHaveCount(2);

    // ③ 완주 화면
    await seedCategories();
    const { contestantIds } = await seedImageTournament("gate2-links");
    await openComplete(page, POST, "gate2-links", contestantIds[0]);
    await expectSurveyLink(page.getByTestId("run-survey-link"), "③ 완주 화면");
  });

  test("⑦ 완주 화면의 [설문 참여하기] — 2차 베타 마감 전에는 보이고, 마감 뒤 환경에서는 사라진다", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    await seedCategories();
    const { contestantIds } = await seedImageTournament("gate2-run");

    await openComplete(page, POST, "gate2-run", contestantIds[0]);
    const block = page.getByTestId("run-survey");
    await expect(block).toBeVisible();
    await expect(page.getByTestId("run-survey-link")).toHaveText(COPY.ko.survey);
    await expect(block).toContainText(COPY.ko.surveyNote);
    // 공유 버튼 줄 · [다시 참여] 아래에 놓인다 — [다시 참여]는 여전히 스크롤 없이 첫 화면에 통째로 보인다.
    const playAgain = page.getByRole("button", { name: /다시 참여/ });
    await expect(playAgain).toBeInViewport({ ratio: 1 });
    const shareY = (await page.getByRole("button", { name: "Share to X" }).boundingBox())!.y;
    const surveyY = (await page.getByTestId("run-survey-link").boundingBox())!.y;
    expect(surveyY).toBeGreaterThan(shareY);
    expect(surveyY).toBeGreaterThan((await playAgain.boundingBox())!.y);
    await shot(page, "post-complete-survey-1440");

    await openComplete(page, CLOSED, "gate2-run", contestantIds[0]);
    await expect(page.getByRole("button", { name: /다시 참여/ })).toBeVisible();
    await expect(page.getByTestId("run-survey")).toHaveCount(0);
    await expect(page.locator('a[href*="docs.google.com/forms"]')).toHaveCount(0);
    await shot(page, "closed-complete-no-survey-1440");
    await expectNoConsoleErrors(errors);
  });
});
