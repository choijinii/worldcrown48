/**
 * NEWS-9 E2E — 세로 사진 옆으로 글 흐르기 · "사진 자리"(지시서 §7 사전 점검 표 · 1440 · 390).
 *
 *   ① 세로 사진 초안 → 고르지 않아도 오른쪽 · 부제와 글이 왼쪽 · 그림 · 띠는 사진 아래 → [왼쪽] → [가운데] (편집기 · 좌표)
 *   ② 가로 사진 초안 → 고르지 않으면 가운데 · [왼쪽]을 고르면 옆
 *   ③ 발행된 세로 사진 기사 페이지 — 세 언어 같은 자리 · 글 상자와 사진 상자 안 겹침 · 출처 글자는 사진 바로 아래 · 배너 자리 사진 아래
 *   ④ 발행된 기사에서 자리 바꿈 → 고친 판 · [다시 발행] 전까지 지면 그대로(에뮬레이터에서만 [다시 발행])
 *   ⑤ 옛 가로 사진 기사(폭 · 높이 없음) · 사진 없는 기사 = 지금 모양(부제 → 사진)
 * 실서비스에서는 아무것도 누르지 않는다. 사진은 에뮬레이터 Storage 의 시험 그림.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Timestamp } from "firebase-admin/firestore";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { adminApp, clickRepublish, db, dismissConsent, resetEmulators, seedCategories, signInAsAdmin, storageUrl } from "./helpers";

const SHOTS = "outputs/news-9-evidence";
mkdirSync(SHOTS, { recursive: true });

const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
] as const;

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

const news = (slug: string) => db().collection("news").doc(slug);
type L = "ko" | "en" | "es";
const LONG = {
  ko: "팬 812명이 모였습니다. 1위와 2위의 차이는 172점입니다. 이번 주에도 선택이 이어졌습니다. 다음 주 발표를 기다립니다. ",
  en: "812 fans gathered. The gap between first and second is 172 points. Picks kept coming this week. ",
  es: "Se reunieron 812 fans. La diferencia entre el primero y el segundo es de 172 puntos. ",
};
const FIG = { type: "infographic", chart: "bar", title: "점수", items: [{ label: "가수 A", value: 812, highlight: true }, { label: "가수 B", value: 640 }] };
const BAND = { type: "hero", kicker: "CHART", title: "가수 A 1위", subtitle: "12월 둘째 주" };
const seq = (l: L) => [
  { type: "lead", text: LONG[l] },
  { type: "paragraph", text: LONG[l].repeat(2) },
  { ...FIG },
  { type: "paragraph", text: LONG[l] },
  { ...BAND },
  { type: "closer", text: LONG[l] },
];
const BODY = { ko: seq("ko"), en: seq("en"), es: seq("es") };
const SUB = { ko: "12월 둘째 주 차트", en: "Second week of December", es: "Segunda semana de diciembre" };

async function upload(name: "portrait" | "landscape"): Promise<string> {
  const path = `news-photos/articles/n9/${name}.jpg`;
  await adminApp().storage().bucket().file(path).save(readFileSync(join(__dirname, "..", "fixtures", "news9", `${name}.jpg`)), { contentType: "image/jpeg" });
  return storageUrl(path);
}

async function seed(slug: string, opts: { status: "draft" | "published"; photo: Record<string, unknown> | null }): Promise<void> {
  const text = { title: { ko: `기사 ${slug}`, en: `Article ${slug}`, es: `Artículo ${slug}` }, subhead: SUB, body: BODY };
  await news(slug).set({
    slug,
    status: opts.status,
    template: "result",
    origin: "event_deadline",
    sources: [],
    rewriteCount: 0,
    evidence: { asOf: "2026-12-15 09:00 KST", stats: [{ label: "엔트리", value: "48" }] },
    checkWarnings: [],
    checkBlocked: false,
    proofItems: [],
    proofBlocked: false,
    proofStatus: "done",
    publishedAt: opts.status === "published" ? Timestamp.fromMillis(Date.now() - 60_000) : null,
    createdAt: Timestamp.fromMillis(Date.now()),
    ...text,
    checkedText: text,
    ...(opts.photo ? { photo: opts.photo } : {}),
  });
}

const uploaded = (url: string, size: { width: number; height: number } | null, extra: Record<string, unknown> = {}) => ({
  url,
  author: "",
  licenseName: "",
  licenseUrl: "",
  sourcePageUrl: "",
  isDefault: false,
  kind: "upload",
  thumbUrl: url,
  credit: "대표 사진",
  ...(size ?? {}),
  ...extra,
});

async function openDesk(page: Page, slug: string): Promise<void> {
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.getByRole("button", { name: /Reject non-essential/ }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(page.getByTestId("draft-queue-row").first()).toBeVisible({ timeout: 30_000 });
  await page.locator(`[data-testid="draft-queue-row"][data-slug="${slug}"] [data-testid="draft-queue-item"]`).click();
  await expect(page.getByText(`편집기 · ${slug}`)).toBeVisible();
  await expect(page.getByTestId("press-photo-thumb")).toBeVisible({ timeout: 20_000 });
}

type Box = { x: number; y: number; width: number; height: number };
async function box(l: Locator): Promise<Box> {
  const b = await l.boundingBox();
  if (!b) throw new Error("no box");
  return b;
}
/** 글 문단의 줄 상자(글자가 실제로 놓인 자리) — 사진 옆 문단은 상자가 아니라 줄이 좁아진다. */
async function lineBoxes(l: Locator): Promise<Box[]> {
  return l.evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    return Array.from(r.getClientRects()).map((x) => ({ x: x.x, y: x.y, width: x.width, height: x.height }));
  });
}
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
/** a 가 b 의 오른쪽(가로로 나란히 · 세로로 겹치는 구간이 있음). */
const rightOf = (a: Box, b: Box) => a.x >= b.x + b.width - 1 && a.y < b.y + b.height && b.y < a.y + a.height;

/** 편집기 — 사진 칸과 그 옆 글 칸들의 자리. */
async function editorLayout(page: Page) {
  const photo = await box(page.getByTestId("press-photo-thumb"));
  const photoBox = await box(page.getByTestId("press-photo-box"));
  const sub = await box(page.getByTestId("edit-subhead"));
  const lead = await box(page.locator('[data-block-type="lead"] [data-testid="edit-block-text"]'));
  const fig = await box(page.locator('[data-block-type="infographic"]').first());
  return { photo, photoBox, sub, lead, fig };
}

for (const vp of VIEWPORTS) {
  const wide = vp.name === "1440";

  test(`① 세로 사진 초안 — 고르지 않아도 오른쪽 · [왼쪽] · [가운데] (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const slug = `20261215-n9p${vp.name.slice(0, 3)}`;
    await seed(slug, { status: "draft", photo: uploaded(await upload("portrait"), { width: 600, height: 900 }) });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);

    const pbox = page.getByTestId("press-photo-box");
    await expect(pbox).toHaveAttribute("data-placement", "right");
    await expect(page.getByTestId("photo-place-right")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("photo-place")).toContainText("사진 자리");
    for (const [k, v] of [["left", "왼쪽"], ["right", "오른쪽"], ["center", "가운데"]] as const) await expect(page.getByTestId(`photo-place-${k}`)).toHaveText(v);

    let L = await editorLayout(page);
    if (wide) {
      // 사진 오른쪽 · 부제와 리드는 왼쪽에 나란히 · 겹침 없음 · 인포그래픽은 사진 칸 아래에서
      expect(rightOf(L.photoBox, L.sub)).toBe(true);
      expect(rightOf(L.photoBox, L.lead)).toBe(true);
      expect(overlaps(L.photoBox, L.sub) || overlaps(L.photoBox, L.lead)).toBe(false);
      expect(L.fig.y).toBeGreaterThanOrEqual(L.photoBox.y + L.photoBox.height - 1);
    } else {
      // 좁은 폭 — 사진 위 · 글 아래
      expect(L.sub.y).toBeGreaterThanOrEqual(L.photoBox.y + L.photoBox.height - 1);
    }
    await page.screenshot({ path: `${SHOTS}/editor-portrait-right-${vp.name}.png`, fullPage: true });

    // [왼쪽] → 사진 왼쪽 · 글 오른쪽 · 서버에 고른 자리
    await page.getByTestId("photo-place-left").click();
    await expect(pbox).toHaveAttribute("data-placement", "left");
    await expect.poll(async () => ((await news(slug).get()).data()?.photo as { placement?: string })?.placement).toBe("left");
    L = await editorLayout(page);
    if (wide) {
      expect(rightOf(L.sub, L.photoBox)).toBe(true);
      expect(rightOf(L.lead, L.photoBox)).toBe(true);
      expect(overlaps(L.photoBox, L.lead)).toBe(false);
    }
    await page.screenshot({ path: `${SHOTS}/editor-portrait-left-${vp.name}.png`, fullPage: true });

    // [가운데] → 지금 모양(부제 → 사진 · 지면 폭)
    await page.getByTestId("photo-place-center").click();
    await expect(pbox).toHaveAttribute("data-placement", "center");
    L = await editorLayout(page);
    expect(L.photoBox.y).toBeGreaterThanOrEqual(L.sub.y + L.sub.height - 1);
    await page.screenshot({ path: `${SHOTS}/editor-portrait-center-${vp.name}.png`, fullPage: true });
  });

  test(`② 가로 사진 초안 — 고르지 않으면 가운데 · [왼쪽]을 고르면 옆 (${vp.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    const slug = `20261215-n9l${vp.name.slice(0, 3)}`;
    await seed(slug, { status: "draft", photo: uploaded(await upload("landscape"), { width: 1600, height: 900 }) });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    const pbox = page.getByTestId("press-photo-box");
    await expect(pbox).toHaveAttribute("data-placement", "center");
    await expect(page.getByTestId("photo-place-center")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("photo-place-left").click();
    await expect(pbox).toHaveAttribute("data-placement", "left");
    if (wide) {
      const L = await editorLayout(page);
      expect(rightOf(L.lead, L.photoBox)).toBe(true);
    }
    await page.screenshot({ path: `${SHOTS}/editor-landscape-left-${vp.name}.png`, fullPage: true });
  });

  for (const lang of ["ko", "en", "es"] as const) {
    test(`③ 발행된 세로 사진 기사 페이지 — 오른쪽 · 글 옆 · 출처 아래 · 그림 · 배너 사진 아래 (${lang} · ${vp.name})`, async ({ page }) => {
      test.setTimeout(120_000);
      const slug = `20261215-n9v${vp.name.slice(0, 3)}`;
      await seed(slug, { status: "published", photo: uploaded(await upload("portrait"), { width: 600, height: 900 }) });
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`/news/${slug}?lang=${lang}`);
      await dismissConsent(page);
      await page.getByRole("button", { name: /Reject non-essential/ }).click({ timeout: 3000 }).catch(() => undefined);
      const fig = page.getByTestId("article-photo");
      await expect(fig).toHaveAttribute("data-placement", "right");
      await expect(fig.locator("img")).toHaveJSProperty("complete", true);
      const card = page.getByTestId("article-card");
      const f = await box(fig);
      const subLines = await lineBoxes(card.locator("p").filter({ hasText: SUB[lang] }));
      const leadLines = await lineBoxes(card.locator("p").filter({ hasText: LONG[lang].trim().slice(0, 12) }).first());
      const sub = subLines[0];
      const lead = leadLines[0];
      const credit = await box(page.getByTestId("photo-credit"));
      const img = await box(fig.locator("img"));
      expect(credit.y).toBeGreaterThanOrEqual(img.y + img.height - 1); // 출처 글자는 사진 바로 아래
      expect(credit.y - (img.y + img.height)).toBeLessThan(40);
      const infographic = await box(card.locator("svg, [data-testid^='infographic']").first());
      if (wide) {
        expect(rightOf(f, sub)).toBe(true);
        expect(rightOf(f, lead)).toBe(true);
        expect(f.width / (await box(card)).width).toBeGreaterThan(0.3);
        expect(f.width / (await box(card)).width).toBeLessThan(0.45);
        expect(infographic.y).toBeGreaterThanOrEqual(f.y + f.height - 1);
      } else {
        expect(sub.y).toBeGreaterThanOrEqual(f.y + f.height - 1);
      }
      // 글 줄(부제 · 리드의 모든 줄)과 사진 상자는 겹치지 않는다
      for (const ln of [...subLines, ...leadLines]) expect(overlaps(f, ln)).toBe(false);
      // 배너 자리(있으면)도 사진 아래에서
      const banner = page.locator('[data-slot="newsroom-article"], [data-testid="banner-slot"]').first();
      if ((await banner.count()) > 0 && (await banner.isVisible())) expect((await box(banner)).y).toBeGreaterThanOrEqual(f.y + f.height - 1);
      await page.screenshot({ path: `${SHOTS}/page-portrait-${lang}-${vp.name}.png`, fullPage: true });
    });
  }

  test(`④ 발행된 기사 자리 바꿈 → 고친 판 · [다시 발행] 전까지 지면 그대로 (${vp.name})`, async ({ page, browser }) => {
    test.setTimeout(180_000);
    const slug = `20261215-n9r${vp.name.slice(0, 3)}`;
    await seed(slug, { status: "published", photo: uploaded(await upload("portrait"), { width: 600, height: 900 }) });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openDesk(page, slug);
    await page.getByTestId("photo-place-left").click();
    await expect(page.getByTestId("press-photo-box")).toHaveAttribute("data-placement", "left");
    await expect(page.getByTestId("press-photo-box")).toHaveAttribute("data-pending", "1");
    expect(((await news(slug).get()).data()?.photo as { placement?: string }).placement).toBeUndefined();
    const reader = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    await reader.goto(`/news/${slug}?lang=ko`);
    await expect(reader.getByTestId("article-photo")).toHaveAttribute("data-placement", "right");
    // 에뮬레이터에서만 [다시 발행]
    await clickRepublish(page);
    await expect.poll(async () => ((await news(slug).get()).data()?.photo as { placement?: string })?.placement).toBe("left");
    await reader.reload();
    await expect(reader.getByTestId("article-photo")).toHaveAttribute("data-placement", "left");
    await reader.screenshot({ path: `${SHOTS}/page-republished-left-${vp.name}.png`, fullPage: true });
    await reader.close();
  });

  test(`⑤ 옛 가로 사진 기사(폭 · 높이 없음) · 사진 없는 기사 = 지금 모양 (${vp.name})`, async ({ page }) => {
    test.setTimeout(120_000);
    const old = `20261215-n9o${vp.name.slice(0, 3)}`;
    const none = `20261215-n9n${vp.name.slice(0, 3)}`;
    await seed(old, { status: "published", photo: uploaded(await upload("landscape"), null) });
    await seed(none, { status: "published", photo: null });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto(`/news/${old}?lang=ko`);
    await dismissConsent(page);
    const fig = page.getByTestId("article-photo");
    await expect(fig.locator("img")).toHaveJSProperty("complete", true);
    await expect(fig).toHaveAttribute("data-placement", "center");
    const card = page.getByTestId("article-card");
    const sub = await box(card.locator("p").filter({ hasText: SUB.ko }));
    expect((await box(fig)).y).toBeGreaterThanOrEqual(sub.y + sub.height - 1);
    await expect(card).not.toHaveClass(/cardSide/);
    await page.screenshot({ path: `${SHOTS}/page-old-landscape-${vp.name}.png`, fullPage: true });
    await page.goto(`/news/${none}?lang=ko`);
    await expect(page.getByTestId("article-card")).toBeVisible();
    await expect(page.getByTestId("article-photo")).toHaveCount(0);
    await expect(page.getByTestId("article-card")).not.toHaveClass(/cardSide/);
  });

  test(`⑤-2 옛 세로 사진 기사(폭 · 높이 없음) — 지면이 사진을 읽은 뒤 오른쪽 (${vp.name})`, async ({ page }) => {
    test.setTimeout(120_000);
    const slug = `20261215-n9m${vp.name.slice(0, 3)}`;
    await seed(slug, { status: "published", photo: uploaded(await upload("portrait"), null) });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto(`/news/${slug}?lang=ko`);
    await expect(page.getByTestId("article-photo")).toHaveAttribute("data-placement", "right");
  });
}
