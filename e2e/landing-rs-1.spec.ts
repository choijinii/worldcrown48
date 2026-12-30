/**
 * LANDING-RS-1 E2E — 라이징 스타(이미지 대회)가 랜딩 첫 장면 · 크림슨 빛 · 뺀 대회 없음 · [참가하기] → 이미지 대회 무대.
 *
 * 추가 지시 1(대표 2026-12-30 · 원장 D-188): [참가하기] 아랫변 = 작은 그림 줄 아랫변 · 영화관 스크린 사이 20px · 매치 2개일 때.
 *
 * playwright.landing.config.ts 의 런칭 뒤 서버(3401). 라이징 스타만 그림 대회로 심는다(실서비스와 같은 종류).
 * 글자 대비와 빛 색은 화면 픽셀로 재서 test-results-landing/precheck/rs1-* 에 적는다(사전 점검 표의 숫자).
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

  test(`2번 시안 · ${width} — 매치 5개가 두 번씩 · 이웃 스크린 사이 20px(휴대폰은 같은 비율) · 뺀 대회 없음`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    await page.goto(`${POST}/?lang=ko&landing=2`);
    const ids = await page.locator('a[data-testid^="landing-screen-"]').evaluateAll((els) => els.map((el) => el.getAttribute("href")!.split("/").pop()));
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(5);
    expect(ids[0]).toBe(RISING_STAR);
    expect(ids).not.toContain(REMOVED);
    await expect(page.getByTestId("landing-screen-0").locator("img")).toHaveAttribute("src", "/landing/m6/s.jpg");
    const [c, r, l] = await Promise.all([0, 1, 9].map(async (i) => (await page.getByTestId(`landing-screen-${i}`).boundingBox())!));
    const want = 20 * (c.width / 580); // 390 폭은 장면을 통째로 줄인다 — 약 12px
    expect(Math.abs(r.x - (c.x + c.width) - want)).toBeLessThanOrEqual(1);
    expect(Math.abs(c.x - (l.x + l.width) - want)).toBeLessThanOrEqual(1);
    console.log(`틈 ${width}`, (r.x - (c.x + c.width)).toFixed(1), (c.x - (l.x + l.width)).toFixed(1));
    await shot(page, `rs1-cinema-${width}`);
  });
}

/** 움직임 줄이기 화면에서 매치 k 를 멈춘 모습으로 보인다(기본은 1번만 보인다). */
const showMatch = (k: number) => `
  [data-testid^="landing-match-"],[data-testid^="landing-info-"]{visibility:hidden!important}
  [data-testid="landing-match-${k}"]{display:block!important;visibility:visible!important}
  [data-testid="landing-info-${k}"]{visibility:visible!important}
  [data-testid="landing-match-${k}"] *,[data-testid="landing-info-${k}"] *{opacity:1}`;

for (const [width, lang] of [[1440, "ko"], [1440, "en"], [1440, "es"], [390, "ko"]] as const) {
  test(`자리 · 대비 · ${width} · ${lang} — 다섯 매치 모두 버튼 아랫변 = 작은 그림 줄 아랫변 · 눌리는 자리 · 제목 대비를 잰다`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 1000 });
    const rows: string[] = [];
    for (const m of LANDING_MATCHES) {
      const k = m.order;
      await page.goto(`${POST}/?lang=${lang}&landing=1`);
      await page.addStyleTag({ content: showMatch(k) });
      await page.getByTestId(`landing-match-${k}`).locator("img").evaluateAll((els) => Promise.all(els.map((el) => (el as HTMLImageElement).decode())));
      const g = await page.evaluate((k) => {
        const q = (id: string) => document.querySelector(`[data-testid="${id}-${k}"]`)!;
        const text = (el: Element) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          const b = r.getBoundingClientRect();
          const color = getComputedStyle(el).color.match(/\d+/g)!.slice(0, 3).map(Number) as [number, number, number];
          return { clip: { x: b.x, y: b.y, width: b.width, height: b.height }, color };
        };
        const spans = q("landing-title").querySelectorAll("span");
        const p = q("landing-pick").getBoundingClientRect();
        const t = q("landing-title").getBoundingClientRect();
        const v = q("landing-vs").getBoundingClientRect();
        const th = Array.from(q("landing-thumbs").children).map((el) => el.getBoundingClientRect().bottom);
        const pts = [[4, 4], [p.width - 4, 4], [4, p.height - 4], [p.width - 4, p.height - 4], [p.width / 2, p.height / 2]];
        return {
          tag: text(spans[0]), title: text(spans[1]), pick: text(q("landing-pick")),
          pickTop: p.top, pickBottom: p.bottom, titleTop: t.top, titleBottom: t.bottom, vsBottom: v.bottom, thumbBottoms: th,
          lines: Math.round(spans[1].getBoundingClientRect().height / parseFloat(getComputedStyle(spans[1]).lineHeight)),
          hit: pts.every(([x, y]) => document.elementFromPoint(p.left + x, p.top + y)?.closest("a") === q("landing-pick")),
        };
      }, k);
      if (width === 1440) {
        for (const b of g.thumbBottoms) expect(Math.abs(g.pickBottom - b), `매치 ${k} 아랫변`).toBeLessThanOrEqual(1);
        expect(Math.abs(g.pickTop - g.titleBottom - 69), `매치 ${k} 제목 ↔ 버튼`).toBeLessThanOrEqual(1);
        expect(g.titleTop, `매치 ${k} 제목이 VS 아래`).toBeGreaterThanOrEqual(g.vsBottom);
        // 버튼 네 귀퉁이와 가운데가 모두 버튼으로 눌린다(작은 그림에 가려지지 않는다).
        expect(g.hit, `매치 ${k} 눌림`).toBe(true);
      }
      await shot(page, `rs1-place-${width}-${lang}-${k}`);
      // 글자 색만 지우고(그림자는 남긴다 — 눈에 보이는 바탕) 그 자리를 잰다.
      await page.addStyleTag({ content: '[data-testid^="landing-title-"] span,[data-testid^="landing-pick-"]{color:transparent!important}' });
      const v: Record<string, string> = {};
      for (const key of ["tag", "title", "pick"] as const) {
        const r = await region(page, g[key].clip);
        v[key] = `평균 ${contrast(g[key].color, r.mean)} · 가장 밝은 곳 ${contrast(g[key].color, r.bright)}`;
        if (key === "pick" || width === 390) expect(contrast(g[key].color, r.mean), `매치 ${k} ${key}`).toBeGreaterThanOrEqual(4.5);
      }
      rows.push(`${k}번(${g.lines}줄) | 번호 ${v.tag} | 제목 ${v.title} | 버튼 ${v.pick}`);
    }
    writeFileSync(path.join(SHOTS, `rs1-contrast-${width}-${lang}.txt`), rows.join("\n") + "\n");
    for (const r of rows) console.log(`대비 ${width} ${lang} ${r}`);
  });
}

for (const width of [1440, 390] as const) {
  test(`12/31 마감 뒤 매치 2개 · ${width} — 두 시안 모두 모양이 깨지지 않는다`, async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await seedLandingTournaments({ closedOrders: [3, 4, 5] });
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${POST}/?lang=ko&landing=1`);
    await expect(page.getByTestId("landing-title-1")).toContainText("01 / 02");
    await expect(page.getByTestId("landing-thumbs-1").locator("img")).toHaveCount(2);
    if (width === 1440) {
      const p = (await page.getByTestId("landing-pick-1").boundingBox())!;
      const th = (await page.getByTestId("landing-thumbs-1").locator("> span").first().boundingBox())!;
      expect(Math.abs(p.y + p.height - (th.y + th.height))).toBeLessThanOrEqual(1);
    }
    await shot(page, `rs1-two-rising-${width}`);
    await page.goto(`${POST}/?lang=ko&landing=2`);
    await expect(page.locator('a[data-testid^="landing-screen-"]')).toHaveCount(4);
    const [c, r, l] = await Promise.all([0, 1, 3].map(async (i) => (await page.getByTestId(`landing-screen-${i}`).boundingBox())!));
    const want = 20 * (c.width / 580);
    expect(Math.abs(r.x - (c.x + c.width) - want)).toBeLessThanOrEqual(1);
    expect(Math.abs(c.x - (l.x + l.width) - want)).toBeLessThanOrEqual(1);
    await shot(page, `rs1-two-cinema-${width}`);
    // 커서(컴퓨터)로 한 바퀴(4칸) 넘게 돌아도 멈추지 않는다.
    if (width === 1440) {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(`${POST}/?lang=ko&landing=2`);
      const root = page.getByTestId("landing-cinema");
      await expect(root).toHaveAttribute("data-ready", "true");
      const box = (await root.boundingBox())!;
      await page.mouse.move(box.x + box.width * 0.99, box.y + box.height * 0.9, { steps: 4 });
      await expect.poll(async () => Number(await root.getAttribute("data-offset")), { timeout: 15_000 }).toBeGreaterThan(4.4);
      await shot(page, "rs1-two-cinema-1440-spun");
    }
    await expectNoConsoleErrors(errors);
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
