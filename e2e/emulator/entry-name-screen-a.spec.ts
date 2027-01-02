/**
 * ENTRY-NAME 화면 PR A (원장 D-170 · 승인 문구 8줄 2026-12-21) — 편집기 안 공식 이름 찾기 끝까지.
 * 진짜 함수 lookupOfficialNames · getNameLookupSettings · saveNameLookupSettings(에뮬레이터) · 진짜 Firestore.
 * 명단 채우기 · 그림 찾기만 화면에서 가짜 응답. 바깥은 부르지 않는다 — 가짜 Brave(9311) · 가짜 AI(9313).
 *
 *   ① [이미지 생성] → 그림 찾기가 끝난 뒤 이름 찾기: 진행 글 12 → 24 → 36 → 48 → 끝 알림 · 바꾼 칸 배지(툴팁 = AI가 쓴 이름) · 못 찾은 칸 배지
 *      · 초안에 찾은 영어가 남는다 · 손으로 이름을 고치면 배지가 사라진다
 *   ② 이번 달 한도에 닿았으면 편집기 위 띠 · 이름 찾기를 부르지 않는다
 *   ③ 첫 화면 맨 아래 한도 칸 — 저장하면 config/name_lookup 이 바뀐다 · 관리자가 아니면 부를 수 없다
 */
import { createServer, type Server } from "node:http";
import * as admin from "firebase-admin";
import { expect, test, type Page } from "@playwright/test";
import {
  ADMIN_UID,
  LOOKUP_ROUTE,
  PROJECT_ID,
  adminApp,
  collectConsoleErrors,
  db,
  dismissConsent,
  expectNoConsoleErrors,
  resetEmulators,
  seedCategories,
  seedDraft,
  signInAsAdmin,
  stubAiCallables,
} from "./helpers";

const BRAVE_PORT = 9311;
const AI_PORT = 9313;
const RENAMED = 0; // 장리인 → 이서
const UNKNOWN = 1; // 근거 없음 → 이름 확인 필요
const names = Array.from({ length: 48 }, (_, i) => (i === RENAMED ? "장리인" : i === UNKNOWN ? "모름엔트리" : `Creator${String(i + 1).padStart(2, "0")}`));

let brave: Server;
let ai: Server;
const braveQueries: string[] = [];
let lookupCalls = 0;

test.beforeAll(async () => {
  brave = createServer((req, res) => {
    const u = new URL(req.url ?? "/", `http://127.0.0.1:${BRAVE_PORT}`);
    const q = u.searchParams.get("q") ?? "";
    braveQueries.push(q);
    const results = q.includes("Leeseo")
      ? [{ title: "Leeseo (IVE) Profile", description: "Stage Name: Leeseo (이서) Birth Name: Lee Hyun Seo (이현서)", url: "https://example.test" }]
      : [];
    // 진행 글이 보일 만큼 천천히.
    setTimeout(() => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ web: { results } }));
    }, 1500);
  });
  ai = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const prompt = (JSON.parse(body || "{}") as { messages?: { content: string }[] }).messages?.[0]?.content ?? "";
      const out: { i: number; ko: string; en: string }[] = [];
      for (const block of prompt.split(/\n(?=\d+\. )/)) {
        const i = Number(block.match(/^(\d+)\. /)?.[1]);
        if (i && block.includes("Leeseo")) out.push({ i, ko: "이서", en: "Leeseo" });
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "msg_e2e",
          type: "message",
          role: "assistant",
          model: "claude-haiku-4-5",
          content: [{ type: "text", text: JSON.stringify({ names: out }) }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 10 },
        }),
      );
    });
  });
  await Promise.all([
    new Promise<void>((r) => brave.listen(BRAVE_PORT, "127.0.0.1", r)),
    new Promise<void>((r) => ai.listen(AI_PORT, "127.0.0.1", r)),
  ]);
});

test.afterAll(async () => {
  await Promise.all([new Promise((r) => brave.close(r)), new Promise((r) => ai.close(r))]);
});

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
  braveQueries.length = 0;
  lookupCalls = 0;
});

const nameOf = (page: Page, i: number) => page.getByLabel(`Contestant ${i + 1} 이름`, { exact: true });
const month = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7);

async function seedImageDraft(id: string) {
  await seedDraft(id, "image");
  await db()
    .collection("tournamentDrafts")
    .doc(id)
    .update({ contestants: [], mediaKind: admin.firestore.FieldValue.delete(), aiBrief: { entry: "아이돌 멤버", extra: "", rules: "" } });
  // 나머지 46칸은 로마자 이름 — 서버가 검색 없이 그 글자를 영어로 쓴다.
}

async function stubFill(page: Page) {
  await stubAiCallables(page);
  await page.unroute(LOOKUP_ROUTE); // 이 시험은 진짜 lookupOfficialNames 를 부른다
  await page.route(/\/aiFillContestants$/, (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          contestants: names.map((name, i) => ({
            name,
            nationality: "KR",
            affiliation: i === RENAMED ? "IVE" : "",
            imageSearchKeyword: i === RENAMED ? "IVE Leeseo stage performance" : name,
          })),
        },
      }),
    }),
  );
  await page.route(/\/autoSourceImages$/, async (route) => {
    const slots = (JSON.parse(route.request().postData() ?? "{}") as { data: { slots: { slot: number }[] } }).data.slots;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ result: { ok: true, results: slots.map((s) => ({ slot: s.slot, ok: false, reason: "not-found" })) } }),
    });
  });
  page.on("request", (r) => {
    if (r.url().endsWith("/lookupOfficialNames")) lookupCalls += 1;
  });
}

async function openDraft(page: Page) {
  await page.goto("/admin/lab?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await expect(page.getByTestId("draft-picker")).toBeVisible();
  await page.getByTestId("draft-open").first().click();
  await expect(page.getByTestId("contestant-grid")).toBeVisible();
}

test("① 채운 뒤 공식 이름 찾기 — 진행 · 끝 알림 · 배지 · 초안 저장 · 손으로 고치면 배지가 사라진다", async ({ page }) => {
  test.setTimeout(240_000);
  await seedImageDraft("enA1");
  const errors = collectConsoleErrors(page);
  await stubFill(page);
  await openDraft(page);
  // 묶음마다 1.5초 늦춰 진행 숫자를 하나씩 본다(진짜 함수로 넘긴다).
  await page.route(LOOKUP_ROUTE, async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.getByTestId("lab-generate-images").click();

  // 진행 숫자 12 → 24 → 36 → 48 (대표 2026-12-29 '가' — 12칸씩 4번)
  const progress = page.getByTestId("official-name-progress");
  for (const n of [12, 24, 36, 48]) {
    await expect(progress).toHaveText(`공식 이름 찾는 중… (${n}/48)`, { timeout: 120_000 });
    await page.getByTestId("contestant-grid").scrollIntoViewIfNeeded();
    await progress.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: `test-results-emulator/entry-name-progress-${n}.png`, clip: { x: 0, y: 300, width: 1440, height: 300 } });
  }
  await expect(page.getByTestId("toast").filter({ hasText: "공식 이름 47개 찾음 · 확인 필요 1개" })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId("official-name-progress")).toHaveCount(0);

  const renamed = page.getByTestId(`contestant-node-${RENAMED}`);
  await expect(renamed.locator('[data-review-flag="official-name-renamed"]')).toHaveText("공식 이름으로 바꿈");
  await expect(renamed.locator('[data-review-flag="official-name-renamed"]')).toHaveAttribute("title", "AI가 쓴 이름: 장리인");
  await expect(nameOf(page, RENAMED)).toHaveValue("이서");
  const unknown = page.getByTestId(`contestant-node-${UNKNOWN}`);
  await expect(unknown.locator('[data-review-flag="official-name-check"]')).toHaveText("이름 확인 필요");
  await expect(unknown.locator('[data-review-flag="official-name-check"]')).toHaveAttribute(
    "title",
    "공식 이름을 찾지 못했거나, 찾은 이름이 영상 · 검색어 속 사람과 달라요.",
  );
  await renamed.screenshot({ path: "test-results-emulator/entry-name-a-renamed.png" });
  await unknown.screenshot({ path: "test-results-emulator/entry-name-a-check.png" });

  // 로마자 46칸은 검색하지 않는다 — 검색은 근거가 없던 두 칸뿐.
  expect(braveQueries).toHaveLength(2);
  expect(lookupCalls).toBe(4); // 12칸씩 4번

  // 자동 저장 — 찾은 영어 · 표시가 초안에 남는다.
  await expect
    .poll(async () => ((await db().collection("tournamentDrafts").doc("enA1").get()).data()?.contestants ?? [])[RENAMED]?.officialEn, { timeout: 30_000 })
    .toBe("Leeseo");
  const saved = (await db().collection("tournamentDrafts").doc("enA1").get()).data()!.contestants as Record<string, unknown>[];
  expect(saved[RENAMED]).toMatchObject({ name: "이서", nameSource: "ai", nameLookup: { status: "found", aiName: "장리인" } });
  expect(saved[UNKNOWN]).toMatchObject({ nameLookup: { status: "check", reason: "not-found" } });
  expect(saved[UNKNOWN].officialEn).toBeUndefined();
  expect(saved[5]).toMatchObject({ officialEn: "Creator06", nameLookup: { status: "found" } });

  // 손으로 이름을 고치면 — 사람 이름(덮지 않는 칸) · 배지 사라짐 · 찾은 영어도 뗀다.
  await nameOf(page, RENAMED).fill("이현서");
  await expect(renamed.locator('[data-review-flag="official-name-renamed"]')).toHaveCount(0);
  await expect
    .poll(async () => ((await db().collection("tournamentDrafts").doc("enA1").get()).data()?.contestants ?? [])[RENAMED]?.nameSource, { timeout: 30_000 })
    .toBe("manual");
  const after = ((await db().collection("tournamentDrafts").doc("enA1").get()).data()!.contestants as Record<string, unknown>[])[RENAMED];
  expect(after.officialEn).toBeUndefined();
  expect(after.nameLookup).toBeUndefined();
  await expectNoConsoleErrors(errors);
});

test("② 이번 달 한도에 닿았으면 띠 · 이름 찾기를 부르지 않는다", async ({ page }) => {
  test.setTimeout(240_000);
  await seedImageDraft("enA2");
  await db().doc("config/name_lookup").set({ monthlyBudgetUsd: 1, usdPer1000: 5 }); // 200번
  await db().doc(`name_search_usage/${month()}`).set({ queries: 200, usd: 1 });
  await stubFill(page);
  await openDraft(page);
  await expect(page.getByTestId("official-name-budget-band")).toHaveText(
    "이번 달 이름 검색비 한도(1달러)에 닿아 이름 찾기를 멈췄습니다. 다음 달 1일에 다시 켜집니다.",
  );
  await page.getByTestId("official-name-budget-band").screenshot({ path: "test-results-emulator/entry-name-a-band.png" });
  await page.getByTestId("lab-generate-images").click();
  await expect(nameOf(page, RENAMED)).toHaveValue("장리인", { timeout: 120_000 });
  await page.waitForTimeout(3000);
  expect(lookupCalls).toBe(0);
  expect(braveQueries).toHaveLength(0);
});

test("③ 첫 화면 맨 아래 한도 칸 — 저장 · 관리자가 아니면 부를 수 없다", async ({ page }) => {
  test.setTimeout(120_000);
  await seedImageDraft("enA3");
  await page.goto("/admin/lab?lang=en");
  await signInAsAdmin(page);
  await dismissConsent(page);
  const field = page.getByTestId("name-budget-field");
  await expect(field.locator("label")).toHaveText("Monthly name-search budget (USD)");
  await expect(page.getByTestId("name-budget-input")).toHaveValue("15");
  await expect(page.getByTestId("name-budget-save")).toBeDisabled();
  await page.getByTestId("name-budget-input").fill("20");
  await page.getByTestId("name-budget-save").click();
  await expect.poll(async () => (await db().doc("config/name_lookup").get()).data()?.monthlyBudgetUsd, { timeout: 30_000 }).toBe(20);
  expect((await db().doc("config/name_lookup").get()).data()?.updatedBy).toBe(ADMIN_UID);
  await expect(page.getByTestId("name-budget-save")).toBeDisabled();
  await field.screenshot({ path: "test-results-emulator/entry-name-a-budget-field.png" });

  // 관리자가 아니면 — 읽기 · 저장 모두 거절.
  const custom = await adminApp().auth().createCustomToken("someone", {});
  const tok = (await (
    await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: custom, returnSecureToken: true }),
    })
  ).json()) as { idToken: string };
  for (const fn of ["getNameLookupSettings", "saveNameLookupSettings"]) {
    const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/${fn}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok.idToken}` },
      body: JSON.stringify({ data: { monthlyBudgetUsd: 999 } }),
    });
    expect(((await r.json()) as { error?: { status?: string } }).error?.status).toBe("PERMISSION_DENIED");
  }
  expect((await db().doc("config/name_lookup").get()).data()?.monthlyBudgetUsd).toBe(20);
});
