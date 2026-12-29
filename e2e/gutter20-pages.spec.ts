/**
 * D-84 (2026-11-06 대표) — 공개 페이지 좌우 여백은 모든 폭에서 20px 하나(매치 무대 제외).
 *
 * 여섯 페이지(피치 · 아레나 홈 · Record Room · Locker Room · 사전등록 · 뉴스 목록·기사) × 390 · 768 · 1024 · 1440.
 * 잰 것 = 첫 제목(h1)의 왼쪽 끝. 내용 칸이 최대 폭에 닿기 전에는 20, 닿은 뒤에는 최대 폭 가운데 정렬로
 * 더 넓어진다 — 그 넓어지는 몫은 이 결정이 정하지 않으므로(정의) 페이지별 최대 폭으로 기대값을 계산한다.
 * 768 에서 다섯 페이지 모두 728×90 배너(결정의 "왜")와 가로 넘침 없음도 함께 본다.
 * 로그인하지 않은 상태로 본다(Locker Room 은 로그인 전 화면). 동의 바는 흔적 쿠키로 미리 닫는다.
 */
import { readFileSync } from "node:fs";
import { expect, test, type BrowserContextOptions, type Page } from "@playwright/test";

const GUTTER = 20;
const WIDTHS = [390, 768, 1024, 1440] as const;

type StorageState = NonNullable<Exclude<BrowserContextOptions["storageState"], string>>;

/** 로그인하지 않은 상태 — Vercel 우회 쿠키만 남기고 Firebase 인증(origins)은 비운다(nav1 스펙과 같은 방식). */
function signedOutState(): StorageState {
  try {
    const saved = JSON.parse(readFileSync("tests/.auth/user.json", "utf8")) as Partial<StorageState>;
    return { cookies: saved.cookies ?? [], origins: [] };
  } catch {
    return { cookies: [], origins: [] };
  }
}

/** 창 폭 vw 에서 제목이 시작해야 하는 곳. 최대 폭이 여백을 포함하는지(박스 안쪽)에 따라 식이 다르다. */
const centered = (maxW: number) => (vw: number) => Math.max(0, (vw - maxW) / 2);
interface PageCase {
  name: string;
  path: string;
  expectedLeft: (vw: number) => number;
  banner: boolean;
}
const PAGES: PageCase[] = [
  // .pitch-inner 내용 최대 1320 + 여백 20 은 그 밖(PITCH-2 시안 P-1 대조 · 대표 2026-11-19 — 아레나 홈과 같은 셈)
  { name: "피치", path: "/pitch", expectedLeft: (vw) => Math.max(GUTTER, centered(1320)(vw)), banner: true },
  // .page 여백 바깥 · .inner 최대 1320
  { name: "아레나 홈", path: "/arena", expectedLeft: (vw) => Math.max(GUTTER, centered(1320)(vw)), banner: true },
  // .page 여백 바깥 · .inner 최대 970
  { name: "Record Room", path: "/records", expectedLeft: (vw) => Math.max(GUTTER, centered(970)(vw)), banner: true },
  { name: "Locker Room", path: "/account", expectedLeft: (vw) => Math.max(GUTTER, centered(1320)(vw)), banner: true }, // LOCKER-1 — 최대 폭 1320 · h1 = "LOCKER ROOM"
  // (LANDING-1) 사전등록 화면은 랜딩 페이지가 됐다 — 시안 폭 1440 · 배너 자리 없음. 이 표에서 뺐다(e2e/landing-1.spec.ts 가 본다).
  // NEWS-4 PR 2 (D-136) — /news = 뉴스룸 홈: 아레나 홈과 같은 틀(.page 여백 바깥 · .inner 최대 1320 · 히어로 아래 배너). 기사 지면은 아래 시험.
  { name: "뉴스 목록", path: "/news", expectedLeft: (vw) => Math.max(GUTTER, centered(1320)(vw)), banner: true },
];

async function open(page: Page, baseURL: string | undefined, path: string) {
  const savedAt = Date.now() - 24 * 60 * 60 * 1000;
  await page.context().addCookies([
    { name: "wc48_consent", value: `1.0.${savedAt}`, url: baseURL ?? "http://localhost:3000" },
  ]);
  await page.goto(`${path}${path.includes("?") ? "&" : "?"}lang=ko`, { waitUntil: "load" });
  await expect(page.locator("h1").first()).toBeVisible({ timeout: 15000 });
}

async function measure(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const h = document.querySelector("h1")!.getBoundingClientRect();
    const strips = Array.from(document.querySelectorAll<HTMLElement>("aside[data-banner-variant]"))
      .filter((a) => a.dataset.bannerVariant !== "rect")
      .map((a) => a.getBoundingClientRect())
      .filter((r) => r.width > 0)
      .map((r) => `${Math.round(r.width)}x${Math.round(r.height)}`);
    return { h1Left: Math.round(h.left), overflow: document.documentElement.scrollWidth > vw, strips };
  });
}

test.use({ storageState: signedOutState() });

for (const pc of PAGES) {
  for (const w of WIDTHS) {
    test(`${pc.name} ${w} — 제목 시작 = 여백 20(최대 폭 가운데 정렬 반영) · 가로 넘침 없음`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width: w, height: w === 390 ? 844 : 900 });
      await open(page, baseURL, pc.path);
      const m = await measure(page);
      const expected = Math.round(pc.expectedLeft(w));
      expect(Math.abs(m.h1Left - expected), `${pc.name} ${w}: h1 왼쪽 ${m.h1Left} ≈ ${expected}`).toBeLessThanOrEqual(1);
      expect(m.overflow, "가로 넘침").toBe(false);
      if (pc.banner && w === 768) expect(m.strips[0], `${pc.name} 768 배너`).toBe("728x90");
    });
  }
}

// NEWS-4 PR 3 (D-136) — 기사 페이지도 뉴스룸 홈과 같은 틀. 제목은 흰 기사 카드 안(카드 안쪽 여백 따로)이라
// 여기서는 기사 카드의 왼쪽 끝이 화면 여백 20 인지 잰다.
test("뉴스 기사 390 · 768 — 기사 카드 바깥 여백도 20", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, baseURL, "/news");
  // NEWS-14 — 뉴스룸 홈의 첫 링크는 이제 분류 탭(/news/section/…)이라 기사 링크만 고른다.
  const href = await page.locator('a[href^="/news/"]:not([href^="/news/section/"])').first().getAttribute("href");
  test.skip(!href, "공개 기사가 없다");
  for (const w of [390, 768]) {
    await page.setViewportSize({ width: w, height: 900 });
    await open(page, baseURL, href!.split("?")[0]);
    const m = await measure(page);
    const cardLeft = await page.getByTestId("article-card").evaluate((el) => Math.round(el.getBoundingClientRect().left));
    expect(Math.abs(cardLeft - GUTTER), `기사 ${w}: 카드 왼쪽 ${cardLeft} ≈ ${GUTTER}`).toBeLessThanOrEqual(1);
    expect(m.overflow, "가로 넘침").toBe(false);
  }
});
