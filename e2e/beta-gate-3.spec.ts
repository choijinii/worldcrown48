/**
 * BETA-GATE-3 E2E — 베타 테스터 안내 창 + 모두의 길 (지시서 §5 · §11 · 설계 그림 길 A~F).
 *
 * playwright.beta-gate.config.ts 가 에뮬레이터 안에서 같은 빌드를 셋 띄운다(런칭 전 · 런칭 뒤 · 런칭 뒤 + 2차 베타 닫힘).
 * 실서비스에 닿지 않는다(프로젝트 id demo-wc48). 설문(구글 설문지)은 바깥 사이트라 부르지 않는다 — 그 주소로 가는 요청을
 * 시험이 가로채 빈 페이지로 답하고, "어느 주소가 새 창으로 열렸는가"만 본다. 캡처는 test-results-beta-gate/precheck/ 에 모은다.
 *
 * A 메일 신청 → [구글로 로그인하기]가 적은 메일을 구글 창에 미리 고름 → 로그인 → 자동 신청 → 설문이 큰 창 없이 바로 열림
 * B 게스트 완주 → [설문 참여하기] → 창 ① → 구글 로그인 → 그 판이 계정으로 옮겨짐 · 로그인 메일이 신청 명단에 · 설문 열림
 * C 로그인 · 미신청 → 창 ② → 자동 신청 → 설문 / 이미 신청한 계정은 창 없이 바로
 * D [그냥 둘러볼게요]로 닫힘 · 큰 창은 저절로 뜨지 않는다 · 매치 입장에 로그인을 묻지 않는다
 * F 재신청 → 로그인 요청(같은 버튼 · 메일 미리 고름) / 런칭 전 /beta 에서 다른 계정으로 로그인해도 자동 신청으로 통과
 * 마감 뒤 완주 화면에는 단추가 없다. (E — 메일 링크로 설문에 바로 온 분 — 는 구글 설문지 설정이라 코드 밖이다.)
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as admin from "firebase-admin";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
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

const PRE = `http://localhost:${GATE_PORTS.pre}`;
const POST = `http://localhost:${GATE_PORTS.post}`;
const CLOSED = `http://localhost:${GATE_PORTS.closed}`;
const SHOTS = path.join(__dirname, "..", "test-results-beta-gate", "precheck");
const RUN = `${Date.now()}`;
const ALLOWLIST = "config/betaAllowlist";

mkdirSync(SHOTS, { recursive: true });

/** 큰 안내 창 문구 — 대표 승인본(설계 그림 §3 표 + 같은 날 고친 "로그인 이유" 끝 두 문장) 글자 그대로. */
const COPY = {
  ko: {
    title: "2차 베타 테스터가 되어 주세요",
    intro: "월크48을 가장 먼저 써 보고, 솔직한 의견을 들려주시는 팬이에요. 12월 30일까지 모집합니다.",
    perksLabel: "테스터 특권",
    perks: ["전 세계 200개 한정 네이비 크라운 배지", "팬이 만드는 대회가 열리면 가장 먼저 내 대회 만들기", "앞으로 선보일 두 가지 기능의 특권"],
    whyLabel: "왜 로그인이 필요한가요",
    why: "설문 답과 내가 한 판이 같은 사람의 기록으로 이어져야 배지를 드릴 수 있어요. 그래서 구글 계정으로 로그인을 부탁드려요. 로그인 전에 하신 판도 내 기록으로 옮겨져요. 이 계정으로 이미 한 대회는 기존 기록이 남아요.",
    stepsLabel: "순서",
    steps: ["구글로 로그인", "베타 신청은 자동으로", "설문 열기"],
    signInCta: "구글로 로그인하고 설문 시작하기",
    accountLabel: "신청할 계정",
    account: (m: string) => `지금 로그인한 계정(${m})으로 신청돼요.`,
    joinCta: "베타 테스터로 설문 시작하기",
    skip: "그냥 둘러볼게요",
  },
  en: {
    title: "Become a 2nd beta tester",
    intro: "Beta testers are the first fans to try WorldCrown48 and tell us honestly what they think. Open until December 30.",
    perksLabel: "Tester perks",
    perks: [
      "The Navy Crown badge — only 200 worldwide",
      "Be first to create your own tournament when fan-made tournaments open",
      "Special access to two upcoming features",
    ],
    whyLabel: "Why do I need to sign in?",
    why: "Your survey answers and the brackets you play need to belong to the same person so we can give you the badge. That's why we ask you to sign in with Google. Brackets you played before signing in move to your account. For a tournament you've already played on this account, your existing record stays.",
    stepsLabel: "How it works",
    steps: ["Sign in with Google", "You're signed up for the beta automatically", "Open the survey"],
    signInCta: "Sign in with Google and start the survey",
    accountLabel: "Account to sign up with",
    account: (m: string) => `You'll be signed up with the account you're using (${m}).`,
    joinCta: "Start the survey as a beta tester",
    skip: "Just browsing for now",
  },
  es: {
    title: "Hazte beta tester de la 2.ª fase",
    intro: "Los beta testers son los primeros fans en probar WorldCrown48 y contarnos con sinceridad qué opinan. Abierto hasta el 30 de diciembre.",
    perksLabel: "Ventajas de tester",
    perks: [
      "La insignia Corona Marino — solo 200 en el mundo",
      "Sé de los primeros en crear tu propio torneo cuando se abran los torneos de fans",
      "Acceso especial a dos funciones que vienen",
    ],
    whyLabel: "¿Por qué tengo que iniciar sesión?",
    why: "Tus respuestas y las partidas que juegues deben ser de la misma persona para poder darte la insignia. Por eso te pedimos iniciar sesión con Google. Las partidas que jugaste antes de iniciar sesión pasan a tu cuenta. Si ya jugaste ese torneo con esta cuenta, se mantiene tu registro anterior.",
    stepsLabel: "Cómo funciona",
    steps: ["Inicia sesión con Google", "Te apuntamos a la beta automáticamente", "Abre la encuesta"],
    signInCta: "Inicia sesión con Google y empieza la encuesta",
    accountLabel: "Cuenta con la que te apuntas",
    account: (m: string) => `Te apuntaremos con la cuenta que estás usando (${m}).`,
    joinCta: "Empieza la encuesta como beta tester",
    skip: "Solo estoy mirando",
  },
} as const;

async function shot(page: Page, name: string) {
  const body = await page.screenshot({ path: path.join(SHOTS, `g3-${name}.png`) });
  await test.info().attach(name, { body, contentType: "image/png" });
}

/** 동의 바를 숨긴다(흔적 쿠키) — 분석 동의 기록은 없다. */
async function hideConsentBar(context: BrowserContext) {
  const value = `1.0.${Date.now() - 86_400_000}`;
  await context.addCookies([PRE, POST, CLOSED].map((url) => ({ name: "wc48_consent", value, url })));
}

/**
 * 설문은 바깥 사이트 — 부르지 않고 빈 페이지로 답한다.
 * 에뮬레이터의 구글 로그인 창을 쓰는 시험은 **로그인 창이 닫힌 뒤에** 부른다: 가로채기를 켠 채로는 그 창의 로그인이
 * 끝나지 않는다(가로채기를 끄면 바로 통과 — 2026-12-10 확인. 시험 도구 쪽 사정이고 화면 코드와 무관하다).
 */
async function stubSurvey(context: BrowserContext) {
  await context.route("https://docs.google.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>survey</title><p>e2e survey stub</p>" }),
  );
}

const sha256 = async (s: string) => (await import("node:crypto")).createHash("sha256").update(s).digest("hex");
const allowlist = async () => ((await db().doc(ALLOWLIST).get()).get("emails") as string[] | undefined) ?? null;
const applicant = async (email: string) => db().collection("beta2Applicants").doc(await sha256(email)).get();
const applicantCount = async () => (await db().collection("beta2Applicants").get()).size;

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

/** 브라우저에 저장된 Firebase 계정(없으면 null). */
async function storedUser(page: Page): Promise<{ uid: string; isAnonymous: boolean; email: string | null } | null> {
  return page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith("firebase:authUser:")) {
        const u = JSON.parse(localStorage.getItem(k)!) as { uid: string; isAnonymous?: boolean; email?: string | null };
        return { uid: u.uid, isAnonymous: Boolean(u.isAnonymous), email: u.email ?? null };
      }
    }
    return null;
  });
}

/** 구글 계정으로 로그인될 때까지 기다려 그 계정을 돌려준다. */
async function googleAccount(page: Page): Promise<{ uid: string; email: string }> {
  let found: { uid: string; email: string } | null = null;
  await expect
    .poll(
      async () => {
        const u = await storedUser(page).catch(() => null);
        if (u && !u.isAnonymous && u.email) found = { uid: u.uid, email: u.email.toLowerCase() };
        return Boolean(found);
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  return found!;
}

/** 에뮬레이터의 구글 로그인 창 — 새 계정을 하나 만들어 로그인한다. */
async function finishGooglePopup(popup: Page) {
  await popup.waitForLoadState("domcontentloaded");
  await popup.getByText("Add new account").click();
  await popup.getByText("Auto-generate user information").click();
  await popup.getByRole("button", { name: /Sign in with Google\.com/ }).click();
}

async function apply(page: Page, email: string) {
  await page.getByTestId("beta2-email").fill(email);
  await page.getByTestId("beta2-submit").click();
}

function kstToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** 신청은 했지만 아직 로그인 전 — 설문 링크 두 곳(마감 줄 아래 단추 · 로그인 버튼 아래 줄)이 숨는다(대표 2026-12-10). */
async function expectSurveyHiddenUntilSignIn(page: Page) {
  await expect(page.getByTestId("beta2-after")).toBeVisible();
  await expect(page.getByTestId("beta2-signin")).toBeVisible();
  await expect(page.getByTestId("beta2-survey-button")).toHaveCount(0);
  await expect(page.getByTestId("beta2-survey-after")).toHaveCount(0);
  await expect(page.getByTestId("beta2-survey-line")).toHaveCount(0);
  await expect(page.getByTestId("beta2-after").locator("a, button")).toHaveCount(1); // 버튼은 [구글로 로그인하기] 하나
}

/** 참여 순서 3번 "짧은 설문에 답하기" — 신청 뒤 로그인 전에는 링크가 아닌 글자(글자는 그대로 · 누를 수만 없다). */
async function expectStep3PlainText(page: Page, text: string) {
  await expect(page.getByTestId("beta2-survey-step")).toHaveCount(0);
  const plain = page.getByTestId("beta2-survey-step-text");
  await expect(plain).toHaveText(text);
  expect(await plain.evaluate((el) => el.tagName)).toBe("SPAN");
  expect(await plain.evaluate((el) => Boolean(el.closest("a, button")))).toBe(false);
  // 박스 전체에 설문으로 가는 링크 · 단추가 하나도 없다.
  await expect(page.locator('#beta [data-testid^="beta2-survey"]').locator("xpath=self::a | self::button")).toHaveCount(0);
  await plain.click({ force: true });
  await expect(page.getByTestId("survey-gate")).toHaveCount(0); // 눌러도 큰 안내 창이 뜨지 않는다
}

const gate = (page: Page) => page.getByTestId("survey-gate");

test.beforeEach(async ({ context }) => {
  await resetEmulators();
  await db().doc(ALLOWLIST).set({ emails: ["first.tester@example.com"] });
  await hideConsentBar(context);
});

test.describe("길 D — 베타는 하지 않고 즐기는 팬을 막지도 귀찮게 하지도 않는다", () => {
  test("큰 창은 저절로 뜨지 않는다(랜딩 · 피치 · 매치 무대) · 매치 입장에 로그인을 묻지 않는다 · [그냥 둘러볼게요]로 닫으면 하던 화면 그대로", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    await seedCategories();
    await seedImageTournament("gate3-free");

    await page.goto(`${POST}/?lang=ko&landing=1`);
    await expect(page.getByTestId("landing")).toBeVisible();
    await expect(page.getByTestId("beta2-survey-button")).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(gate(page)).toHaveCount(0);

    // 설문 단추를 누른 때에만 창 ①(로그인 전)이 뜬다 — 새 창은 열리지 않는다.
    const before = page.url();
    await page.getByTestId("beta2-survey-button").click();
    await expect(gate(page)).toBeVisible();
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await expect(gate(page)).toHaveAttribute("data-variant", "sign-in");
    await expect(page.getByTestId("survey-gate-skip")).toHaveText(COPY.ko.skip);
    expect(page.context().pages()).toHaveLength(1);
    await shot(page, "D-modal-signed-out-1440");

    await page.getByTestId("survey-gate-skip").click();
    await expect(gate(page)).toHaveCount(0);
    expect(page.url()).toBe(before);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
    expect(await applicantCount()).toBe(0);
    expect(await storedUser(page)).toBeNull(); // 창을 열고 닫는 것만으로 계정(익명 포함)이 생기지 않는다

    // Escape 로도 닫힌다. 참여 순서 3번 링크도 같은 창을 연다.
    await page.getByTestId("beta2-survey-step").click();
    await expect(gate(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(gate(page)).toHaveCount(0);

    // 피치 · 매치 무대 — 창이 뜨지 않고, 무대는 로그인 없이 열린다.
    await page.goto(`${POST}/pitch?lang=ko`);
    await page.waitForTimeout(1000);
    await expect(gate(page)).toHaveCount(0);
    await page.goto(`${POST}/arena/gate3-free?lang=ko`);
    await expect.poll(async () => (await storedUser(page))?.isAnonymous ?? null, { timeout: 20_000 }).toBe(true);
    await page.waitForTimeout(1500);
    await expect(gate(page)).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: /로그인/ })).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe("/arena/gate3-free");
    await shot(page, "D-arena-open-without-login-1440");
    await expectNoConsoleErrors(errors);
  });

  for (const lang of ["ko", "en", "es"] as const) {
    test(`창 ①(로그인 전) 문구 — 승인본 글자 그대로 · ${lang}`, async ({ page }) => {
      const c = COPY[lang];
      await page.goto(`${POST}/?lang=${lang}&landing=1`);
      await page.getByTestId("beta2-survey-button").click();
      const g = gate(page);
      await expect(g).toBeVisible();
      await expect(g.getByRole("heading")).toHaveText(c.title);
      await expect(g.locator("p").first()).toHaveText(c.intro);
      await expect(g.getByText(c.perksLabel, { exact: true })).toBeVisible();
      await expect(page.getByTestId("survey-gate-perks").locator("li")).toHaveText([...c.perks]);
      await expect(g.getByText(c.whyLabel, { exact: true })).toBeVisible();
      await expect(page.getByTestId("survey-gate-why")).toHaveText(c.why);
      await expect(g.getByText(c.stepsLabel, { exact: true })).toBeVisible();
      await expect(page.getByTestId("survey-gate-steps").locator("li")).toHaveText([...c.steps]);
      await expect(page.getByTestId("survey-gate-signin")).toHaveText(c.signInCta);
      await expect(page.getByTestId("survey-gate-skip")).toHaveText(c.skip);
      await expect(page.getByTestId("survey-gate-account")).toHaveCount(0);
      await shot(page, `modal-signed-out-${lang}-1440`);
    });
  }

  test("휴대폰 폭(390) — 창이 화면 거의 전체 · 화면을 넘치지 않는다 · 흰 바탕", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await page.getByTestId("beta2-survey-button").click();
    const panel = gate(page).locator("> div").last();
    await expect(panel).toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(390 * 0.9);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    expect(await panel.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");
    await shot(page, "modal-signed-out-ko-390");
  });
});

test.describe("길 C — 로그인은 했지만 베타 신청은 안 한 분", () => {
  for (const lang of ["ko", "en", "es"] as const) {
    test(`창 ②(로그인 됨) 문구 · 가린 메일 — ${lang}`, async ({ page }) => {
      const c = COPY[lang];
      const fan = { uid: `gate3-c-${lang}-${RUN}`, email: `abcdef.${lang}.${RUN}@example.com` };
      await ensureUser(fan);
      await page.goto(`${POST}/?lang=${lang}&landing=1`);
      await signIn(page, fan.uid);
      await page.getByTestId("beta2-survey-button").click();
      const g = gate(page);
      await expect(g).toHaveAttribute("data-variant", "join");
      await expect(g.getByRole("heading")).toHaveText(c.title);
      await expect(page.getByTestId("survey-gate-perks").locator("li")).toHaveText([...c.perks]);
      await expect(g.getByText(c.accountLabel, { exact: true })).toBeVisible();
      await expect(page.getByTestId("survey-gate-account")).toHaveText(c.account("ab***@example.com"));
      await expect(page.getByTestId("survey-gate-join")).toHaveText(c.joinCta);
      await expect(page.getByTestId("survey-gate-skip")).toHaveText(c.skip);
      // 로그인 단계가 없다 — 로그인 이유 · 순서 묶음은 창 ①에만.
      await expect(page.getByTestId("survey-gate-why")).toHaveCount(0);
      await expect(page.getByTestId("survey-gate-steps")).toHaveCount(0);
      await shot(page, `modal-signed-in-${lang}-1440`);
    });
  }

  test("[베타 테스터로 설문 시작하기] → 지금 계정으로 자동 베타 신청(신청 명단 + 통과 명단) → 설문이 새 창으로 열림 → 다음부터는 창 없이 바로", async ({ page, context }) => {
    await stubSurvey(context);
    const errors = collectConsoleErrors(page);
    const fan = { uid: `gate3-c-${RUN}`, email: `Gate3.C.${RUN}@Example.com` };
    const email = fan.email.toLowerCase();
    await ensureUser(fan);
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await signIn(page, fan.uid);
    expect((await applicant(email)).exists).toBe(false);

    await page.getByTestId("beta2-survey-button").click();
    await expect(gate(page)).toHaveAttribute("data-variant", "join");
    const [survey] = await Promise.all([page.waitForEvent("popup"), page.getByTestId("survey-gate-join").click()]);
    await survey.waitForURL(BETA2_SURVEY_URL);
    await expect(gate(page)).toHaveCount(0);
    expect((await applicant(email)).get("email")).toBe(email);
    expect(await allowlist()).toEqual(["first.tester@example.com", email]);
    await survey.close();

    // 이제 베타 신청을 한 사람이다 — 같은 단추가 창 없이 설문을 바로 연다.
    await expect(page.getByTestId("beta2-survey-button")).toHaveAttribute("data-survey-action", "open");
    const [again] = await Promise.all([page.waitForEvent("popup"), page.getByTestId("beta2-survey-button").click()]);
    await again.waitForURL(BETA2_SURVEY_URL);
    await expect(gate(page)).toHaveCount(0);
    expect(await applicantCount()).toBe(1);
    await expectNoConsoleErrors(errors);
  });

  test("이미 신청한 계정(메일 칸으로 먼저 신청) — 단추에 손이 가면 신청 여부를 확인하고, 누르면 창 없이 설문이 바로 열린다", async ({ page, context }) => {
    await stubSurvey(context);
    const fan = { uid: `gate3-applied-${RUN}`, email: `gate3-applied-${RUN}@example.com` };
    await ensureUser(fan);
    await db().collection("beta2Applicants").doc(await sha256(fan.email)).set({ email: fan.email, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await signIn(page, fan.uid);
    const button = page.getByTestId("beta2-survey-button");
    await button.hover();
    await expect(button).toHaveAttribute("data-survey-action", "open");
    const [survey] = await Promise.all([page.waitForEvent("popup"), button.click()]);
    await survey.waitForURL(BETA2_SURVEY_URL);
    await expect(gate(page)).toHaveCount(0);
    expect(await applicantCount()).toBe(1);
  });

  test("로그인한 분이 메일 칸으로 신청 — 로그인이 돼 있으니 설문 링크 두 곳이 그대로 보인다(숨김은 로그인 전에만)", async ({ page }) => {
    const fan = { uid: `gate3-in-${RUN}`, email: `gate3-in-${RUN}@example.com` };
    await ensureUser(fan);
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await signIn(page, fan.uid);
    await apply(page, fan.email);
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
    await expect(page.getByTestId("beta2-survey-button")).toBeVisible();
    await expect(page.getByTestId("beta2-survey-after")).toBeVisible();
    await expect(page.getByTestId("beta2-survey-line")).toBeVisible();
    await expect(page.getByTestId("beta2-survey-step")).toBeVisible(); // 3번 줄도 링크 그대로
    await expect(page.getByTestId("beta2-survey-step-text")).toHaveCount(0);
    await page.locator("#beta").scrollIntoViewIfNeeded();
    await shot(page, "applied-signed-in-links-shown-1440");
  });

  for (const lang of ["ko", "en", "es"] as const) {
    test(`신청은 했지만 로그인 전 — 설문 링크 두 곳이 숨고 안내 문장 + 버튼 하나만 · ${lang}`, async ({ page }) => {
      await page.goto(`${POST}/?lang=${lang}&landing=1`);
      // 신청 전의 박스(누구나 보는 박스)는 그대로 — 단추가 있고 누르면 큰 안내 창 ①.
      await expect(page.getByTestId("beta2-survey-button")).toBeVisible();
      // 신청 전의 3번 줄은 링크 — 그 글자를 적어 두었다가 신청 뒤 글자와 맞댄다.
      const step3Link = page.getByTestId("beta2-survey-step");
      expect(await step3Link.evaluate((el) => el.tagName)).toMatch(/^(A|BUTTON)$/);
      const step3Text = (await step3Link.innerText()).trim();
      await apply(page, `e2e-${RUN}-hide-${lang}@wc48.test`);
      await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
      await expectSurveyHiddenUntilSignIn(page);
      await expectStep3PlainText(page, step3Text); // 참여 순서 3번은 글자만 — 누를 수 없다
      await page.locator("#beta").scrollIntoViewIfNeeded();
      await shot(page, `applied-not-signed-in-${lang}-1440`);
    });
  }

  test("신청은 했지만 로그인 전 — 휴대폰 폭(390)에서도 숨고 화면을 넘치지 않는다", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await apply(page, `e2e-${RUN}-hide-390@wc48.test`);
    await expectSurveyHiddenUntilSignIn(page);
    await expect(page.getByTestId("beta2-survey-step")).toHaveCount(0);
    await expect(page.getByTestId("beta2-survey-step-text")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.locator("#beta").scrollIntoViewIfNeeded();
    await shot(page, "applied-not-signed-in-ko-390");
  });

  test("[그냥 둘러볼게요] — 로그인한 분도 닫으면 그대로 · 신청되지 않는다", async ({ page }) => {
    const fan = { uid: `gate3-skip-${RUN}`, email: `gate3-skip-${RUN}@example.com` };
    await ensureUser(fan);
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await signIn(page, fan.uid);
    await page.getByTestId("beta2-survey-button").click();
    await expect(gate(page)).toHaveAttribute("data-variant", "join");
    await page.getByTestId("survey-gate-skip").click();
    await expect(gate(page)).toHaveCount(0);
    expect(await applicantCount()).toBe(0);
    expect(await allowlist()).toEqual(["first.tester@example.com"]);
  });
});

test.describe("길 B — [참가하기]로 먼저 해 보고, 끝나고 베타에 관심이 생긴 분", () => {
  test("게스트 완주 → 완주 화면 [설문 참여하기] → 창 ① → 구글 로그인 → 그 판이 계정 기록으로 옮겨짐 · 로그인 메일이 신청 명단에 · 설문이 열림", async ({ page, context }) => {
    test.setTimeout(240_000);
    await seedCategories();
    const tid = "gate3-guest";
    const { contestantIds } = await seedImageTournament(tid);

    // 로그인 없이 매치 무대에 들어온다 — 앱이 익명 계정을 만든다(D-41).
    await page.goto(`${POST}/arena/${tid}?lang=ko`);
    let anon = "";
    await expect.poll(async () => (anon = (await storedUser(page))?.uid ?? ""), { timeout: 20_000 }).toBeTruthy();
    expect((await storedUser(page))!.isAnonymous).toBe(true);

    // 그 게스트가 한 판을 완주한 기록(선택 · 진행 · 판 수) — 서버가 적는 모양 그대로.
    const now = admin.firestore.FieldValue.serverTimestamp();
    const batch = db().batch();
    batch.set(db().doc(`tournament_runs/${anon}_${tid}`), { runIndex: 1, runsToday: 1, lastRunDate: kstToday(), updatedAt: now });
    batch.set(db().doc(`roundProgress/${anon}_${tid}`), { userId: anon, tournamentId: tid, runIndex: 1, complete: true, championId: contestantIds[0], updatedAt: now });
    batch.set(db().doc(`guest_runs/${anon}`), { runsToday: 1, lastRunDate: kstToday(), updatedAt: now });
    const voteIds = ["gate3-v1", "gate3-v2", "gate3-v3"];
    voteIds.forEach((id, i) =>
      batch.set(db().doc(`votes/${id}`), {
        userId: anon,
        tournamentId: tid,
        round: 5,
        matchId: `final-${i}`,
        contestantId: contestantIds[0],
        date: kstToday(),
        runIndex: 1,
        isGuest: true,
        createdAt: now,
      }),
    );
    await batch.commit();

    await page.goto(`${POST}/arena/${tid}?lang=ko`);
    // ENTER-FIX-1 — 다른 곳에서 끝낸 대회 주소를 새로 열면 새 판 첫 매치가 열린다. 완주 화면은 그 자리 새로고침으로 본다.
    // 첫 화면(새 판 무대)이 다 그려진 뒤 새로고침한다 — 불러오는 중에 끊으면 Firestore 가 콘솔 오류를 찍는다.
    await expect(page.locator('[data-arena-surface="vs"]')).toBeVisible({ timeout: 30_000 });
    await page.reload();
    await expect(page.getByTestId("crown-modal")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("run-survey-link")).toBeVisible();
    await expect(gate(page)).toHaveCount(0); // 완주했다고 큰 창이 저절로 뜨지 않는다
    await shot(page, "B-complete-screen-guest-1440");

    await page.getByTestId("run-survey-link").click();
    await expect(gate(page)).toHaveAttribute("data-variant", "sign-in");
    await expect(page.getByTestId("survey-gate-why")).toHaveText(COPY.ko.why);
    await shot(page, "B-modal-over-complete-screen-1440");

    // [구글로 로그인하고 설문 시작하기] → 구글 로그인 창.
    const [authPopup] = await Promise.all([page.waitForEvent("popup"), page.getByTestId("survey-gate-signin").click()]);
    const surveyPopup = page.waitForEvent("popup", { predicate: (p) => p !== authPopup, timeout: 90_000 });
    surveyPopup.catch(() => undefined);
    const authClosed = authPopup.waitForEvent("close");
    await finishGooglePopup(authPopup);
    await authClosed;
    await stubSurvey(context); // 로그인 창이 닫힌 뒤 · 자동 신청(서버 왕복)이 끝나 설문 창이 열리기 전
    const account = await googleAccount(page);
    expect(account.uid).not.toBe(anon);

    // ① 로그인 메일로 자동 베타 신청 — 신청 명단 + 통과 명단.
    await expect.poll(async () => (await applicant(account.email)).exists, { timeout: 30_000 }).toBe(true);
    expect(await allowlist()).toEqual(["first.tester@example.com", account.email]);

    // ② 설문이 열린다 — 새 창이 바로 열리거나, 브라우저가 막으면 창 안의 [설문 열기] 버튼으로.
    const open = page.getByTestId("survey-gate-open");
    const outcome = await Promise.race([
      surveyPopup.then((p) => ({ kind: "popup" as const, p })),
      open.waitFor({ state: "visible", timeout: 90_000 }).then(() => ({ kind: "button" as const })),
    ]);
    if (outcome.kind === "popup") {
      await outcome.p.waitForURL(BETA2_SURVEY_URL);
    } else {
      await expect(open).toHaveText(COPY.ko.steps[2]);
      await expect(open).toHaveAttribute("href", BETA2_SURVEY_URL);
      await shot(page, "B-modal-open-survey-button-1440");
      const [p] = await Promise.all([page.waitForEvent("popup"), open.click()]);
      await p.waitForURL(BETA2_SURVEY_URL);
    }
    test.info().annotations.push({ type: "설문이 열린 길", description: outcome.kind === "popup" ? "새 창이 바로 열림" : "[설문 열기] 버튼" });
    await expect(gate(page)).toHaveCount(0);

    // ③ 로그인 전에 한 판이 계정 기록이 됐다 — 선택 · 진행 · 판 수가 구글 계정으로.
    await expect
      .poll(async () => (await db().doc(`roundProgress/${account.uid}_${tid}`).get()).get("complete"), { timeout: 60_000 })
      .toBe(true);
    const progress = await db().doc(`roundProgress/${account.uid}_${tid}`).get();
    expect(progress.get("championId")).toBe(contestantIds[0]);
    for (const id of voteIds) {
      const v = await db().doc(`votes/${id}`).get();
      expect(v.get("userId"), id).toBe(account.uid);
      expect(v.get("isGuest"), id).toBe(false);
    }
    expect((await db().collection("votes").where("userId", "==", anon).get()).size).toBe(0);
    expect((await db().doc(`tournament_runs/${account.uid}_${tid}`).get()).get("runIndex")).toBe(1);

    // 화면은 그 판의 크라운 카드 페이지로 넘어가 있다(게스트 판을 옮긴 뒤의 기존 동작 그대로).
    await page.waitForURL(new RegExp(`/arena/${tid}/champion`), { timeout: 60_000 });
    await shot(page, "B-after-signin-champion-1440");
  });
});

test.describe("길 A · F — 메일로 신청한 분: 구글 로그인 창에 적은 메일이 미리 골라져 있다", () => {
  test("A 런칭 뒤: 신청 → [구글로 로그인하기] → 로그인 창 주소에 적은 메일(login_hint) → 로그인 → 그 계정도 자동 신청 → / → 설문이 큰 창 없이 바로 열림", async ({ page, context }) => {
    const typed = `gate3-a-${RUN}@example.com`;
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await apply(page, typed);
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
    expect((await applicant(typed)).exists).toBe(true);

    // 메일을 적은 것만으로는 로그인이 아니다 — 설문 링크 두 곳은 숨고, 안내 문장과 [구글로 로그인하기] 하나만 보인다.
    await expectSurveyHiddenUntilSignIn(page);
    await expect(page.getByTestId("beta2-after").locator(".wl-thanks")).toBeVisible();
    await page.locator("#beta").scrollIntoViewIfNeeded();
    await shot(page, "A-applied-not-signed-in-1440");

    const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByTestId("beta2-signin").click()]);
    await popup.waitForLoadState("domcontentloaded");
    const hinted = decodeURIComponent(decodeURIComponent(popup.url()));
    expect(hinted).toContain("login_hint");
    expect(hinted).toContain(typed);
    await finishGooglePopup(popup);

    await page.waitForURL(`${POST}/`);
    await stubSurvey(context);
    const account = await googleAccount(page);
    // 에뮬레이터가 만든 계정은 적은 메일과 다른 계정이다 — 그 계정의 메일로 한 번 더 자동 신청됐다.
    expect(account.email).not.toBe(typed);
    await expect.poll(async () => (await applicant(account.email)).exists, { timeout: 30_000 }).toBe(true);
    expect(await allowlist()).toEqual(["first.tester@example.com", typed, account.email]);

    const button = page.getByTestId("beta2-survey-button");
    await expect(button).toHaveAttribute("data-survey-action", "open", { timeout: 20_000 });
    const [survey] = await Promise.all([page.waitForEvent("popup"), button.click()]);
    await survey.waitForURL(BETA2_SURVEY_URL);
    await expect(gate(page)).toHaveCount(0);
    await shot(page, "A-after-signin-landing-1440");
  });

  test("F 런칭 뒤: 같은 메일로 다시 신청 → 이미 신청 안내 + 같은 버튼 → 로그인 창에 그 메일이 미리 골라져 있다 → 로그인 → /", async ({ page }) => {
    const typed = `gate3-f-${RUN}@example.com`;
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await apply(page, typed);
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
    await page.reload();
    await apply(page, typed.toUpperCase());
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "duplicate");
    await expect(page.getByTestId("beta2-after").locator(".wl-thanks")).toHaveText(
      "이미 신청하셨어요. 베타 테스터의 기록을 남기려면 로그인이 필요해요. 구글 로그인 부탁드립니다.",
    );
    const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByTestId("beta2-signin").click()]);
    await popup.waitForLoadState("domcontentloaded");
    expect(decodeURIComponent(decodeURIComponent(popup.url()))).toContain(typed);
    await finishGooglePopup(popup);
    await page.waitForURL(`${POST}/`);
    await googleAccount(page);
    await shot(page, "F-after-signin-landing-1440");
  });

  test("런칭 전(/beta): 신청한 뒤 다른 구글 계정으로 로그인해도 '초대 명단에 없는 계정' 대신 그 계정으로 자동 신청해 통과 · 신청 없이 바로 온 계정은 여전히 명단 밖", async ({ page, browser }) => {
    const typed = `gate3-pre-${RUN}@example.com`;
    const other = { uid: `gate3-other-${RUN}`, email: `gate3-other-${RUN}@example.com` };
    await ensureUser(other);
    await page.goto(`${PRE}/launch?lang=ko&landing=1`);
    await apply(page, typed);
    await expect(page.getByTestId("beta2-form")).toHaveAttribute("data-state", "success");
    await page.getByTestId("beta2-signin").click();
    await page.waitForURL(`${PRE}/beta`);
    await signIn(page, other.uid);
    await expect(page.getByTestId("beta-allowed")).toBeVisible();
    expect((await applicant(other.email)).exists).toBe(true);
    expect(await allowlist()).toEqual(["first.tester@example.com", typed, other.email]);
    await shot(page, "pre-beta-other-account-allowed-1440");

    // 신청하지 않고 /beta 로 바로 온 계정(새 브라우저) — 지금처럼 명단 밖이다.
    const stranger = { uid: `gate3-stranger-${RUN}`, email: `gate3-stranger-${RUN}@example.com` };
    await ensureUser(stranger);
    const ctx = await browser.newContext();
    await hideConsentBar(ctx);
    const fresh = await ctx.newPage();
    await fresh.goto(`${PRE}/beta`);
    await signIn(fresh, stranger.uid);
    await expect(fresh.getByTestId("beta-denied")).toBeVisible();
    expect((await applicant(stranger.email)).exists).toBe(false);
    await ctx.close();
  });
});

test.describe("마감 뒤", () => {
  test("완주 화면에 [설문 참여하기] 단추가 없다 · 큰 창도 없다", async ({ page }) => {
    test.setTimeout(180_000);
    await seedCategories();
    const tid = "gate3-closed";
    const { contestantIds } = await seedImageTournament(tid);
    const uid = `gate3-closed-fan-${RUN}`;
    await ensureUser({ uid, email: `${uid}@example.com` });
    await page.goto(`${CLOSED}/pitch?lang=ko`);
    await signIn(page, uid);
    const now = admin.firestore.FieldValue.serverTimestamp();
    await db().doc(`tournament_runs/${uid}_${tid}`).set({ runIndex: 1, runsToday: 1, lastRunDate: kstToday(), updatedAt: now });
    await db().doc(`roundProgress/${uid}_${tid}`).set({ userId: uid, tournamentId: tid, runIndex: 1, complete: true, championId: contestantIds[0], updatedAt: now });
    await page.goto(`${CLOSED}/arena/${tid}?lang=ko`);
    // ENTER-FIX-1 — 다른 곳에서 끝낸 대회 주소를 새로 열면 새 판 첫 매치가 열린다. 완주 화면은 그 자리 새로고침으로 본다.
    // 첫 화면(새 판 무대)이 다 그려진 뒤 새로고침한다 — 불러오는 중에 끊으면 Firestore 가 콘솔 오류를 찍는다.
    await expect(page.locator('[data-arena-surface="vs"]')).toBeVisible({ timeout: 30_000 });
    await page.reload();
    await expect(page.getByTestId("crown-modal")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: /다시 참여/ })).toBeVisible();
    await expect(page.getByTestId("run-survey")).toHaveCount(0);
    await expect(page.locator('a[href*="docs.google.com/forms"]')).toHaveCount(0);
    await expect(gate(page)).toHaveCount(0);
    await shot(page, "closed-complete-no-survey-1440");
  });
});
