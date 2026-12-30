/**
 * CELEB-1B(쪽지 D-184) — 셀럽 카테고리 · 기사 사진 분야 · 외신 주제 (에뮬레이터만 · 바깥을 부르지 않는다).
 *
 *   ① 예정 = 편집기에는 "셀럽 · scheduled", 아레나 홈 · 피치 탭에는 없음 → 공개 = 탭이 생기고 누르면 ?cat=celeb (1440 · 390)
 *   ② 진짜 06:40 함수(schedulePressDrafts)를 돌린다 — 예정이면 2건 · 공개 뒤 다시 돌리면 CELEB 1건만 더
 *   ③ 진짜 올리기 스크립트로 celeb/default + 새 폴더를 올림 → 뉴스데스크 [사진 고르기]가 celeb/default 부터 → 고름 → 지면 (1440 · 390)
 *   ④ celeb 사진이 0장이면 서버가 kpop 사진을 고르지 않는다
 */
import { execFile, execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { SEED_CATEGORIES } from "../../functions/scripts/seed-categories.lib.mjs";
import { BUCKET, PROJECT_ID, collectConsoleErrors, db, dismissConsent, fixture, resetEmulators, seedImageTournament, signInAsAdmin, stubYouTubeImages } from "./helpers";

const ROOT = join(__dirname, "..", "..");
const SHOTS = "test-results-emulator/celeb-1b";
const SIZES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
] as const;
const ENV = {
  ...process.env,
  FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  GCLOUD_PROJECT: PROJECT_ID,
  NEWS_DEFAULT_BUCKET: BUCKET,
  FIREBASE_ADMIN_SDK_KEY: "", // 실서비스 열쇠는 절대 쓰지 않는다
};
const setStatus = (status: string) =>
  execFileSync("node", [join(ROOT, "functions/scripts/set-category.mjs"), "--status", "CELEB", status, "--apply"], { env: ENV, encoding: "utf8" });

test.beforeEach(async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await resetEmulators();
  await Promise.all(SEED_CATEGORIES.map((c) => db().doc(`categories/${c.id}`).set(c)));
  await seedImageTournament("tCeleb");
  await db().doc("tournaments/tCeleb").update({ category: "CELEB" });
  await stubYouTubeImages(page);
});

test("① 예정이면 팬 탭에 없고 편집기에만 · 공개하면 탭이 열린다", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectConsoleErrors(page);
  for (const s of SIZES) {
    await page.setViewportSize(s);
    await page.goto("/arena?lang=ko");
    await dismissConsent(page);
    await expect(page.getByTestId("arena-tab-creator")).toBeVisible();
    await expect(page.getByTestId("arena-tab-celeb")).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/1-arena-scheduled-${s.name}.png` });
    await page.goto("/pitch?lang=ko");
    await expect(page.getByTestId("pitch-trending-tab-creator")).toBeVisible();
    await expect(page.locator('[data-testid$="-tab-celeb"]')).toHaveCount(0);
  }

  await page.setViewportSize(SIZES[0]);
  await page.goto("/admin/lab?lang=ko");
  await signInAsAdmin(page);
  const select = page.getByLabel("카테고리");
  await expect(select.locator("option").nth(3)).toHaveText("셀럽 · scheduled");
  await select.selectOption("CELEB");
  await select.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/1-lab-scheduled-1440.png` });

  setStatus("live");
  for (const s of SIZES) {
    await page.setViewportSize(s);
    await page.goto("/arena?lang=ko");
    const tab = page.getByTestId("arena-tab-celeb");
    await expect(tab).toHaveText("CELEB");
    await tab.click();
    await expect(page).toHaveURL(/[?&]cat=celeb/);
    await expect(tab).toHaveAttribute("aria-current", "true");
    await page.screenshot({ path: `${SHOTS}/1-arena-live-${s.name}.png` });
    await page.goto("/pitch?lang=ko");
    await expect(page.getByTestId("pitch-trending-tab-celeb")).toHaveText("CELEB");
  }
  await page.goto("/admin/lab?lang=ko");
  await expect(page.getByLabel("카테고리").locator("option").nth(3)).toHaveText("셀럽 · live");
  expect(errors).toEqual([]);
});

/** 가짜 AI — 외신 기사 한 건을 늘 돌려준다. 부른 지시문을 모은다. */
function fakeAi(prompts: string[]): Promise<Server> {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      prompts.push(JSON.parse(body).messages[0].content);
      const url = "https://www.example-news.com/a";
      const ko = {
        title: "외신 시험 제목",
        subhead: "부제",
        blocks: [{ type: "lead", text: "훅" }, ...[1, 2, 3, 4, 5].map((i) => ({ type: "paragraph", text: `사실 ${i}` })), { type: "closer", text: "끝" }],
      };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "msg_celeb",
          type: "message",
          role: "assistant",
          model: "claude-haiku-5-5",
          content: [
            { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "q" } },
            { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url, title: "A", encrypted_content: "x", page_age: null }] },
            { type: "text", text: JSON.stringify({ ko, sources: [{ outlet: "Example", title: "A", url }], photoKeyword: "chart" }) },
          ],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 20_000, output_tokens: 3_000, server_tool_use: { web_search_requests: 1 } },
        }),
      );
    });
  });
  return new Promise((r) => server.listen(9313, "127.0.0.1", () => r(server)));
}

test("② 매일 외신 — CELEB 이 예정이면 K-POP · CREATOR 2건 · 공개하면 CELEB 1건", async () => {
  test.setTimeout(180_000);
  const prompts: string[] = [];
  const ai = await fakeAi(prompts);
  try {
    const cron = async () =>
      (
        await promisify(execFile)("node", ["-e", 'require("./lib/schedulePressDrafts.js").schedulePressDrafts.run({}).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); })'], {
          cwd: join(ROOT, "functions"),
          env: { ...ENV, FUNCTIONS_EMULATOR: "true", ANTHROPIC_BASE_URL: "http://127.0.0.1:9313", ANTHROPIC_API_KEY: "e2e-dummy" },
        })
      ).stdout;
    const categories = async () => (await db().collection("news").where("origin", "==", "cron_press").get()).docs.map((d) => d.get("category")).sort();

    const log = await cron();
    expect(await categories()).toEqual(["creator", "kpop"]);
    expect(prompts).toHaveLength(2);
    expect(log).toContain("press: celeb — category not live, skip");
    expect(await db().collection("press_runs").get().then((s) => s.docs.some((d) => d.id.endsWith("_celeb")))).toBe(false);
    const spent = async () => (await db().collection("press_usage").get()).docs[0].get("requests");
    expect(await spent()).toBe(2);

    setStatus("live");
    await cron();
    expect(await categories()).toEqual(["celeb", "creator", "kpop"]);
    expect(prompts).toHaveLength(3);
    expect(prompts[2]).toContain("분야: CELEB(배우 · 방송인 · 가수 등 국내외 유명인 — 아이돌만 다루는 소식은 K-POP)");
    expect(await spent()).toBe(3); // 한 달 한도 셈에 함께 들어간다
    const doc = (await db().collection("news").where("category", "==", "celeb").get()).docs[0];
    expect(doc.get("photoKeyword")).toBe("default");
    expect(doc.get("status")).toBe("draft");
  } finally {
    ai.closeAllConnections();
    await new Promise<void>((r) => ai.close(() => r()));
  }
});

function uploadFolders(files: Record<string, string>, ...more: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "celeb-candidates-"));
  for (const [rel, fix] of Object.entries(files)) {
    mkdirSync(join(dir, rel, ".."), { recursive: true });
    copyFileSync(fixture(fix), join(dir, rel));
  }
  return execFileSync("node", [join(ROOT, "scripts/ops/news-default-upload.mjs"), "--dir", dir, "--apply", ...more], { env: ENV, encoding: "utf8" });
}

async function seedArticle(slug: string, over: Record<string, unknown>): Promise<void> {
  const t = {
    title: { ko: "셀럽 차트 기사", en: "Celeb chart story", es: "Historia de celebridades" },
    subhead: { ko: "부제", en: "Sub", es: "Sub" },
    body: {
      ko: [{ type: "lead", text: "새 차트가 나왔습니다." }, { type: "paragraph", text: "팬들이 반겼습니다." }],
      en: [{ type: "lead", text: "A new chart is out." }, { type: "paragraph", text: "Fans welcomed it." }],
      es: [{ type: "lead", text: "Salió una nueva lista." }, { type: "paragraph", text: "Los fans la recibieron bien." }],
    },
  };
  const side = (l: "ko" | "en" | "es") => ({ title: t.title[l], subhead: t.subhead[l], body: t.body[l] });
  await db().collection("news").doc(slug).set({
    slug,
    status: "draft",
    template: "result",
    origin: "event_deadline",
    tournamentId: "tCeleb",
    ...t,
    evidence: { asOf: "", stats: [] },
    checkWarnings: [],
    checkedText: t,
    checkBlocked: false,
    proofItems: [],
    proofCheckedText: { ko: side("ko"), en: side("en"), es: side("es") },
    proofBlocked: false,
    proofStatus: "done",
    createdAt: Timestamp.now(),
    publishedAt: null,
    ...over,
  });
}

async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByTestId("press-photo-choose")).toBeEnabled({ timeout: 30_000 });
}

test("③ 올린 celeb 폴더 → [사진 고르기]가 celeb/default 부터 · 새 폴더도 고름 → 지면", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectConsoleErrors(page);
  // --only celeb — 같은 폴더에 kpop 사진이 있어도 celeb 만 올린다(kpop · creator 사진을 다시 덮지 않게).
  const only = uploadFolders({ "celeb/default/사진=시험 제공01.jpg": "01.jpg", "kpop/default/사진=케이팝01.jpg": "03.jpg" }, "--only", "celeb");
  expect(only).not.toContain("kpop/");
  expect((await db().collection("news_default_photos").get()).docs.map((d) => d.get("category"))).toEqual(["celeb"]);
  expect(() => uploadFolders({}, "--only", "nope")).toThrow();
  const out = uploadFolders({ "celeb/default/사진=시험 제공01.jpg": "01.jpg", "celeb/새 배우/사진=시험 배우 제공01.jpg": "02.jpg", "kpop/default/사진=케이팝01.jpg": "03.jpg" });
  expect(out).toContain("celeb/default | 1 |");
  expect(out).toContain("celeb/새 배우 | 1 |");

  const picks = [
    { size: SIZES[0], folder: "celeb/default", credit: "사진: 시험 제공" },
    { size: SIZES[1], folder: "celeb/새 배우", credit: "사진: 시험 배우 제공" },
  ];
  for (const [i, { size, folder, credit }] of picks.entries()) {
    const slug = `20261229-celeb${i}`;
    await seedArticle(slug, {});
    await page.setViewportSize(size);
    await openDesk(page, slug);
    await page.getByTestId("press-photo-choose").click();
    const select = page.getByTestId("press-photo-folder");
    await expect(select).toHaveValue("celeb/default");
    expect(await select.locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value))).toEqual(["celeb/default", "celeb/새 배우", "kpop/default"]);
    await select.selectOption(folder);
    await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/3-picker-${size.name}.png` });
    await page.getByTestId("press-photo-picker").locator("button[data-testid^='press-photo-pick-']").first().click();
    await expect(page.getByTestId("press-photo-thumb")).toBeVisible();
    await expect.poll(async () => (await db().doc(`news/${slug}`).get()).get("photo.photoId") ?? "").toMatch(/^celeb_/);
    const url = (await db().doc(`news/${slug}`).get()).get("photo.url") as string;

    await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
    await page.getByTestId("publish-article").click();
    await expect.poll(async () => (await db().doc(`news/${slug}`).get()).get("status"), { timeout: 20_000 }).toBe("published");
    await page.goto(`/news/${slug}?lang=ko`);
    await expect(page.getByTestId("article-photo").locator("img")).toHaveAttribute("src", url, { timeout: 30_000 });
    await expect(page.getByTestId("photo-credit")).toHaveText(credit);
    await page.screenshot({ path: `${SHOTS}/3-article-${size.name}.png` });
  }
  expect(errors).toEqual([]);
});

test("④ celeb 사진이 0장이면 외신 초안을 열어도 kpop 사진이 들어가지 않는다", async ({ page }) => {
  test.setTimeout(120_000);
  await db().doc("news_default_photos/kpop_default_a").set({
    photoId: "kpop_default_a", category: "kpop", keyword: "default", file: "a.jpg", url: "https://example.com/a.jpg", thumbUrl: "https://example.com/a.jpg",
    originalPath: "news-default/kpop/default/a.jpg", author: "Kim", license: "by", licenseVersion: "2.0", licenseName: "CC BY 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/", sourcePageUrl: "https://example.com", title: "a", source: "flickr",
  });
  const press = { template: "column", origin: "cron_press", tournamentId: null, sources: [], photoKeyword: "default", rewriteCount: 0 };
  // 같은 길로 K-POP 외신에는 들어가는 것을 먼저 본다 — 고르는 일이 실제로 도는지 확인하는 짝.
  await seedArticle("20261229-pkpop1", { ...press, category: "kpop" });
  await seedArticle("20261229-pceleb", { ...press, category: "celeb" });
  await openDesk(page, "20261229-pkpop1");
  await expect.poll(async () => (await db().doc("news/20261229-pkpop1").get()).get("photo.photoId")).toBe("kpop_default_a");
  await openDesk(page, "20261229-pceleb");
  await expect(page.getByTestId("press-photo-thumb")).toHaveCount(0);
  expect((await db().doc("news/20261229-pceleb").get()).get("photo") ?? null).toBeNull();
});
