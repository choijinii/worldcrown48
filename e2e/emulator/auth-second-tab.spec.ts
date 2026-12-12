/**
 * (NEWS-4 PR 4b — 머리 글자가 "승인제 뉴스 · 자동 발행 없음"으로 바뀌어 기다리는 글자도 바꿈)
 * AUTH-TAB-FIX — 같은 브라우저에서 새 탭을 열어도, 먼저 열려 있던 탭의 로그인이 풀리지 않는다.
 *
 * 결함(2026-12-11 · IMAGE-1 묶음 photo-all-articles B 실패의 원인): 로그인 도구가 새 탭을 열 때마다 로그인 정보를
 * 한 보관함(localStorage)에서 꺼내 다른 보관함(IndexedDB)으로 옮겼다가 되돌려 놓았다. 먼저 열린 탭은 0.8초마다
 * IndexedDB 를 들여다보는데, 옮겨 둔 사이에 들여다보면 "바뀌었다"고 보고 localStorage 를 읽는다 — 그때 비어 있어
 * "로그아웃됐다"고 읽었다. 문지기(AdminAuthGuard)가 화면을 걷었다가 다시 그려 뉴스데스크에서 고른 기사가 닫혔다.
 *
 * 옮겨 둔 사이 = 새 탭이 "이 계정이 아직 살아 있나"를 서버에 묻고 답을 받는 시간(accounts:lookup). 서버 답이 느릴수록
 * 길다 — 그래서 새 탭의 그 요청을 일부러 2.5초 늦춘다. 옮기지 않는 도구라면 늦춰도 아무 일도 생기지 않는다.
 */
import { expect, test } from "@playwright/test";
import { dismissConsent, signInAsAdmin } from "./helpers";

const TABS = 2;
/** 새 탭이 "이 계정이 아직 살아 있나"를 서버에 묻는 요청을 늦추는 시간 — 먼저 열린 탭이 들여다보는 간격(0.8초)보다 넉넉히 길게. */
const SLOW_MS = 2500;

test("새 탭을 열어도 뉴스데스크 탭의 로그인은 한 번도 풀리지 않는다", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/admin/newsdesk?lang=ko");
  await signInAsAdmin(page);
  await dismissConsent(page);
  await page.getByText("승인제 뉴스 · 자동 발행 없음").waitFor();

  // 뉴스데스크 머리글이 화면에서 사라진 횟수를 센다(문지기가 화면을 걷으면 사라진다).
  await page.evaluate(() => {
    const w = window as unknown as { __deskLost: number; __deskOn: boolean };
    w.__deskLost = 0;
    w.__deskOn = true;
    new MutationObserver(() => {
      const on = document.body.innerText.includes("승인제 뉴스 · 자동 발행 없음");
      if (w.__deskOn && !on) w.__deskLost += 1;
      w.__deskOn = on;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  for (let i = 0; i < TABS; i += 1) {
    const tab = await page.context().newPage();
    await tab.route(/accounts:lookup/, async (route) => {
      await new Promise((r) => setTimeout(r, SLOW_MS));
      await route.continue();
    });
    await tab.goto("/news?lang=ko");
    await tab.waitForTimeout(SLOW_MS + 2500);
    await tab.close();
  }

  const lost = await page.evaluate(() => (window as unknown as { __deskLost: number }).__deskLost);
  expect(lost, "새 탭을 여는 동안 뉴스데스크가 사라진 횟수").toBe(0);
  await expect(page.getByText("승인제 뉴스 · 자동 발행 없음")).toBeVisible();
});
