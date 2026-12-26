/**
 * 사진 출처는 검수 때 대표가 고친다(대표 2026-12-21 · 원장 D-166 일부 바뀜 · 에뮬레이터 · 가짜 AI 127.0.0.1:9313).
 * 설계 docs/superpowers/specs/2026-12-26-news-photo-credit-edit-design.md. 폴더 사진은 시험이 심는다 · 바깥 사이트를 부르지 않는다.
 * 실서비스 발행은 누르지 않는다 — 이 시험도 [발행] 직전(단추가 켜짐)에서 멈춘다.
 *
 *   ① 첫 사진은 CC 사진만 자동으로(출처 빈칸 사진은 고르지 않는다) · 출처 칸 빈칸(CC 표기) · 빨강 없음
 *   ② [사진 고르기]로 출처 빈칸 사진 → 사진 칸 빨강 줄 · 서버 빨강(field photo) · [발행] 꺼짐
 *   ③ 출처 칸에 적고 [저장] → 그 기사 사진 칸에만 · 지면 줄 "사진: {출처}" · 빨강 사라짐
 *   ④ ＋ → 사진 → 출처 빈칸 사진 → 본문 사진 출처 칸 빈칸 → 편집기 [저장] → 빨강(body) → 적고 [저장] → 빨강 0 · [발행] 켜짐(누르지 않음)
 *   ⑤ 발행된 기사(시험이 상태만 바꿈) — 출처를 비우면 고친 판에만 · 지면 그대로 · [다시 발행] 서버 blocked
 */
import { createServer, type Server } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, collectConsoleErrors, db, dismissConsent, fixture, resetEmulators, signInAsAdmin, storageUrl } from "./helpers";

const AI_PORT = 9313;
const SOURCE_URL = "https://www.example-news.com/kpop/n11";
const SHOTS = "test-results-emulator/photo-credit-edit";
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
          id: "msg_e2e_photo_credit",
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


test("사진 출처 — 고르기 · 적기 · 저장 · 빈칸 빨강 · 발행 직전까지 · 발행된 기사는 고친 판", async ({ page }) => {
  test.setTimeout(600_000);
  const errors = collectConsoleErrors(page);
  const chartA = await seedPhoto("kpop", "chart", "a", "01.jpg", { author: "Alice", licenseName: "CC BY 2.0" });
  const blank = await seedPhoto("kpop", "카리나", "k01", "02.jpg", { credit: "" });

  const { slug } = await callFn<{ slug: string }>("generatePressNow", { categoryId: "KPOP" });
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(false);

  // ① 자동 첫 사진 = CC 사진 · 출처 칸은 빈칸(작가 · 라이선스 표기) · 빨강 없음
  await openDesk(page, slug);
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", chartA.id, { timeout: 30_000 });
  await expect(page.getByTestId("press-photo-credit")).toHaveText("사진: Alice · CC BY 2.0");
  await expect(page.getByTestId("press-photo-credit-input")).toHaveValue("");
  await expect(page.getByTestId("press-photo-credit-save")).toHaveText("저장");
  await expect(page.getByTestId("press-photo-credit-save")).toBeDisabled();
  await expect(page.getByTestId("press-photo-credit-red")).toHaveCount(0);

  // ② [사진 고르기] → 카리나 폴더의 출처 빈칸 사진 → 빨강
  await page.getByTestId("press-photo-choose").click();
  const folder = page.getByTestId("press-photo-folder");
  await expect(folder.locator("option", { hasText: "kpop / 카리나 (1)" })).toHaveCount(1, { timeout: 30_000 });
  await folder.selectOption("kpop/카리나");
  await page.getByTestId(`press-photo-pick-${blank.id}`).click();
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", blank.id, { timeout: 30_000 });
  await expect(page.getByTestId("press-photo-credit-red")).toHaveText("확인 필요: 사진 출처 (작가 · 사이트)");
  await expect(page.getByTestId("press-photo-credit-input")).toHaveValue("");
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(true);
  expect(((await news(slug).get()).get("checkWarnings") as { field: string }[]).map((w) => w.field)).toEqual(["photo"]);
  await expect(page.getByTestId("publish-article")).toBeDisabled();
  await expect(page.getByTestId("editor-warnings")).toHaveCount(0); // 첫 사진 빨강은 사진 칸에만(겹쳐 보이지 않음)
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/01-first-photo-blank-red.png` });

  // ③ 출처를 적고 [저장] → 그 기사 사진 칸에만 · 빨강 사라짐
  await page.getByTestId("press-photo-credit-input").fill("팬페이지 A");
  await expect(page.getByTestId("press-photo-credit-save")).toBeEnabled();
  await page.getByTestId("press-photo-credit-save").click();
  await expect(page.getByTestId("press-photo-credit")).toHaveText("사진: 팬페이지 A", { timeout: 30_000 });
  await expect(page.getByTestId("press-photo-credit-red")).toHaveCount(0);
  expect((await news(slug).get()).get("photo")).toMatchObject({ photoId: blank.id, credit: "팬페이지 A", isDefault: false });
  expect((await db().collection("news_default_photos").doc(blank.id).get()).get("credit")).toBe(""); // 폴더 기록은 그대로(그 기사에만)
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(false);
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/02-first-photo-credit-saved.png` });

  // ④ 본문 사진 — 출처 빈칸 사진을 넣고 저장 → 빨강 → 적고 저장 → 빨강 0 · [발행] 켜짐(누르지 않는다)
  await addPhotoBy(page, 1, async (form) => {
    await form.getByTestId("body-photo-choose").click();
    const f = form.getByTestId("press-photo-folder");
    await expect(f.locator("option", { hasText: "kpop / 카리나 (1)" })).toHaveCount(1, { timeout: 30_000 });
    await f.selectOption("kpop/카리나");
    await form.getByTestId(`press-photo-pick-${blank.id}`).click();
  });
  const bodyCredit = page.getByTestId("body-photo-credit-input");
  await expect(bodyCredit).toHaveCount(1);
  await expect(bodyCredit).toHaveValue("");
  await page.getByTestId("save-article").click();
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(true);
  await expect(page.getByTestId("editor-warnings")).toContainText("확인 필요: 사진 출처 (작가 · 사이트)", { timeout: 30_000 });
  await expect(page.getByTestId("publish-article")).toBeDisabled();
  await page.getByTestId("editor-paper").screenshot({ path: `${SHOTS}/03-body-photo-blank-red.png` });
  await bodyCredit.fill("인스타 @karina");
  await expect(page.getByTestId("edit-photo").getByTestId("photo-credit")).toHaveText("사진: 인스타 @karina");
  await page.getByTestId("save-article").click();
  await expect.poll(async () => ((await bodyOf(slug)).ko ?? []).find((b) => b.type === "photo")?.photo?.credit, { timeout: 30_000 }).toBe("인스타 @karina");
  await expect.poll(async () => (await news(slug).get()).get("checkBlocked"), { timeout: 30_000 }).toBe(false);
  await expect(page.getByTestId("editor-warnings")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("editor-paper").screenshot({ path: `${SHOTS}/04-before-publish.png` });
  // 여기서 멈춘다 — [발행]은 누르지 않는다.

  // ⑤ 발행된 기사(시험이 상태만 바꾼다 · 발행 단추를 누르지 않음) — 출처를 비우면 고친 판에만 · [다시 발행]은 서버가 막는다
  await news(slug).update({ status: "published" });
  await callFn("setPressPhoto", { slug, action: "credit", credit: "" });
  const rev = await db().collection("news_revisions").doc(slug).get();
  expect(rev.get("photo")).toMatchObject({ photoId: blank.id, credit: "" });
  expect((await news(slug).get()).get("photo")).toMatchObject({ credit: "팬페이지 A" });
  expect(await callFn<{ outcome: string }>("republishArticle", { slug })).toMatchObject({ outcome: "blocked" });
  expect((await news(slug).get()).get("photo")).toMatchObject({ credit: "팬페이지 A" });

  expect(errors).toEqual([]);
});
