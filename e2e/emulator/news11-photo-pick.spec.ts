/**
 * NEWS-11 — 사진 고르기 하나로 · 새 폴더 사진 출처 · ＋로 본문 사진 (원장 D-165 · D-166 · D-167 · 에뮬레이터 · 가짜 AI 127.0.0.1:9313).
 * 설계 docs/superpowers/specs/2026-12-18-news11-photo-pick-design.md. 폴더 사진은 시험이 심는다 · 바깥 사이트를 부르지 않는다.
 *
 *   ① 사진 칸에 [사진 바꾸기]가 없다 · 첫 사진은 CC 사진만 자동으로(출처 글 폴더 사진은 고르지 않는다)
 *   ② ＋ → 사진 → [사진 고르기] — 겹친 폴더 "라이징스타2027 / 유사랑_이즈나" · 고른 사진이 그 조각 바로 아래(세 언어 같은 자리)
 *   ③ 출처 없이 [사진 직접 넣기] → 안내 · 출처 적고 올리면 들어감 ④ 3장이면 ＋의 사진이 꺼짐
 *   ⑤ −로 빼면 "지웠습니다 · [되돌리기]" → 되돌아옴 ⑥ 저장 → 세 언어 같은 값 · 빨강 0
 *   ⑦ 내린 폴더 사진(기록 없음) → 빨강 "확인 필요: 사진 출처 (작가 · 사이트)" · [경고 풀기]로 풀리지 않음 · 빼면 풀림
 *   ⑧ [다시 쓰기](외신) 뒤에도 본문 사진이 같은 자리에 · 직접 넣은 사진 파일은 새 초안 자리로 복사
 *   ⑨ 발행(에뮬레이터) → 지면 세 언어 · 본문 사진 가운데 · "사진: {출처}" · 배너 자리는 본문 사진 아래(1440 · 390)
 */
import { createServer, type Server } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, collectConsoleErrors, db, dismissConsent, fixture, resetEmulators, signInAsAdmin, storageUrl } from "./helpers";

const AI_PORT = 9313;
const SOURCE_URL = "https://www.example-news.com/kpop/n11";
const SHOTS = "test-results-emulator/news11-photo-pick";
mkdirSync(SHOTS, { recursive: true });

const LANGS = ["ko", "en", "es"] as const;
const PHOTO = { ko: "사진:", en: "Photo:", es: "Foto:" } as const;

const side = (title: string, lead: string, p1: string, p2: string, close: string) => ({
  title,
  subhead: "",
  blocks: [
    { type: "lead", text: lead },
    { type: "paragraph", text: p1 },
    { type: "paragraph", text: p2 },
    { type: "closer", text: close },
  ],
});
const AI_ARTICLE = {
  ko: side("차트 소식", "새 음반이 나왔습니다.", "첫 주 반응이 컸습니다.", "공연도 이어집니다.", "다음 소식을 기다립니다."),
  en: side("Chart news", "A new album is out.", "The first week drew a big response.", "Shows will follow.", "More news soon."),
  es: side("Noticias de listas", "Salió un nuevo álbum.", "La primera semana tuvo gran respuesta.", "Seguirán los conciertos.", "Más noticias pronto."),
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
          id: "msg_e2e_news11",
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

/**
 * 폴더 사진 한 장 — 올리기 프로그램이 하는 일. keyword 는 겹친 폴더면 "라이징스타2027/유사랑_이즈나" ·
 * id 는 `{분야}_{폴더 길(/ → ~)}_{파일 이름}` · 출처 글(credit) 사진은 라이선스 칸이 빈다.
 */
async function seedPhoto(
  category: string,
  keyword: string,
  name: string,
  fix: string,
  by: { author: string; licenseName: string } | { credit: string },
): Promise<{ id: string; url: string }> {
  const id = `${category}_${keyword.replace(/\//g, "~")}_${name}`;
  const path = `news-default/${category}/${keyword}/_d/${name}.jpg`;
  const thumbPath = `news-default/${category}/${keyword}/_t/${name}.jpg`;
  const bucket = adminApp().storage().bucket();
  const bytes = readFileSync(fixture(fix));
  await bucket.file(path).save(bytes, { contentType: "image/jpeg" });
  await bucket.file(thumbPath).save(bytes, { contentType: "image/jpeg" });
  const url = storageUrl(path);
  const cc = "credit" in by ? null : by;
  await db()
    .collection("news_default_photos")
    .doc(id)
    .set({
      photoId: id,
      category,
      keyword,
      file: `${name}.jpg`,
      url,
      thumbUrl: storageUrl(thumbPath),
      originalPath: `news-default/${category}/${keyword}/${name}.jpg`,
      author: cc?.author ?? "",
      license: cc ? "by" : "",
      licenseVersion: cc ? "2.0" : "",
      licenseName: cc?.licenseName ?? "",
      licenseUrl: cc ? "https://creativecommons.org/licenses/by/2.0/" : "",
      sourcePageUrl: cc ? `https://photos.example.com/${name}` : "",
      title: name,
      source: cc ? "flickr" : "folder",
      ...("credit" in by ? { credit: by.credit } : {}),
    });
  return { id, url };
}

test.beforeEach(async () => {
  await resetEmulators();
  await db().collection("categories").doc("KPOP").set({ name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 1 });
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
type Blk = { type: string; photo?: { url: string; kind?: string; photoId?: string; credit?: string; licenseName?: string; storagePath?: string } };
const bodyOf = async (slug: string) => ((await news(slug).get()).get("body") ?? {}) as Record<string, Blk[]>;
const photoAt = (bs: Blk[]) => bs.map((b, i) => (b.type === "photo" ? `${i}:${b.photo?.photoId ?? b.photo?.kind}` : null)).filter(Boolean);

async function openDesk(page: Page, slug: string, lang: "ko" | "en" | "es" = "ko") {
  await page.goto(`/admin/newsdesk?lang=${lang}`);
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
  await expect(page.getByTestId("press-photo-box")).toBeVisible();
}
const blocks = (page: Page) => page.getByTestId("editor-paper").getByTestId("edit-block");
const plusAt = (page: Page, i: number) => blocks(page).nth(i).getByTestId("para-add");

async function addPhotoBy(page: Page, at: number, how: (form: ReturnType<Page["getByTestId"]>) => Promise<void>) {
  await plusAt(page, at).click();
  await page.getByTestId("insert-photo").click();
  const form = page.getByTestId("photo-form");
  await expect(form).toBeVisible();
  await how(form);
  await expect(form).toHaveCount(0, { timeout: 60_000 });
}

test("본문 사진 — 고르기 · 직접 넣기 · 3장 · 되돌리기 · 저장 · 내린 사진 빨강 · 다시 쓰기 · 지면 세 언어", async ({ page }) => {
  test.setTimeout(600_000);
  const errors = collectConsoleErrors(page);
  const chartA = await seedPhoto("kpop", "chart", "a", "01.jpg", { author: "Alice", licenseName: "CC BY 2.0" });
  const rising = await seedPhoto("kpop", "라이징스타2027/유사랑_이즈나", "yu01", "02.jpg", { credit: "팬페이지 A" });

  const { slug } = await callFn<{ slug: string }>("generatePressNow", { categoryId: "KPOP" });
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(false);

  // ① [사진 바꾸기]는 없다 · 첫 사진은 CC 사진(chart a)만 자동으로
  await openDesk(page, slug);
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", chartA.id, { timeout: 30_000 });
  await expect(page.getByTestId("press-photo-change")).toHaveCount(0);
  await expect(page.getByTestId("press-photo-choose")).toHaveText("사진 고르기");
  await expect(page.getByTestId("press-photo-upload")).toHaveText("사진 직접 넣기");
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/01-photo-box-no-change.png` });

  // ② ＋(문단 1 = 조각 1) → 사진 → [사진 고르기] → 겹친 폴더 이름 · 고른 사진이 바로 아래
  await expect(blocks(page)).toHaveCount(4);
  await plusAt(page, 1).click();
  await expect(page.getByTestId("insert-photo")).toHaveText("사진");
  await expect(page.getByTestId("insert-photo")).toBeEnabled();
  await page.getByTestId("insert-menu").screenshot({ path: `${SHOTS}/02-insert-menu.png` });
  await page.getByTestId("insert-photo").click();
  await page.getByTestId("body-photo-choose").click();
  const folder = page.getByTestId("photo-form").getByTestId("press-photo-folder");
  await expect(folder.locator("option", { hasText: "kpop / 라이징스타2027 / 유사랑_이즈나 (1)" })).toHaveCount(1, { timeout: 30_000 });
  await folder.selectOption("kpop/라이징스타2027/유사랑_이즈나");
  await page.getByTestId("photo-form").screenshot({ path: `${SHOTS}/02-picker-nested-folder.png` });
  await page.getByTestId(`press-photo-pick-${rising.id}`).click();
  await expect(page.getByTestId("photo-form")).toHaveCount(0, { timeout: 60_000 });
  await expect(blocks(page)).toHaveCount(5);
  await expect(blocks(page).nth(2)).toHaveAttribute("data-block-type", "photo");
  await expect(blocks(page).nth(2).getByTestId("photo-credit")).toHaveText("사진: 팬페이지 A");
  await expect(blocks(page).nth(2).getByTestId("photo-note")).toHaveCount(0); // 새 폴더 사진에는 안내 글이 없다

  // ③ 출처 없이 [사진 직접 넣기] → 안내 · 출처 적고 올리면 들어감(리드 = 조각 0 아래)
  await plusAt(page, 0).click();
  await page.getByTestId("insert-photo").click();
  await page.getByTestId("body-photo-upload").click();
  await expect(page.getByTestId("body-photo-credit-error")).toHaveText("사진 출처를 적어 주세요.");
  await page.getByTestId("photo-form").screenshot({ path: `${SHOTS}/03-credit-required.png` });
  await page.getByTestId("body-photo-credit-input").fill("연합뉴스");
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("body-photo-upload").click();
  await (await chooser).setFiles(fixture("05.jpg"));
  await expect(page.getByTestId("photo-form")).toHaveCount(0, { timeout: 60_000 });
  await expect(blocks(page).nth(1)).toHaveAttribute("data-block-type", "photo");
  await expect(blocks(page).nth(1).getByTestId("photo-credit")).toHaveText("사진: 연합뉴스");
  const [copies] = await adminApp().storage().bucket().getFiles({ prefix: `news-photos/articles/${slug}/` });
  expect(copies.length).toBeGreaterThanOrEqual(2);

  // ④ 셋째(CC 사진 · 끝 문장 위 문단 아래) → 3장이면 ＋의 사진이 꺼짐
  await addPhotoBy(page, 4, async (form) => {
    await form.getByTestId("body-photo-choose").click();
    await form.getByTestId("press-photo-folder").selectOption("kpop/chart");
    await form.getByTestId(`press-photo-pick-${chartA.id}`).click();
  });
  await expect(blocks(page)).toHaveCount(7);
  await plusAt(page, 0).click();
  await expect(page.getByTestId("insert-photo")).toBeDisabled();
  await page.getByTestId("insert-close").click();

  // ⑤ − 로 빼면 되돌리기 줄 → 되돌아옴
  await blocks(page).nth(1).getByTestId("para-remove").click();
  await expect(blocks(page)).toHaveCount(6);
  await expect(page.getByTestId("undo-note")).toHaveText("지웠습니다");
  await page.getByTestId("undo-do").click();
  await expect(blocks(page)).toHaveCount(7);
  await expect(blocks(page).nth(1).getByTestId("photo-credit")).toHaveText("사진: 연합뉴스");
  await page.getByTestId("editor-paper").screenshot({ path: `${SHOTS}/05-editor-three-photos.png` });

  // ⑥ 저장 → 세 언어 같은 자리 · 같은 값 · 빨강 0
  await page.getByTestId("save-article").click();
  await expect.poll(async () => photoAt((await bodyOf(slug)).ko), { timeout: 30_000 }).toEqual(["1:upload", `3:${rising.id}`, `5:${chartA.id}`]);
  const saved = await bodyOf(slug);
  for (const l of LANGS) expect(saved[l].filter((b) => b.type === "photo")).toEqual(saved.ko.filter((b) => b.type === "photo"));
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(false);
  // 다른 언어 탭에서도 같은 자리
  for (const l of ["en", "es"] as const) {
    await openDesk(page, slug, l);
    await expect(blocks(page).nth(3)).toHaveAttribute("data-block-type", "photo", { timeout: 30_000 });
    await expect(blocks(page).nth(3).getByTestId("photo-credit")).toHaveText(`${PHOTO[l]} 팬페이지 A`);
  }

  // ⑦ 폴더 사진을 내리면(기록 없음) → 빨강 · [경고 풀기]로 풀리지 않음 · 빼면 풀림
  await db().collection("news_default_photos").doc(rising.id).delete();
  await openDesk(page, slug);
  await blocks(page).nth(2).getByTestId("edit-block-text").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" 덧붙임");
  await page.getByTestId("save-article").click();
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(true);
  const warn = page.getByTestId("editor-warnings");
  await expect(warn).toContainText("확인 필요: 사진 출처 (작가 · 사이트)", { timeout: 30_000 });
  await expect(page.getByTestId("publish-article")).toBeDisabled();
  await page.getByTestId("editor-warnings").screenshot({ path: `${SHOTS}/07-red-taken-down.png` });
  await page.getByTestId("clear-warnings").click();
  await expect.poll(async () => ((await news(slug).get()).get("clearedWarnings") ?? []).length, { timeout: 15_000 }).toBe(0);
  expect((await news(slug).get()).get("checkBlocked")).toBe(true);
  await blocks(page).nth(3).getByTestId("para-remove").click();
  await page.getByTestId("save-article").click();
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(false);
  await expect(page.getByTestId("editor-warnings")).toHaveCount(0, { timeout: 30_000 });

  // ⑧ [다시 쓰기](외신) → 새 초안에도 본문 사진 둘이 같은 자리 · 직접 넣은 파일은 새 초안 자리로
  await page.getByTestId("rewrite-note").fill("리드를 짧게");
  await page.getByTestId("rewrite-draft").click();
  await expect.poll(async () => (await db().collection("news").where("rewriteOf", "==", slug).get()).size, { timeout: 120_000 }).toBe(1);
  const fresh = (await db().collection("news").where("rewriteOf", "==", slug).get()).docs[0];
  const freshBody = fresh.get("body") as Record<string, Blk[]>;
  for (const l of LANGS) expect(photoAt(freshBody[l])).toEqual(["1:upload", `4:${chartA.id}`]);
  const up = freshBody.ko.find((b) => b.photo?.kind === "upload")!.photo!;
  expect(up.storagePath?.startsWith(`news-photos/articles/${fresh.id}/`)).toBe(true);
  expect(up.credit).toBe("연합뉴스");
  await expect.poll(async () => (await news(fresh.id).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(false);

  // ⑨ 발행(에뮬레이터) → 지면 세 언어 · 1440 · 390
  await openDesk(page, fresh.id);
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("publish-article").click();
  await expect.poll(async () => (await news(fresh.id).get()).get("status"), { timeout: 20_000 }).toBe("published");
  for (const vp of [
    { name: "1440", width: 1440, height: 900 },
    { name: "390", width: 390, height: 844 },
  ]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const lang of LANGS) {
      await page.goto(`/news/${fresh.id}?lang=${lang}`);
      await dismissConsent(page);
      const photos = page.getByTestId("article-body-photo");
      await expect(photos).toHaveCount(2, { timeout: 30_000 });
      await expect(photos.nth(0).getByTestId("photo-credit")).toHaveText(`${PHOTO[lang]} 연합뉴스`);
      await expect(photos.nth(1).getByTestId("photo-credit")).toContainText(`${PHOTO[lang]} Alice · CC BY 2.0`);
      await expect(photos.nth(0)).toHaveAttribute("data-placement", "center");
      // 본문 폭 안 · 배너 자리는 마지막 본문 사진 아래(밀려 겹치지 않는다)
      const last = (await photos.nth(1).boundingBox())!;
      const card = (await page.getByTestId("article-photo").locator("xpath=ancestor::article[1]").boundingBox()) ?? null;
      if (card) expect(last.x + last.width).toBeLessThanOrEqual(card.x + card.width + 1);
      const banner = page.locator('[data-slot="newsroom-article"], [data-testid="banner-slot"]').first();
      if ((await banner.count()) > 0 && (await banner.isVisible())) expect((await banner.boundingBox())!.y).toBeGreaterThanOrEqual(last.y + last.height - 1);
      await page.screenshot({ path: `${SHOTS}/09-article-${lang}-${vp.name}.png`, fullPage: true });
    }
  }
  expect(errors).toEqual([]);
});
