/**
 * PRESS-1 PR 3 — 외신 기사 사진 · 고친 판 · 홈 WORLD PRESS 열 (에뮬레이터 · 가짜 AI 127.0.0.1:9313 · 바깥 사이트를 부르지 않는다).
 * 설계 docs/superpowers/specs/2026-12-07-press-1-pr3-photo-design.md 6절 ①~⑩. 폴더 사진은 시험이 심는다.
 *
 *   A ① 초안을 열면 썸네일 + 표기 ② [사진 바꾸기] → 같은 폴더의 다른 사진 ③ [사진 고르기] → 목록에서 골라 바뀜
 *     ⑤ 발행 → 지면에 사진 + 안내 글 + 표기 + "출처" 줄(KO · EN · ES)
 *     ⑩ 고친 판이 없으면 [다시 발행] 꺼짐 ⑨ 발행된 기사에서 바꾸면 지면은 옛 사진 그대로 · [다시 발행] → 새 사진 + "고친 시각 …"
 *     ④ 출처 없이 [사진 직접 넣기] → "사진 출처를 적어 주세요." · 출처 적고 올리면 들어감 ⑥ 지면에 "사진: {출처}" 만
 *   B ⑦ 홈 WORLD PRESS 열 — 카드 3장 · 카드 그림 = 기사 사진 · K-POP / CREATOR 탭 거름(1440 · 768 · 390)
 *   C ⑧ 옛 기사 지면에는 사진 · 표기 · 출처 줄 · 고친 시각이 없다
 */
import { createServer, type Server } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, collectConsoleErrors, db, dismissConsent, fixture, resetEmulators, signInAsAdmin, storageUrl } from "./helpers";

const AI_PORT = 9313;
const SOURCE_URL = "https://www.example-news.com/kpop/photo";
const SHOTS = "test-results-emulator/press3-photo";
mkdirSync(SHOTS, { recursive: true });

const LANGS = ["ko", "en", "es"] as const;
const NOTE = {
  ko: "이해를 돕기 위한 이미지이며, 기사와 직접 관련이 없을 수 있습니다.",
  en: "Illustrative image. It may not be directly related to this article.",
  es: "Imagen ilustrativa. Puede no estar directamente relacionada con este artículo.",
} as const;
const PHOTO = { ko: "사진:", en: "Photo:", es: "Foto:" } as const;
const SOURCES = { ko: "출처", en: "Sources", es: "Fuentes" } as const;
const REVISED = { ko: /^고친 시각 \d{4}-\d\d-\d\d \d\d:\d\d KST$/, en: /^Updated \d{4}-\d\d-\d\d \d\d:\d\d KST$/, es: /^Actualizado \d{4}-\d\d-\d\d \d\d:\d\d KST$/ } as const;

const side = (title: string, lead: string) => ({ title, subhead: "", blocks: [{ type: "lead", text: lead }, { type: "paragraph", text: lead }, { type: "closer", text: lead }] });
const AI_ARTICLE = {
  ko: side("차트 소식", "새 음반이 나왔다."),
  en: side("Chart news", "A new album is out."),
  es: side("Noticias de listas", "Salió un nuevo álbum."),
  sources: [{ outlet: "Example News", title: "K-pop story", url: SOURCE_URL }],
  photoKeyword: "chart",
};

let ai: Server;
test.beforeAll(async () => {
  ai = createServer((req, res) => {
    req.on("data", () => undefined);
    req.on("end", () => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "msg_e2e_press3",
          type: "message",
          role: "assistant",
          model: "claude-haiku-5-5",
          content: [
            { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "kpop news" } },
            { type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: [{ type: "web_search_result", url: SOURCE_URL, title: "K-pop story", encrypted_content: "x", page_age: null }] },
            { type: "text", text: JSON.stringify(AI_ARTICLE) },
          ],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 20_000, output_tokens: 3_000, server_tool_use: { web_search_requests: 1 } },
        }),
      );
    });
  });
  await new Promise<void>((r) => ai.listen(AI_PORT, "127.0.0.1", r));
});
test.afterAll(async () => {
  if (ai) await new Promise<void>((r) => ai.close(() => r()));
});

/** 폴더 사진 한 장 — 파일은 에뮬레이터 Storage 에, 기록은 news_default_photos 에(올리기 스크립트가 하는 일). */
async function seedPhoto(category: string, keyword: string, name: string, fix: string, author: string, licenseName: string): Promise<{ id: string; url: string; thumbUrl: string }> {
  const id = `${category}_${keyword}_${name}`;
  const path = `news-default/${category}/${keyword}/_d/${name}.jpg`;
  const thumbPath = `news-default/${category}/${keyword}/_t/${name}.jpg`;
  const bucket = adminApp().storage().bucket();
  const bytes = readFileSync(fixture(fix));
  await bucket.file(path).save(bytes, { contentType: "image/jpeg" });
  await bucket.file(thumbPath).save(bytes, { contentType: "image/jpeg" });
  const url = storageUrl(path);
  const thumbUrl = storageUrl(thumbPath);
  await db().collection("news_default_photos").doc(id).set({
    photoId: id,
    category,
    keyword,
    file: `${name}.jpg`,
    url,
    thumbUrl,
    originalPath: `news-default/${category}/${keyword}/${name}.jpg`,
    author,
    license: "by",
    licenseVersion: "2.0",
    licenseName,
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    sourcePageUrl: `https://photos.example.com/${name}`,
    title: name,
    source: "flickr",
  });
  return { id, url, thumbUrl };
}

test.beforeEach(async () => {
  await resetEmulators();
  await db().collection("categories").doc("KPOP").set({ name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 1 });
  await db().collection("categories").doc("CREATOR").set({ name: { ko: "크리에이터", en: "Creator", es: "CREADOR" }, status: "live", phase: 1, order: 2 });
});

async function idToken(): Promise<string> {
  const custom = await adminApp().auth().createCustomToken(ADMIN_UID, { admin: true });
  const r = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return ((await r.json()) as { idToken: string }).idToken;
}
async function callFn<T>(name: string, data: unknown): Promise<T> {
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await idToken()}` },
    body: JSON.stringify({ data }),
  });
  const j = (await r.json()) as { result?: T; error?: unknown };
  if (!r.ok || j.error) throw new Error(`${name} ${r.status} ${JSON.stringify(j.error)}`);
  return j.result as T;
}

const news = (slug: string) => db().collection("news").doc(slug);
const photoOf = async (slug: string) => ((await news(slug).get()).get("photo") ?? null) as { url: string; photoId?: string; kind?: string; credit?: string } | null;

async function openDesk(page: Page, slug: string, lang: "ko" | "en" | "es" = "ko") {
  await page.goto(`/admin/newsdesk?lang=${lang}`);
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
  await expect(page.getByTestId("press-photo-box")).toBeVisible();
}
const thumbId = (page: Page) => page.getByTestId("press-photo-thumb").getAttribute("data-photo-id");

/**
 * 사진 칸이 하던 일([다시 발행] 뒤 고친 판 다시 읽기)을 다 끝낼 때까지 기다린다 — [사진 고르기]는 처리 중에만 꺼진다.
 * 새 사진은 [다시 발행] 도중에 이미 기사에 적혀서, 그것만 보고 페이지를 옮기면 아직 날아오는 다시 읽기 요청이 끊겨
 * 브라우저가 `[PressPhotoBox] FirebaseError: internal` 을 찍는다(서버 오류 0 · CI 2026-12-12 run 48956733832 — FLAKY 원인).
 */
async function waitPhotoBoxIdle(page: Page): Promise<void> {
  await expect(page.getByTestId("press-photo-choose")).toBeEnabled({ timeout: 30_000 });
}

test("A 사진 칸 — 미리 고름 · 바꾸기 · 고르기 · 발행 지면(KO · EN · ES) · 고친 판 · 다시 발행 · 직접 넣기", async ({ page }) => {
  test.setTimeout(420_000);
  const errors = collectConsoleErrors(page);
  const chartA = await seedPhoto("kpop", "chart", "a", "01.jpg", "Alice", "CC BY 2.0");
  const chartB = await seedPhoto("kpop", "chart", "b", "02.jpg", "Bob", "CC BY 2.0");
  const stage = await seedPhoto("kpop", "stage", "s", "03.jpg", "Sara", "CC BY 2.0");
  await seedPhoto("creator", "default", "c", "04.jpg", "Cara", "CC BY 2.0");
  const byId: Record<string, { url: string; author: string }> = {
    [chartA.id]: { url: chartA.url, author: "Alice" },
    [chartB.id]: { url: chartB.url, author: "Bob" },
    [stage.id]: { url: stage.url, author: "Sara" },
  };

  const { slug } = await callFn<{ slug: string }>("generatePressNow", { categoryId: "KPOP" });
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(false);

  // ① 초안을 열면 서버가 키워드 폴더(chart)에서 미리 골라 둔다
  await openDesk(page, slug);
  await expect(page.getByTestId("press-photo-thumb")).toBeVisible({ timeout: 30_000 });
  const first = (await thumbId(page))!;
  expect([chartA.id, chartB.id]).toContain(first);
  await expect(page.getByTestId("press-photo-credit")).toHaveText(`사진: ${byId[first].author} · CC BY 2.0`);
  expect((await photoOf(slug))?.photoId).toBe(first);
  await expect(page.getByTestId("republish-article")).toHaveCount(0); // 초안에는 [다시 발행]이 없다
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A1-draft-photo.png` });

  // ② [사진 바꾸기] → 같은 폴더의 다른 사진
  const second = first === chartA.id ? chartB.id : chartA.id;
  await page.getByTestId("press-photo-change").click();
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", second);
  expect((await photoOf(slug))?.photoId).toBe(second);

  // ③ [사진 고르기] → 폴더 선택 칸(사진 폴더 · KO · EN · ES) · 처음엔 기사 키워드 폴더(kpop/chart) → 같은 분야 다른 폴더 · 다른 분야 폴더 → 골라 바뀜
  await page.getByTestId("press-photo-choose").click();
  const cells = page.getByTestId("press-photo-picker").locator("button[data-testid^='press-photo-pick-']");
  const cellIds = () => cells.evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  const folder = page.getByTestId("press-photo-folder");
  await expect(page.getByTestId("press-photo-folder-label")).toHaveText("사진 폴더");
  await expect(folder).toHaveValue("kpop/chart");
  expect(await folder.locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value))).toEqual(["kpop/chart", "kpop/stage", "creator/default"]);
  await expect(cells).toHaveCount(2);
  expect(await cellIds()).toEqual([chartA.id, chartB.id].map((x) => `press-photo-pick-${x}`));
  // 선택 칸은 사진 목록 위에 있다
  const folderBox = await folder.boundingBox();
  const firstCell = await cells.first().boundingBox();
  expect(folderBox!.y + folderBox!.height).toBeLessThanOrEqual(firstCell!.y);
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A3-picker.png` });
  // 다른 분야 폴더 → 그 폴더 사진만 → 골라 바뀜(기사에 적힌다)
  await folder.selectOption("creator/default");
  await expect(cells).toHaveCount(1);
  expect(await cellIds()).toEqual(["press-photo-pick-creator_default_c"]);
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A3-picker-other-category.png` });
  await page.getByTestId("press-photo-pick-creator_default_c").click();
  await expect(page.getByTestId("press-photo-picker")).toHaveCount(0);
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", "creator_default_c");
  expect((await photoOf(slug))?.photoId).toBe("creator_default_c");
  // 다시 열면 처음 폴더는 다시 기사 키워드 폴더 · 선택 칸 이름 EN · ES
  for (const [lang, label] of [["en", "Photo folder"], ["es", "Carpeta de fotos"], ["ko", "사진 폴더"]] as const) {
    await openDesk(page, slug, lang);
    await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", "creator_default_c", { timeout: 30_000 });
    await page.getByTestId("press-photo-choose").click();
    await expect(page.getByTestId("press-photo-folder-label")).toHaveText(label);
    await expect(folder).toHaveValue("kpop/chart");
    await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A3-picker-${lang}.png` });
  }
  // 같은 분야의 다른 폴더
  await folder.selectOption("kpop/stage");
  await expect(cells).toHaveCount(1);
  await page.getByTestId(`press-photo-pick-${stage.id}`).click();
  await expect(page.getByTestId("press-photo-picker")).toHaveCount(0);
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", stage.id);
  await expect(page.getByTestId("press-photo-change")).toBeDisabled(); // stage 폴더는 한 장뿐
  // 다시 chart 폴더 사진으로(바꾸기를 뒤에서 쓴다)
  await page.getByTestId("press-photo-choose").click();
  await page.getByTestId(`press-photo-pick-${chartA.id}`).click();
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", chartA.id);

  // ⑤ 발행 → 지면에 사진 + 안내 글 + 표기 + 출처 줄 (사진 칸은 글의 검사 · 발행 흐름을 건드리지 않는다)
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("publish-article").click();
  await expect.poll(async () => (await news(slug).get()).get("status"), { timeout: 20_000 }).toBe("published");
  // 발행되면 사진 칸이 고친 판을 다시 읽는다 — 그 읽기가 끝난 뒤(사진이 다시 보인 뒤) 지면으로 간다. ⑩ 고친 판이 없으니 [다시 발행]은 꺼짐.
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", chartA.id);
  for (const lang of LANGS) {
    await page.goto(`/news/${slug}?lang=${lang}`);
    await dismissConsent(page);
    await expect(page.getByTestId("article-photo").locator("img")).toHaveAttribute("src", chartA.url, { timeout: 30_000 });
    await expect(page.getByTestId("photo-note")).toHaveText(NOTE[lang]);
    await expect(page.getByTestId("photo-credit")).toHaveText(`${PHOTO[lang]} Alice · CC BY 2.0`);
    await expect(page.getByTestId("photo-credit").getByRole("link", { name: "Alice" })).toHaveAttribute("href", "https://photos.example.com/a");
    await expect(page.getByTestId("photo-credit").getByRole("link", { name: "CC BY 2.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by/2.0/");
    const src = page.getByTestId("article-sources");
    await expect(src).toContainText(SOURCES[lang]);
    await expect(src).toContainText("Example News · K-pop story");
    await expect(src.locator(`a[href="${SOURCE_URL}"]`)).toHaveAttribute("target", "_blank");
    await expect(page.getByTestId("revised-at")).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/A5-article-${lang}.png`, fullPage: true });
  }

  // ⑩ 고친 판이 없는 발행 기사 — [다시 발행] 꺼짐
  await openDesk(page, slug);
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", chartA.id, { timeout: 30_000 });
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A10-republish-off.png` });

  // ⑨ 발행된 기사에서 바꾸면 고친 판에만 적힌다 — 지면은 옛 사진 그대로
  await page.getByTestId("press-photo-change").click();
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", chartB.id);
  await expect(page.getByTestId("republish-article")).toBeEnabled();
  expect((await photoOf(slug))?.photoId).toBe(chartA.id);
  expect((await db().collection("news_revisions").doc(slug).get()).get("photo.photoId")).toBe(chartB.id);
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A9-revision-pending.png` });
  const reader = await page.context().newPage();
  await reader.goto(`/news/${slug}?lang=ko`);
  await expect(reader.getByTestId("article-photo").locator("img")).toHaveAttribute("src", chartA.url, { timeout: 30_000 });
  await expect(reader.getByTestId("revised-at")).toHaveCount(0);
  await reader.close();

  // [다시 발행] → 지면에 새 사진 + 고친 시각
  await page.getByTestId("republish-article").click();
  await expect.poll(async () => (await photoOf(slug))?.photoId, { timeout: 20_000 }).toBe(chartB.id);
  await waitPhotoBoxIdle(page);
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  expect((await db().collection("news_revisions").doc(slug).get()).exists).toBe(false);
  expect((await news(slug).get()).get("status")).toBe("published");
  for (const lang of LANGS) {
    await page.goto(`/news/${slug}?lang=${lang}`);
    await expect(page.getByTestId("article-photo").locator("img")).toHaveAttribute("src", chartB.url, { timeout: 30_000 });
    await expect(page.getByTestId("revised-at")).toHaveText(REVISED[lang]);
    await page.screenshot({ path: `${SHOTS}/A9-republished-${lang}.png`, clip: { x: 0, y: 0, width: 1440, height: 900 } });
  }

  // ④ 출처 없이 [사진 직접 넣기] → 안내 · 파일 창이 열리지 않는다 · 저장 0
  await openDesk(page, slug);
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", chartB.id, { timeout: 30_000 });
  await page.getByTestId("press-photo-upload").click();
  await expect(page.getByTestId("press-photo-credit-error")).toHaveText("사진 출처를 적어 주세요.");
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A4-credit-required.png` });
  expect((await db().collection("news_revisions").doc(slug).get()).exists).toBe(false);
  // 출처를 적고 올리면 들어간다(발행된 기사라 고친 판으로)
  await page.getByTestId("press-photo-credit-input").fill("홍길동 · example.com");
  await expect(page.getByTestId("press-photo-credit-error")).toHaveCount(0);
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("press-photo-upload").click();
  await (await chooser).setFiles(fixture("05.jpg"));
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", "upload", { timeout: 60_000 });
  await expect(page.getByTestId("press-photo-credit")).toHaveText("사진: 홍길동 · example.com");
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A4-uploaded.png` });
  // 임시 자리는 비고 복사본은 우리 Storage 의 기사 자리에
  const [temp] = await adminApp().storage().bucket().getFiles({ prefix: "news-photos/uploads/" });
  expect(temp).toHaveLength(0);
  const [copies] = await adminApp().storage().bucket().getFiles({ prefix: `news-photos/articles/${slug}/` });
  expect(copies).toHaveLength(2);

  // ⑥ [다시 발행] → 직접 넣은 사진 지면은 "사진: {출처}" 만(안내 글 없음)
  await page.getByTestId("republish-article").click();
  await expect.poll(async () => (await photoOf(slug))?.kind, { timeout: 20_000 }).toBe("upload");
  await waitPhotoBoxIdle(page);
  const up = (await photoOf(slug))!;
  for (const lang of LANGS) {
    await page.goto(`/news/${slug}?lang=${lang}`);
    await expect(page.getByTestId("article-photo").locator("img")).toHaveAttribute("src", up.url, { timeout: 30_000 });
    await expect(page.getByTestId("photo-credit")).toHaveText(`${PHOTO[lang]} 홍길동 · example.com`);
    await expect(page.getByTestId("photo-note")).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/A6-upload-article-${lang}.png`, clip: { x: 0, y: 0, width: 1440, height: 900 } });
  }
  // 사진이 실제로 열린다
  expect((await page.request.get(up.url)).status()).toBe(200);
  expect(errors).toEqual([]);
});

async function seedPublished(slug: string, o: { title: string; origin: string; category?: string; ms: number; photo?: Record<string, unknown> }) {
  await news(slug).set({
    slug,
    status: "published",
    template: o.origin === "cron_press" ? "column" : "weekly",
    origin: o.origin,
    title: { ko: o.title, en: o.title, es: o.title },
    subhead: { ko: "", en: "", es: "" },
    body: { ko: [{ type: "lead", text: "본문" }], en: [{ type: "lead", text: "Body" }], es: [{ type: "lead", text: "Cuerpo" }] },
    evidence: { asOf: "", stats: [] },
    ...(o.category ? { category: o.category, sources: [], photoKeyword: "default", rewriteCount: 0 } : {}),
    ...(o.photo ? { photo: o.photo } : {}),
    createdAt: Timestamp.fromMillis(o.ms),
    publishedAt: Timestamp.fromMillis(o.ms),
  });
}

test("B 홈 WORLD PRESS 열 — 최신 3장 · 카드 그림 = 기사 사진 · 분야 탭 거름(1440 · 768 · 390)", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const p = await seedPhoto("kpop", "default", "h", "01.jpg", "Alice", "CC BY 2.0");
  const photo = { kind: "folder", url: p.url, thumbUrl: p.thumbUrl, photoId: p.id, keyword: "default", author: "Alice", licenseName: "CC BY 2.0", licenseUrl: "", sourcePageUrl: "", isDefault: true };
  const now = Date.now();
  const H = 3_600_000;
  await seedPublished("20261209-kpop01", { title: "K 하나", origin: "cron_press", category: "kpop", ms: now - 1 * H, photo });
  await seedPublished("20261209-crea01", { title: "C 하나", origin: "cron_press", category: "creator", ms: now - 2 * H });
  await seedPublished("20261209-kpop02", { title: "K 둘", origin: "cron_press", category: "kpop", ms: now - 3 * H, photo });
  await seedPublished("20261209-kpop03", { title: "K 셋", origin: "cron_press", category: "kpop", ms: now - 4 * H, photo });
  await seedPublished("20261209-kpop04", { title: "K 넷", origin: "cron_press", category: "kpop", ms: now - 5 * H, photo });

  await page.goto("/pitch?lang=ko");
  await dismissConsent(page);
  const col = page.getByTestId("pitch-news-col-press");
  const items = col.getByTestId("pitch-news-press-item");
  const slugs = () => items.evaluateAll((els) => els.map((e) => e.getAttribute("data-slug")));
  await expect(items).toHaveCount(3, { timeout: 30_000 });
  expect(await slugs()).toEqual(["20261209-kpop01", "20261209-crea01", "20261209-kpop02"]);
  await expect(items.first().locator("img")).toHaveAttribute("src", p.thumbUrl);
  await expect(col).toContainText("TIOZ");
  // 카드에는 안내 글 · 사진 표기를 붙이지 않는다
  await expect(col.getByText(/이해를 돕기 위한 이미지|사진:/)).toHaveCount(0);
  // 외신은 LATEST · HOT 에는 없다(11/27 규칙 그대로)
  await expect(page.getByTestId("pitch-news-col-latest").getByText("K 하나")).toHaveCount(0);
  await expect(page.getByTestId("pitch-news-col-hot").getByText("K 하나")).toHaveCount(0);
  await page.getByTestId("pitch-newsroom").screenshot({ path: `${SHOTS}/B7-home-all-1440.png` });

  await page.getByTestId("pitch-news-tab-kpop").click();
  await expect.poll(slugs).toEqual(["20261209-kpop01", "20261209-kpop02", "20261209-kpop03"]);
  await page.getByTestId("pitch-newsroom").screenshot({ path: `${SHOTS}/B7-home-kpop-1440.png` });
  await page.getByTestId("pitch-news-tab-creator").click();
  await expect.poll(slugs).toEqual(["20261209-crea01"]);
  await page.getByTestId("pitch-newsroom").screenshot({ path: `${SHOTS}/B7-home-creator-1440.png` });

  for (const w of [768, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto("/pitch?lang=ko");
    const room = page.getByTestId("pitch-newsroom");
    await expect(room.getByTestId("pitch-news-press-item").first()).toBeVisible({ timeout: 30_000 });
    await expect(room.getByTestId("pitch-news-press-item")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await room.screenshot({ path: `${SHOTS}/B7-home-all-${w}.png` });
  }
  expect(errors).toEqual([]);
});

test("C 옛 기사 지면 — 사진 · 표기 · 출처 줄 · 고친 시각 없음", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const ms = Date.now() - 3_600_000;
  await seedPublished("20261201-week01", { title: "옛 주간 기사", origin: "cron_weekly", ms });
  await seedPublished("20261201-pres01", { title: "사진 없는 옛 외신", origin: "cron_press", category: "kpop", ms });
  for (const slug of ["20261201-week01", "20261201-pres01"]) {
    await page.goto(`/news/${slug}?lang=ko`);
    await dismissConsent(page);
    await expect(page.getByTestId("ai-report")).toBeVisible({ timeout: 30_000 });
    for (const id of ["article-photo", "photo-note", "photo-credit", "article-sources", "revised-at"]) await expect(page.getByTestId(id)).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/C8-old-${slug}.png`, fullPage: true });
  }
  expect(errors).toEqual([]);
});
