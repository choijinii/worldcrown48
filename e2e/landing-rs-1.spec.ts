/**
 * LANDING-RS-1 E2E — 라이징 스타(이미지 대회)가 랜딩 첫 장면 · 크림슨 빛 · 뺀 대회 없음 · [참가하기] → 이미지 대회 무대.
 *
 * playwright.landing.config.ts 의 런칭 뒤 서버(3401). 라이징 스타만 그림 대회로 심는다(실서비스와 같은 종류).
 * 글자 대비와 빛 색은 화면 픽셀로 재서 test-results-landing/precheck/rs1-*.json 에 적는다(사전 점검 표의 숫자).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { LANDING_PORTS } from "../playwright.landing.config";
import { collectConsoleErrors, db, expectNoConsoleErrors, resetEmulators, seedImageTournament, stubYouTubeImages, stubYouTubePlayer } from "./emulator/helpers";
import { seedLandingTournaments } from "./landingSeed";
import { LANDING_MATCHES } from "../lib/landing/matches";

const POST = `http://localhost:${LANDING_PORTS.post}`;
const SHOTS = path.join(__dirname, "..", "test-results-landing", "precheck");
const RISING_STAR = "wnOUAYRlSph66q9ihguH";
const BESTIE = "tuINHUkLVJOrQQCTXzmW";
const REMOVED = "OvXFybCuEUxXQZQCls9G";
mkdirSync(SHOTS, { recursive: true });

async function shot(page: Page, name: string) {
  const body = await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  await test.info().attach(name, { body, contentType: "image/png" });
}

type Rgb = [number, number, number];
/** 화면 한 구역의 픽셀 — [가장 밝은 픽셀(밝기 상위 1%), 평균]. */
async function region(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<{ bright: Rgb; dark: Rgb; mean: Rgb }> {
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const px: [number, number, number][] = [];
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      px.push([d[i], d[i + 1], d[i + 2]]);
      for (let k = 0; k < 3; k++) sum[k] += d[i + k];
    }
    const y = (p: number[]) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
    px.sort((a, b) => y(a) - y(b));
    return {
      bright: px[Math.floor(px.length * 0.99)],
      dark: px[Math.floor(px.length * 0.01)],
      mean: sum.map((v) => Math.round(v / px.length)) as [number, number, number],
    };
  }, png);
}
const lum = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
};

test.beforeEach(async ({ page }) => {
  await resetEmulators();
  await seedLandingTournaments();
  await seedImageTournament(RISING_STAR);
  await db().collection("tournaments").doc(RISING_STAR).update({ title: LANDING_MATCHES[0].title.ko, titleI18n: LANDING_MATCHES[0].title, mediaKind: "image", featured: false, e2e: true });
  await page.context().addCookies([{ name: "wc48_consent", value: `1.0.${Date.now() - 86_400_000}`, url: POST }]);
  await stubYouTubeImages(page);
  await stubYouTubePlayer(page);
});

for (const width of [1440, 390] as const) {
  const height = width === 390 ? 844 : 1000;

  test(`1번 시안 · ${width} — 첫 장면 = 라이징 스타 · 01 / 05 · 작은 그림 5장 한 줄 · 뺀 대회 없음 · [참가하기] → 이미지 대회 무대`, async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await expect(page.getByTestId("landing-title-1")).toContainText("01 / 05");
    await expect(page.getByTestId("landing-title-1")).toContainText("2027년이 가장 기대되는 K-pop 라이징 스타는 누구일까?");
    const imgs = page.getByTestId("landing-match-1").locator("img");
    expect(await imgs.evaluateAll((els) => els.map((el) => [el.getAttribute("src"), (el as HTMLImageElement).naturalWidth]))).toEqual([
      ["/landing/m6/bA.jpg", 880],
      ["/landing/m6/bB.jpg", 880],
      ["/landing/m6/fA.webp", 880],
      ["/landing/m6/fB.webp", 880],
    ]);
    const thumbs = await page.getByTestId("landing-thumbs-1").locator("> span").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().y)));
    expect(thumbs).toHaveLength(5);
    expect(new Set(thumbs).size).toBe(1);
    expect(await page.locator('a[data-testid^="landing-pick-"]').evaluateAll((els) => els.map((el) => el.getAttribute("href")))).toEqual(
      [RISING_STAR, BESTIE, "XxMGGw1EXxMyh5wXW25N", "XF9qSbsbpxibPjye3Tf8", "ELDhvFlYtUtt4KQwlKhr"].map((id) => `/arena/${id}`),
    );
    expect(await page.content()).not.toContain(REMOVED);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, `rs1-rising-${width}`);
    await page.getByTestId("landing-pick-1").click();
    await page.waitForURL(`**/arena/${RISING_STAR}**`);
    await expect(page.getByTestId("stage-name").first()).toBeVisible({ timeout: 30_000 });
    await shot(page, `rs1-arena-${width}`);
    await expectNoConsoleErrors(errors);
  });

  test(`2번 시안 · ${width} — 매치 5개가 두 번씩 · 이웃 스크린이 맞닿는다 · 뺀 대회 없음`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    await page.goto(`${POST}/?lang=ko&landing=2`);
    const ids = await page.locator('a[data-testid^="landing-screen-"]').evaluateAll((els) => els.map((el) => el.getAttribute("href")!.split("/").pop()));
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(5);
    expect(ids[0]).toBe(RISING_STAR);
    expect(ids).not.toContain(REMOVED);
    await expect(page.getByTestId("landing-screen-0").locator("img")).toHaveAttribute("src", "/landing/m6/s.jpg");
    await shot(page, `rs1-cinema-${width}`);
  });
}

for (const [width, lang] of [[1440, "ko"], [1440, "en"], [1440, "es"], [390, "ko"]] as const) {
  test(`글자 대비 · ${width} · ${lang} — 제목 · 번호 · [참가하기] · VS 뒤 바탕을 잰다`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`${POST}/?lang=${lang}&landing=1`);
    await page.getByTestId("landing-match-1").locator("img").evaluateAll((els) => Promise.all(els.map((el) => (el as HTMLImageElement).decode())));
    const boxes = await page.evaluate(() => {
      const box = (el: Element) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        const b = r.getBoundingClientRect();
        const c = getComputedStyle(el).color.match(/\d+/g)!.slice(0, 3).map(Number) as [number, number, number];
        return { clip: { x: b.x, y: b.y, width: b.width, height: b.height }, color: c };
      };
      const q = (id: string) => document.querySelector(`[data-testid="${id}"]`)!;
      const spans = q("landing-title-1").querySelectorAll("span");
      return { tag: box(spans[0]), title: box(spans[1]), vs: box(q("landing-vs-1")), pick: box(q("landing-pick-1")) };
    });
    // 글자만 지우고 그 자리의 바탕을 잰다(글자 그림자는 남기지 않는다 — 엄한 쪽). 단추는 금색 바탕을 남긴다.
    await page.addStyleTag({ content: '[data-testid="landing-title-1"],[data-testid="landing-vs-1"]{visibility:hidden!important} [data-testid="landing-pick-1"]{color:transparent!important}' });
    const out: Record<string, unknown> = {};
    for (const [k, b] of Object.entries(boxes)) {
      const r = await region(page, b.clip);
      out[k] = { color: b.color, ...r, worst: Math.min(contrast(b.color, r.bright), contrast(b.color, r.dark)), avg: contrast(b.color, r.mean) };
    }
    writeFileSync(path.join(SHOTS, `rs1-contrast-${width}-${lang}.json`), JSON.stringify(out, null, 1));
    console.log(`대비 ${width} ${lang}`, JSON.stringify(out));
    // [참가하기]는 금색 단추 위라 늘 읽힌다. 휴대폰은 제목이 장면 아래 어두운 바탕에 있다.
    expect((out.pick as { worst: number }).worst).toBeGreaterThanOrEqual(4.5);
    if (width === 390) expect((out.title as { worst: number }).worst).toBeGreaterThanOrEqual(4.5);
  });
}

test("빛 — 라이징 스타는 크림슨(붉은색) · 와인색(4·5세대)보다 붉고 밝다", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${POST}/?lang=ko&landing=1`);
  await page.mouse.move(5, 990);
  const seen: Record<string, Rgb> = {};
  for (const [i, m] of LANDING_MATCHES.entries()) {
    // 차례(data-seq)로 기다린다 — 다음 매치는 1.8초 먼저 투명하게 그려져 "보임"으로 잡히고, 그때는 앞 매치의 빛이다.
    await expect(page.getByTestId("landing-rising")).toHaveAttribute("data-seq", String(i), { timeout: 15_000 });
    await page.waitForTimeout(2500);
    const hide = await page.addStyleTag({ content: '[data-testid="landing-stage"],[data-testid^="landing-info-"]{opacity:0!important}' });
    const f = (await page.getByTestId("landing-frame").boundingBox())!;
    seen[m.glow] = (await region(page, { x: f.x + 620, y: f.y + 180, width: 200, height: 40 })).mean;
    await hide.evaluate((el) => (el as Element).remove());
  }
  writeFileSync(path.join(SHOTS, "rs1-glow.json"), JSON.stringify(seen, null, 1));
  console.log("빛", JSON.stringify(seen));
  const six = seen["var(--landing-glow-6)"];
  const wine = seen["var(--landing-glow-2)"];
  expect(six[0]).toBeGreaterThan(six[1]);
  expect(six[0]).toBeGreaterThan(six[2]);
  expect(six[0]).toBeGreaterThan(wine[0]);
});
