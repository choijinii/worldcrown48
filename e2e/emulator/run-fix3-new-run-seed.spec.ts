/**
 * RUN-FIX-3 (2026-12-11) — [다시 참여] 직후, 새 판의 대진이 도착하기 전에 무대가 그려지고 눌리던 결함. 에뮬레이터 E2E.
 *
 * 미리보기 CI 실측(2026-12-09 · PR #221 · #226): "2판째 24번째 선택 뒤 ROUND OF 24 안내가 뜨지 않음".
 * 그때 서버에는 2판째 48강 선택이 24개가 아니라 23개만 있었다(시험의 [runfix-diag] 줄).
 *
 * 원인: [다시 참여]는 선택 기록을 비우고 씨앗을 0으로 되돌린 뒤 새 판의 씨앗을 받아 온다. 받아 오는 동안
 * (실서비스에서 수백 ms) 무대는 씨앗 0의 임시 대진을 그리고, 누를 수도 있었다. 그때 고르면
 *  · 확정 연출(520ms)이 끝나기 전에 씨앗이 도착하면 매치가 바뀌면서 누른 것이 조용히 버려진다(선택 하나가 빈다),
 *  · 연출이 끝난 뒤에 도착하면 그 선택은 곧 사라질 임시 대진의 엔트리로 저장된다.
 *
 * 이 시험은 새 판의 씨앗이 늦게 오게 만든 뒤, 처음 보인 매치가 고르기 전에는 바뀌지 않는지 본다.
 */
import { expect, test } from "@playwright/test";
import { playAgain, playRun } from "../arenaPlay";
import { collectConsoleErrors, dismissConsent, expectNoConsoleErrors, resetEmulators, seedCategories, seedImageTournament } from "./helpers";

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

test("게스트 — [다시 참여] 뒤 처음 보인 매치는 고르기 전에 바뀌지 않고, 2판째에도 ROUND OF 24 안내가 뜬다", async ({ page }) => {
  test.setTimeout(600_000);
  const { id } = await seedImageTournament("runfix3T1");
  const errors = collectConsoleErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/arena/${id}?lang=ko`);
  await dismissConsent(page);
  await expect(page.getByTestId("vote-left")).toBeVisible({ timeout: 30_000 });
  const intro = page.getByTestId("arena-intro");
  if (await intro.isVisible()) await page.getByTestId("arena-intro-start").click();

  expect(await playRun(page, 1)).toContain("THE FINAL");

  // 새 판의 씨앗 읽기 · 쓰기를 실서비스만큼 느리게(에뮬레이터는 수 ms 라 틈이 안 생긴다): [다시 참여] 뒤 1.2초 동안
  // Firestore 요청을 0.35초씩 늦춘다 — 씨앗이 1.5초쯤 뒤에 도착한다(실측).
  const armedAt = Date.now();
  await page.route(/:8080\//, async (route) => {
    if (Date.now() - armedAt < 1200) await new Promise((r) => setTimeout(r, 350));
    await route.continue();
  });

  await playAgain(page, 2);
  const matchup = async () =>
    `${(await page.getByTestId("vote-left").innerText()).trim()} vs ${(await page.getByTestId("vote-right").innerText()).trim()}`;
  const first = await matchup();
  await page.waitForTimeout(3000);
  expect(await matchup(), "고르지도 않았는데 2판째 첫 매치가 바뀜 — 새 대진이 오기 전의 임시 대진이 그려졌다").toBe(first);

  const run2 = await playRun(page, 2, { stopAfterFirstTransition: true });
  expect(run2[0]).toBe("ROUND OF 24");
  await expectNoConsoleErrors(errors);
});
