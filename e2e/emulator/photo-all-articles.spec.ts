/**
 * 사진 칸을 모든 기사로 (대표 2026-12-10 · NEWS-4 PR 4 ④를 먼저) — 에뮬레이터 · 바깥 사이트를 부르지 않는다.
 * 외신이 아닌 기사(개막 · 차트 · 주간 차트 · 이슈 · 사설 · 기획)에도 사진 칸이 있고, 그 사진이 지면 · 뉴스룸 · 피치에 보인다.
 *
 *   A 크리에이터 대회의 차트 기사 초안
 *     ① 편집기에 사진 칸 · 서버가 미리 고르지 않는다(사진 없음 그대로)
 *     ② [사진 고르기] → 처음 폴더 = 그 대회 분야 기본 폴더(creator/default) · 고르면 기사에 적힌다
 *     ③ [사진 고르기] → 같은 폴더의 다른 사진(NEWS-11 — [사진 바꾸기] 없앰) ④ 다른 분야 폴더(kpop/chart)로 바꿔 고르기
 *     ⑤ 출처 없이 [사진 직접 넣기] → 안내 · 출처 적고 올리면 들어감
 *     ⑥ 발행 → 지면에 그 사진 + "사진: {출처}"(KO · EN · ES)
 *   B 대회가 없는 발행된 주간 차트 기사
 *     ① [다시 발행] 꺼짐 ② [사진 고르기] → 처음 폴더 = kpop/default ③ 고르면 고친 판에만 · 지면은 사진 없음 그대로
 *     ④ [다시 발행] → 지면에 사진 + 안내 글 + 표기 + 고친 시각 ⑤ 피치 LATEST · HOT 칸 · /news 카드 그림 = 그 사진
 */
import { mkdirSync, readFileSync } from "node:fs";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Page } from "@playwright/test";
import { adminApp, collectConsoleErrors, db, dismissConsent, fixture, resetEmulators, seedImageTournament, signInAsAdmin, storageUrl, stubYouTubeImages, clickRepublish } from "./helpers";

const SHOTS = "test-results-emulator/photo-all-articles";
mkdirSync(SHOTS, { recursive: true });

const LANGS = ["ko", "en", "es"] as const;
const PHOTO = { ko: "사진:", en: "Photo:", es: "Foto:" } as const;
const NOTE = {
  ko: "이해를 돕기 위한 이미지이며, 기사와 직접 관련이 없을 수 있습니다.",
  en: "Illustrative image. It may not be directly related to this article.",
  es: "Imagen ilustrativa. Puede no estar directamente relacionada con este artículo.",
} as const;
const REVISED = { ko: /^고친 시각 \d{4}-\d\d-\d\d \d\d:\d\d KST$/, en: /^Updated \d{4}-\d\d-\d\d \d\d:\d\d KST$/, es: /^Actualizado \d{4}-\d\d-\d\d \d\d:\d\d KST$/ } as const;

const news = (slug: string) => db().collection("news").doc(slug);
const photoOf = async (slug: string) => ((await news(slug).get()).get("photo") ?? null) as { url: string; thumbUrl?: string; photoId?: string; kind?: string } | null;

const text = (title: string) => ({
  title: { ko: title, en: `${title} EN`, es: `${title} ES` },
  subhead: { ko: "", en: "", es: "" },
  body: {
    ko: [{ type: "lead", text: "새 차트가 나왔다." }, { type: "paragraph", text: "팬들이 반겼다." }],
    en: [{ type: "lead", text: "A new chart is out." }, { type: "paragraph", text: "Fans welcomed it." }],
    es: [{ type: "lead", text: "Salió una nueva lista." }, { type: "paragraph", text: "Los fans la recibieron bien." }],
  },
});

/** 검사가 끝난 우리 대회 기사 한 건(외신 아님) — 서버가 다시 검사하지 않도록 검사한 글을 지금 글과 같게 심는다. */
async function seedOurs(slug: string, o: { status: "draft" | "published"; template: string; origin: string; title: string; tournamentId: string | null; ms: number }) {
  const t = text(o.title);
  const side = (l: (typeof LANGS)[number]) => ({ title: t.title[l], subhead: t.subhead[l], body: t.body[l] });
  await news(slug).set({
    slug,
    status: o.status,
    template: o.template,
    origin: o.origin,
    tournamentId: o.tournamentId,
    ...t,
    evidence: { asOf: "", stats: [] },
    checkWarnings: [],
    checkedText: t,
    checkBlocked: false,
    proofItems: [],
    proofCheckedText: { ko: side("ko"), en: side("en"), es: side("es") },
    proofBlocked: false,
    proofStatus: "done",
    createdAt: Timestamp.fromMillis(o.ms),
    publishedAt: o.status === "published" ? Timestamp.fromMillis(o.ms) : null,
  });
}

async function seedPhoto(category: string, keyword: string, name: string, fix: string, author: string): Promise<{ id: string; url: string; thumbUrl: string }> {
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
    licenseName: "CC BY 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    sourcePageUrl: `https://photos.example.com/${name}`,
    title: name,
    source: "flickr",
  });
  return { id, url, thumbUrl };
}

let P: Record<"kDefault" | "kChart" | "c1" | "c2", { id: string; url: string; thumbUrl: string }>;

test.beforeEach(async ({ page }) => {
  await resetEmulators();
  await db().collection("categories").doc("KPOP").set({ name: { ko: "K-POP", en: "K-POP", es: "K-POP" }, status: "live", phase: 1, order: 1 });
  await db().collection("categories").doc("CREATOR").set({ name: { ko: "크리에이터", en: "Creator", es: "CREADOR" }, status: "live", phase: 1, order: 2 });
  await seedImageTournament("tCre");
  await db().collection("tournaments").doc("tCre").update({ category: "CREATOR" });
  P = {
    kDefault: await seedPhoto("kpop", "default", "k", "01.jpg", "Kim"),
    kChart: await seedPhoto("kpop", "chart", "a", "02.jpg", "Alice"),
    c1: await seedPhoto("creator", "default", "c1", "03.jpg", "Cara"),
    c2: await seedPhoto("creator", "default", "c2", "04.jpg", "Cody"),
  };
  await stubYouTubeImages(page);
});

async function openDesk(page: Page, slug: string, lang: (typeof LANGS)[number] = "ko") {
  await page.goto(`/admin/newsdesk?lang=${lang}`);
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
  await expect(page.getByTestId("press-photo-box")).toBeVisible();
  // 사진 칸이 서버에서 지금 사진을 읽은 뒤에 단추가 켜진다
  await expect(page.getByTestId("press-photo-choose")).toBeEnabled({ timeout: 30_000 });
}

const folderValues = (page: Page) =>
  page.getByTestId("press-photo-folder").locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));

test("A 크리에이터 대회의 차트 기사 초안 — 사진 칸 · 대회 분야 기본 폴더 · 바꾸기 · 다른 분야 · 직접 넣기 · 발행 지면", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261210-chart1";
  await seedOurs(slug, { status: "draft", template: "result", origin: "event_deadline", title: "크리에이터 차트 기사", tournamentId: "tCre", ms: Date.now() - 60_000 });

  // ① 사진 칸이 있다 · 서버가 미리 고르지 않는다
  await openDesk(page, slug);
  await expect(page.getByTestId("press-photo-thumb")).toHaveCount(0);
  expect(await photoOf(slug)).toBeNull();
  await expect(page.getByTestId("republish-article")).toHaveCount(0);
  await expect(page.getByTestId("rewrite-panel")).toBeVisible(); // NEWS-8 PR 2 — [다시 쓰기]는 모든 초안에(D-162)
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A1-draft-empty.png` });

  // ② [사진 고르기] → 처음 폴더 = 그 대회 분야 기본 폴더
  await page.getByTestId("press-photo-choose").click();
  const folder = page.getByTestId("press-photo-folder");
  const cells = page.getByTestId("press-photo-picker").locator("button[data-testid^='press-photo-pick-']");
  await expect(page.getByTestId("press-photo-folder-label")).toHaveText("사진 폴더");
  await expect(folder).toHaveValue("creator/default");
  expect(await folderValues(page)).toEqual(["creator/default", "kpop/default", "kpop/chart"]);
  await expect(cells).toHaveCount(2);
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A2-picker-creator-default.png` });
  await page.getByTestId(`press-photo-pick-${P.c1.id}`).click();
  await expect(page.getByTestId("press-photo-picker")).toHaveCount(0);
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", P.c1.id);
  await expect(page.getByTestId("press-photo-credit")).toHaveText("사진: Cara · CC BY 2.0");
  expect((await photoOf(slug))?.photoId).toBe(P.c1.id);

  // ③ [사진 고르기] → 같은 폴더의 다른 사진(NEWS-11 — [사진 바꾸기]는 없다)
  await expect(page.getByTestId("press-photo-change")).toHaveCount(0);
  await page.getByTestId("press-photo-choose").click();
  await page.getByTestId(`press-photo-pick-${P.c2.id}`).click();
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", P.c2.id);
  expect((await photoOf(slug))?.photoId).toBe(P.c2.id);

  // ④ 다른 분야 폴더로 바꿔 고르기
  await page.getByTestId("press-photo-choose").click();
  await expect(folder).toHaveValue("creator/default");
  await folder.selectOption("kpop/chart");
  await expect(cells).toHaveCount(1);
  await page.getByTestId(`press-photo-pick-${P.kChart.id}`).click();
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", P.kChart.id);
  expect((await photoOf(slug))?.photoId).toBe(P.kChart.id);

  // ⑤ 출처 없이 [사진 직접 넣기] → 안내 · 출처를 적고 올리면 들어간다
  await page.getByTestId("press-photo-upload").click();
  await expect(page.getByTestId("press-photo-credit-error")).toHaveText("사진 출처를 적어 주세요.");
  expect((await photoOf(slug))?.photoId).toBe(P.kChart.id);
  await page.getByTestId("press-photo-credit-input").fill("홍길동 · example.com");
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("press-photo-upload").click();
  await (await chooser).setFiles(fixture("05.jpg"));
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", "upload", { timeout: 60_000 });
  await expect(page.getByTestId("press-photo-credit")).toHaveText("사진: 홍길동 · example.com");
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/A5-uploaded.png` });
  const up = (await photoOf(slug))!;
  expect(up.kind).toBe("upload");

  // ⑥ 발행 → 사진이 그대로 남아 지면에 보인다(사진 칸은 글의 검사 · 발행 흐름을 건드리지 않는다)
  await expect(page.getByTestId("publish-article")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("publish-article").click();
  await expect.poll(async () => (await news(slug).get()).get("status"), { timeout: 20_000 }).toBe("published");
  expect((await photoOf(slug))?.url).toBe(up.url);
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  for (const lang of LANGS) {
    await page.goto(`/news/${slug}?lang=${lang}`);
    await dismissConsent(page);
    await expect(page.getByTestId("article-photo").locator("img")).toHaveAttribute("src", up.url, { timeout: 30_000 });
    await expect(page.getByTestId("photo-credit")).toHaveText(`${PHOTO[lang]} 홍길동 · example.com`);
    await expect(page.getByTestId("photo-note")).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/A6-article-${lang}.png`, clip: { x: 0, y: 0, width: 1440, height: 900 } });
  }
  expect((await page.request.get(up.url)).status()).toBe(200);
  expect(errors).toEqual([]);
});

test("B 대회가 없는 발행된 주간 차트 기사 — kpop/default · 고친 판 · [다시 발행] · 지면 · 피치 LATEST · HOT · /news", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectConsoleErrors(page);
  const slug = "20261210-week01";
  const other = "20261210-week02";
  const now = Date.now();
  await seedOurs(slug, { status: "published", template: "weekly", origin: "cron_weekly", title: "사진을 넣을 주간 기사", tournamentId: null, ms: now - 120_000 });
  await seedOurs(other, { status: "published", template: "weekly", origin: "cron_weekly", title: "사진 없는 주간 기사", tournamentId: null, ms: now - 60_000 });
  await db().collection("news_views").doc(slug).set({ total: 30 });
  await db().collection("news_views").doc(other).set({ total: 10 });

  // ① 고친 판이 없으니 [다시 발행]은 꺼짐
  await openDesk(page, slug);
  await expect(page.getByTestId("press-photo-thumb")).toHaveCount(0);
  await expect(page.getByTestId("republish-article")).toBeDisabled();

  // ② [사진 고르기] → 분야를 모르니 kpop/default
  await page.getByTestId("press-photo-choose").click();
  await expect(page.getByTestId("press-photo-folder")).toHaveValue("kpop/default");
  expect(await folderValues(page)).toEqual(["kpop/default", "kpop/chart", "creator/default"]);
  await page.getByTestId("press-photo-box").screenshot({ path: `${SHOTS}/B2-picker-kpop-default.png` });

  // ③ 고르면 고친 판에만 적힌다 — 지면은 사진 없음 그대로
  await page.getByTestId(`press-photo-pick-${P.kDefault.id}`).click();
  await expect(page.getByTestId("press-photo-thumb")).toHaveAttribute("data-photo-id", P.kDefault.id);
  await expect(page.getByTestId("republish-article")).toBeEnabled();
  expect(await photoOf(slug)).toBeNull();
  expect((await db().collection("news_revisions").doc(slug).get()).get("photo.photoId")).toBe(P.kDefault.id);
  const reader = await page.context().newPage();
  await reader.goto(`/news/${slug}?lang=ko`);
  await expect(reader.getByTestId("ai-report")).toBeVisible({ timeout: 30_000 });
  await expect(reader.getByTestId("article-photo")).toHaveCount(0);
  await reader.close();

  // ④ [다시 발행] → 지면에 사진 + 안내 글 + 표기 + 고친 시각
  await clickRepublish(page);
  await expect.poll(async () => (await photoOf(slug))?.photoId, { timeout: 20_000 }).toBe(P.kDefault.id);
  await expect(page.getByTestId("republish-article")).toBeDisabled();
  expect((await news(slug).get()).get("status")).toBe("published");
  for (const lang of LANGS) {
    await page.goto(`/news/${slug}?lang=${lang}`);
    await dismissConsent(page);
    await expect(page.getByTestId("article-photo").locator("img")).toHaveAttribute("src", P.kDefault.url, { timeout: 30_000 });
    await expect(page.getByTestId("photo-note")).toHaveText(NOTE[lang]);
    await expect(page.getByTestId("photo-credit")).toHaveText(`${PHOTO[lang]} Kim · CC BY 2.0`);
    await expect(page.getByTestId("revised-at")).toHaveText(REVISED[lang]);
    await page.screenshot({ path: `${SHOTS}/B4-article-${lang}.png`, clip: { x: 0, y: 0, width: 1440, height: 900 } });
  }

  // ⑤ 피치 LATEST · HOT 칸 — 카드 그림 = 기사 사진(작은 사본)
  await page.goto("/pitch?lang=ko");
  for (const col of ["latest", "hot"] as const) {
    const card = page.getByTestId(`pitch-news-col-${col}`).locator(`[data-slug="${slug}"]`);
    await expect(card, col).toBeVisible({ timeout: 30_000 });
    await expect(card.locator("img"), col).toHaveAttribute("src", P.kDefault.thumbUrl);
    // 사진이 없는 기사 카드에는 그 사진이 없다(왕관 마크 그대로)
    await expect(page.getByTestId(`pitch-news-col-${col}`).locator(`[data-slug="${other}"]`), col).toBeVisible();
    await expect(page.getByTestId(`pitch-news-col-${col}`).locator(`[data-slug="${other}"] img[src="${P.kDefault.thumbUrl}"]`), col).toHaveCount(0);
  }
  await page.getByTestId("pitch-newsroom").screenshot({ path: `${SHOTS}/B5-pitch-latest-hot.png` });

  // /news — 그 기사 카드(히어로든 목록이든) 그림 = 기사 사진
  await page.goto("/news?lang=ko");
  const thumb = page.locator(`[data-slug="${slug}"] [data-thumb]`).first();
  await expect(thumb).toHaveAttribute("data-thumb", "photo", { timeout: 30_000 });
  await expect(thumb.locator("img")).toHaveAttribute("src", P.kDefault.thumbUrl);
  await page.screenshot({ path: `${SHOTS}/B5-newsroom.png`, fullPage: true });
  expect(errors).toEqual([]);
});
