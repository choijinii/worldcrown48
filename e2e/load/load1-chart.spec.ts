/**
 * LOAD-1 끝에서 끝까지 증거 — 부하 시험(예: 20,000판)을 마친 에뮬레이터에서 진짜 차트 화면을 연다.
 *
 *   bash scripts/load/run-load-e2e.sh            (작은 규모 40 · 80 · 120판)
 *   LOAD1_STAGES=1000,5000,10000,20000 bash scripts/load/run-load-e2e.sh
 *
 * 지휘자(run-load.mjs)가 먼저 판을 심고 발표를 모두 돌린 뒤 이 시험이 돈다. 지키는 것:
 *   · 검산: 캐시 = 옛 방식(기록 전부를 처음부터 다시 셈)의 공개 행 · 판수 — 불일치 0
 *   · 화면: 줄 수 · 줄마다 순위 · 이름 · Crown Score 가 캐시와 같은 순서 · 선택 수 숫자 없음 · 금지 낱말 없음 · 콘솔 오류 0
 *   · 캡처 outputs/load-1/chart-{1440|390}.png
 * LOAD1_TID 가 없으면 실패한다(건너뛰지 않는다 — 데이터 없이 초록이 되면 증거가 아니다).
 */
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { collectConsoleErrors, db, expectNoConsoleErrors, expectNoForbiddenWords, stubYouTubeImages } from "../emulator/helpers";

const ROOT = join(__dirname, "..", "..");
const OUT = join(ROOT, "outputs", "load-1");
const TID = process.env.LOAD1_TID ?? "";

type Row = { rank: number; contestantId: string; name: string; crownScore: number };

test("LOAD-1 · 부하 시험 뒤 차트 화면 = 증분 캐시(= 옛 방식) · 1440 · 390", async ({ page }) => {
  expect(TID, "LOAD1_TID 가 없다 — scripts/load/run-load-e2e.sh 로 돌린다").not.toBe("");

  // 검산(옛 방식 전량) — 지휘자와 같은 프로그램
  const v = spawnSync(process.execPath, ["--max-old-space-size=8192", join(ROOT, "scripts", "load", "verify-full.mjs"), "--tid", TID], {
    env: process.env,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  expect(v.status, v.stderr).toBe(0);
  const res = JSON.parse(v.stdout.split("\n").find((l) => l.startsWith("LOAD1_RESULT "))!.slice("LOAD1_RESULT ".length));
  expect(res.mismatch.total).toBe(0);
  expect(res.guestRunsCounted).toBe(0);
  expect(res.cacheRunsTotal).toBe(res.legacyRunsTotal);
  expect(res.guestCompleted, "게스트 판이 실제로 있었다(빈 단언 방지)").toBeGreaterThan(0);

  const cache = (await db().collection("ranking_cache").doc(TID).get()).data()!;
  const rows = cache.rankings as Row[];
  expect(rows.length).toBeGreaterThan(0);

  await stubYouTubeImages(page);
  // 이 판은 함수 에뮬레이터를 띄우지 않는다(votes 생성 트리거가 심는 기록마다 돈다). 동의 바 [필수만] 저장이 부르는
  // 접속 주소 감추기 콜러블(hashIp)만 가짜 응답으로 — 차트와 무관한 길이고, 콜러블 응답 모양({ result })을 그대로 준다.
  await page.route(/\/hashIp$/, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ result: { ipHash: "load1-test" } }) }),
  );
  const errors = collectConsoleErrors(page);
  for (const width of [1440, 390] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/arena/${TID}/ranking?lang=ko`);
    await expect(page.getByTestId("ranking-view")).toHaveAttribute("data-rank", "loaded", { timeout: 60_000 });
    const reject = page.getByRole("button", { name: /필수만/ });
    if (await reject.isVisible().catch(() => false)) await reject.click();
    await expect(reject).toHaveCount(0);

    const shown = page.getByTestId("rank-row");
    await expect(shown).toHaveCount(rows.length);
    const got = await shown.evaluateAll((els) =>
      els.map((el) => ({
        rank: Number(el.querySelector(".rank-no")?.textContent ?? "NaN"),
        name: el.querySelector(".rn")?.textContent ?? "",
        score: Number(el.querySelector("[data-testid=rank-score]")?.textContent ?? "NaN"),
      })),
    );
    expect(got).toEqual(rows.map((r) => ({ rank: r.rank, name: r.name, score: Math.round(r.crownScore) })));
    // 선택 수 숫자 · 합계 문구 없음
    await expect(page.locator("text=/Total Votes/i")).toHaveCount(0);
    await expect(page.locator("text=/Vote Rate/i")).toHaveCount(0);
    await expectNoForbiddenWords(page);
    await page.screenshot({ path: join(OUT, `chart-${width}.png`), fullPage: width === 1440 });
  }
  await expectNoConsoleErrors(errors);
});
