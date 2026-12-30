/**
 * SLOGAN-1 (쪽지 D-185 · 대표 확정 2026-12-29) — 랜딩 페이지 /?lang=ko|en|es 를 미리보기 주소에서 열어
 * 큰 제목 · 탭 제목(document.title) · meta description · og · twitter 미리보기 글을 확인하고 1440 · 390 폭을 찍는다.
 * 글자 정본 = lib/landing/slogan.ts (유닛 slogan.test.ts 가 대표 확정본과 맞댄다).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type ConsoleMessage } from "@playwright/test";
import { META_DESCRIPTION, SLOGAN, TAB_TITLE } from "../lib/landing/slogan";

const OUT = "outputs/slogan-1-evidence";
const OLD = [/crown what you love/i, /who rules the world/i, /48 entries, one crown/i, /엔트리 48개, 왕관은 하나/];
const IGNORED_CONSOLE = [
  /Failed to load resource/i,
  /GSI_LOGGER/i,
  /\bFedCM\b/i,
  /identitytoolkit/i,
  /status of (401|403|429)/i,
  /Could not reach Cloud Firestore backend/i,
  /Failed to fetch RSC payload/i,
];

mkdirSync(OUT, { recursive: true });

for (const width of [1440, 390] as const) {
  for (const lang of ["ko", "en", "es"] as const) {
    test(`/?lang=${lang} · ${width} — 큰 제목 · 탭 제목 · 미리보기 글 = 구호`, async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (m: ConsoleMessage) => {
        if (m.type() === "error" && !IGNORED_CONSOLE.some((re) => re.test(m.text()))) errors.push(m.text());
      });
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      await page.goto(`/?lang=${lang}`);

      // 큰 제목 — GLOBAL FAN ARENA 아래 줄
      const tagline = page.getByText(SLOGAN[lang], { exact: true });
      await expect(tagline).toBeVisible();
      await expect(page.getByText("GLOBAL FAN ARENA", { exact: true })).toBeVisible();

      // 탭 제목 · meta
      await expect(page).toHaveTitle(TAB_TITLE[lang]);
      const head = await page.evaluate(() => {
        const meta = (sel: string) => document.querySelector(sel)?.getAttribute("content") ?? null;
        return {
          title: document.title,
          description: meta('meta[name="description"]'),
          ogTitle: meta('meta[property="og:title"]'),
          twitterTitle: meta('meta[name="twitter:title"]'),
          ogDescription: meta('meta[property="og:description"]'),
          twitterDescription: meta('meta[name="twitter:description"]'),
        };
      });
      expect(head.description).toBe(META_DESCRIPTION[lang]);
      // SLOGAN-1b — 탭 제목 · og:title · twitter:title 모두 구호 그대로
      expect(head.title).toBe(SLOGAN[lang]);
      expect(head.ogTitle).toBe(SLOGAN[lang]);
      expect(head.twitterTitle).toBe(SLOGAN[lang]);
      expect(head.ogDescription).toBe(META_DESCRIPTION[lang]);
      expect(head.twitterDescription).toBe(META_DESCRIPTION[lang]);

      // 옛 구호가 화면 · 머리 어디에도 없다
      const html = await page.content();
      for (const re of OLD) expect(html).not.toMatch(re);

      // 이름(월드크라운48 · WorldCrown48)이 두 줄로 쪼개지지 않는다 — 390 폭 한국어에서 "월드 / 크라운48!" 로 끊겼었다
      const nameLines = await tagline.evaluate((el) => {
        const text = el.textContent ?? "";
        const name = text.includes("월드크라운48") ? "월드크라운48!" : "WorldCrown48!";
        const node = el.firstChild as Text;
        const start = text.indexOf(name);
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, start + name.length);
        return new Set(Array.from(range.getClientRects()).map((r) => Math.round(r.top))).size;
      });
      expect(nameLines).toBe(1);

      // 가로 넘침 없음(새 구호가 길어져도 줄이 넘치지 않는다)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);

      await tagline.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${OUT}/landing-${lang}-${width}.png` });
      await page.screenshot({ path: `${OUT}/landing-${lang}-${width}-full.png`, fullPage: true });
      writeFileSync(`${OUT}/head-${lang}-${width}.json`, JSON.stringify(head, null, 2) + "\n");
      expect(errors).toEqual([]);
    });
  }
}

test("?lang= 없이 열면 탭 제목 · 미리보기는 영어 구호", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(TAB_TITLE.en);
  const d = await page.locator('meta[name="description"]').getAttribute("content");
  expect(d).toBe(META_DESCRIPTION.en);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", SLOGAN.en);
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute("content", SLOGAN.en);
});
