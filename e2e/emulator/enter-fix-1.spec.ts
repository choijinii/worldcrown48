/**
 * ENTER-FIX-1 (지시서 v1.1 · 대표 2026-12-27) — 에뮬레이터 E2E. 증거: outputs/enter-fix-1-evidence/
 *
 * 대표 지적: "나는 나갔는데 다시 강제로 돌아왔다고밖에 생각이 안 든다." — 끝낸 대회에 다른 곳에서 다시 들어오면
 * 끝난 판의 크라운 카드가 아니라 **새 판 첫 매치**. 완주 화면에는 Charts · Newsroom · Locker Room 버튼 3개.
 *
 *  ① 실제로 한 판을 끝까지 고른다(1440) → 그 자리 카드 · 새로고침해도 카드 · 버튼 3개 → Newsroom(기사) → 메뉴바
 *     The Arena → [입장하기] → 새 판 첫 매치 · 판 수 그대로
 *  ② 1440 · 390 — 아레나 홈 세 곳의 [입장하기] · 피치 카드 → 전부 새 판 첫 매치 · 고르지 않았으니 판 수 그대로
 *  ③ 1440 · 390 — 완주 화면 버튼 3개가 가는 곳(Charts · Newsroom 기사 없음 → 홈 · Locker Room 에 지난 카드)
 *  ④ 1440 · 390 — 5판 다 쓴 팬 · 3판 다 쓴 게스트 · 마감 대회 → 들어와도 카드 + 꺼진 [다시 참여] + 버튼 3개
 *  ⑤ 1440 · 390 — (ENTER-FIX-1b · 대표 실측 2026-12-29 남자 아티스트 대회) 지난 판이 여러 개(7판 · 지난 날)인 팬이
 *     완주 카드를 본 뒤 → 메뉴 → [입장하기] 를 세 번 → 세 번 모두 새 판 첫 매치이고 카드가 다시 덮지 않는다.
 *     망 지연(실서비스처럼)을 걸어 "앞 방문의 끝난 판"으로 늦게 도는 다시 읽기가 카드를 되살리던 경쟁을 드러낸다.
 */
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import * as admin from "firebase-admin";
import { expect, test, type Page } from "@playwright/test";
import {
  adminApp,
  collectConsoleErrors,
  db,
  dismissConsent,
  expectNoConsoleErrors,
  resetEmulators,
  seedCategories,
  seedImageTournament,
} from "./helpers";

const EVIDENCE = join(__dirname, "..", "..", "outputs", "enter-fix-1-evidence");
mkdirSync(EVIDENCE, { recursive: true });
const shot = (name: string) => join(EVIDENCE, `${name}.png`);

const SIZES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
] as const;

const now = () => admin.firestore.FieldValue.serverTimestamp();
function kstToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
const sfx = (n: number) => (n === 1 ? "" : `_r${n}`);

async function signInFan(page: Page, uid: string): Promise<void> {
  const token = await adminApp().auth().createCustomToken(uid);
  await page.waitForFunction(() => typeof (window as unknown as { __wc48SignIn?: unknown }).__wc48SignIn === "function");
  await page.evaluate(async (t) => {
    await (window as unknown as { __wc48SignIn: (x: string) => Promise<unknown> }).__wc48SignIn(t);
  }, token);
}

async function anonUid(page: Page): Promise<string> {
  let uid = "";
  await expect
    .poll(
      async () =>
        (uid = await page.evaluate(() => {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i)!;
            if (k.startsWith("firebase:authUser:")) return (JSON.parse(localStorage.getItem(k)!).uid as string) ?? "";
          }
          return "";
        })),
      { timeout: 15_000 },
    )
    .toBeTruthy();
  return uid;
}

/** n판째를 끝낸 상태(오늘 runsToday 판) + 그 판의 크라운 카드 문서. 게스트면 게스트 원장도. */
async function seedFinished(
  uid: string,
  tid: string,
  champion: string,
  o: { runIndex?: number; runsToday?: number; guestRuns?: number; lastRunDate?: string } = {},
) {
  const runIndex = o.runIndex ?? 1;
  const batch = db().batch();
  batch.set(db().doc(`tournament_runs/${uid}_${tid}`), { runIndex, runsToday: o.runsToday ?? runIndex, lastRunDate: o.lastRunDate ?? kstToday(), updatedAt: now() });
  for (let r = 1; r <= runIndex; r++) {
    batch.set(db().doc(`roundProgress/${uid}_${tid}${sfx(r)}`), { userId: uid, tournamentId: tid, runIndex: r, complete: true, championId: champion, updatedAt: now() });
    batch.set(db().doc(`crown_cards/${uid}_${tid}${sfx(r)}`), {
      id: `${uid}_${tid}${sfx(r)}`,
      voterUid: uid,
      tournamentId: tid,
      runIndex: r,
      championContestantId: champion,
      tournamentTitle: "IMAGE-1 그림 대회",
      tournamentCategory: "KPOP",
      imageUrl: "https://example.invalid/x.png",
      format: "link",
      createdAt: new Date(Date.now() - (runIndex - r) * 60_000),
    });
  }
  if (o.guestRuns !== undefined) batch.set(db().doc(`guest_runs/${uid}`), { runsToday: o.guestRuns, lastRunDate: kstToday(), updatedAt: now() });
  await batch.commit();
}

const runsDoc = async (uid: string, tid: string) => (await db().doc(`tournament_runs/${uid}_${tid}`).get()).data();

/** 무대가 열릴 때까지(첫 방문 안내 창이 뜨면 시작). 크라운 카드가 아니어야 한다. */
async function expectStage(page: Page): Promise<void> {
  await expect
    .poll(
      async () => {
        if (await page.getByTestId("crown-modal").isVisible()) return "card";
        if (await page.getByTestId("arena-intro").isVisible()) {
          await page.getByTestId("arena-intro-start").click().catch(() => undefined);
          return "intro";
        }
        return (await page.getByTestId("vote-left").isVisible()) ? "stage" : "wait";
      },
      { timeout: 30_000 },
    )
    .toBe("stage");
  await expect(page.getByTestId("crown-modal")).toHaveCount(0);
}

/** 새 판(n판째) 첫 매치: 무대 · 그 판의 씨앗 문서 · 그 판의 선택 0건 · 판 수 그대로. */
async function expectNewRunFirstMatch(page: Page, uid: string, tid: string, nextRun: number, runsBefore: { runIndex: number; runsToday: number }) {
  await expectStage(page);
  await expect.poll(async () => (await db().doc(`bracket_seeds/${uid}_${tid}${sfx(nextRun)}`).get()).exists, { timeout: 15_000 }).toBe(true);
  const votes = await db().collection("votes").where("userId", "==", uid).where("tournamentId", "==", tid).where("runIndex", "==", nextRun).get();
  expect(votes.size, "새 판은 첫 매치부터 — 그 판의 선택이 없다").toBe(0);
  expect(await runsDoc(uid, tid), "고르지 않았으니 판 수 그대로").toMatchObject(runsBefore);
}

/** 완주 화면을 그 자리 새로고침으로 연다(다른 곳에서 새로 열면 새 판이 열리므로). */
async function openCompleteByReload(page: Page, tid: string): Promise<void> {
  await page.goto(`/arena/${tid}?lang=ko`);
  // 첫 화면(새 판 무대)이 다 그려진 뒤 새로고침한다 — 불러오는 중에 끊으면 Firestore 가 콘솔 오류를 찍는다.
  await expect(page.locator('[data-arena-surface="vs"]')).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByTestId("crown-modal")).toBeVisible({ timeout: 30_000 });
}

async function closeConsentBar(page: Page): Promise<void> {
  const reject = page.getByRole("button", { name: /Reject non-essential/ });
  if (await reject.isVisible()) {
    await reject.click();
    await expect(reject).toHaveCount(0, { timeout: 10_000 });
  }
}

const PICK_GAP_MS = 1800; // onVote 1분 40번 상한 — 사람처럼
async function playToEnd(page: Page): Promise<number> {
  let picks = 0;
  let lastPick = 0;
  for (let guard = 0; guard < 90; guard++) {
    if (await page.getByTestId("crown-modal").isVisible()) return picks;
    if (await page.getByTestId("arena-intro").isVisible()) {
      await page.getByTestId("arena-intro-start").click().catch(() => undefined);
      continue;
    }
    if (await page.getByTestId("round-transition").isVisible()) {
      await page.getByTestId("round-transition").click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(300);
      continue;
    }
    const left = page.getByTestId("vote-left");
    if (!(await left.isVisible())) {
      await page.waitForTimeout(300);
      continue;
    }
    const before = (await left.innerText()).trim();
    const wait = lastPick + PICK_GAP_MS - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
    lastPick = Date.now();
    await left.click();
    picks++;
    await expect
      .poll(async () => {
        if (await page.getByTestId("crown-modal").isVisible()) return "done";
        if (await page.getByTestId("round-transition").isVisible()) return "transition";
        const cur = (await page.getByTestId("vote-left").innerText().catch(() => "")).trim();
        return cur && cur !== before ? "next" : "wait";
      }, { timeout: 30_000 })
      .not.toBe("wait");
  }
  throw new Error("판이 끝나지 않았다");
}

/** 메뉴바(휴대폰은 서랍) The Arena. */
async function menuArena(page: Page, mobile: boolean): Promise<void> {
  if (mobile) {
    await page.getByTestId("nav-burger").click();
    await page.getByTestId("nav-drawer").locator('a[href="/arena"]').first().click();
  } else {
    await page.getByTestId("nav-item-arena").click();
  }
  await expect(page).toHaveURL(/\/arena(\?|$)/, { timeout: 15_000 });
}

/** 아레나 홈 "진행 중" 목록에서 그 대회 줄의 [입장하기]. */
async function clickActiveEnter(page: Page, tid: string): Promise<void> {
  const row = page.locator(`[data-testid='arena-active-row'][data-tid='${tid}']`);
  await expect(page.getByTestId("arena-home")).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < 10 && !(await row.isVisible()); i++) {
    const more = page.getByTestId("arena-active-more");
    if (await more.isVisible()) await more.click();
    else await page.waitForTimeout(500);
  }
  await row.getByTestId("arena-active-enter").click();
}

const navBtn = (page: Page, t: "charts" | "newsroom" | "locker") => page.getByTestId(`run-nav-${t}`);

async function expectThreeButtons(page: Page): Promise<void> {
  const nav = page.getByTestId("run-nav");
  await expect(nav).toBeVisible();
  await expect(navBtn(page, "charts")).toHaveText("Charts");
  await expect(navBtn(page, "newsroom")).toHaveText("Newsroom");
  await expect(navBtn(page, "locker")).toHaveText("Locker Room");
  // 한 줄 · 같은 너비 3칸(390 폭에서도)
  const boxes = await Promise.all((["charts", "newsroom", "locker"] as const).map((t) => navBtn(page, t).boundingBox()));
  const ys = boxes.map((b) => Math.round(b!.y));
  expect(new Set(ys).size, `한 줄이어야 한다 ${JSON.stringify(boxes)}`).toBe(1);
  const ws = boxes.map((b) => b!.width);
  expect(Math.max(...ws) - Math.min(...ws), "같은 너비").toBeLessThan(2);
  // [다시 참여] 밑
  const again = await page.getByRole("button", { name: /다시 참여/ }).boundingBox();
  expect(boxes[0]!.y).toBeGreaterThan(again!.y);
  // 지난 카드 접힘 목록 없음
  await expect(page.getByText("이전 참여의 Crown Card")).toHaveCount(0);
}

test.beforeAll(async () => {
  await resetEmulators();
  await seedCategories();
});

test("① 1440 · 실제로 한 판 완주 → 카드 · 새로고침 카드 그대로 · Newsroom 기사 → 메뉴바 The Arena → [입장하기] → 새 판 첫 매치", async ({ page }) => {
  test.setTimeout(420_000);
  const tid = "ef1-play";
  await seedImageTournament(tid);
  // 이 대회를 다룬 발행 기사 둘(옛 것 · 새 것) + 다른 대회 기사 · 초안 — 가장 최근 발행 기사로 가야 한다
  const t = (s: string) => ({ ko: s, en: s, es: s });
  await db().doc("news/ef1-old").set({ slug: "ef1-old", status: "published", tournamentId: tid, title: t("옛 기사"), publishedAt: admin.firestore.Timestamp.fromMillis(Date.now() - 86_400_000) });
  await db().doc("news/ef1-new").set({ slug: "ef1-new", status: "published", tournamentId: tid, title: t("새 기사"), publishedAt: admin.firestore.Timestamp.fromMillis(Date.now() - 3_600_000) });
  await db().doc("news/ef1-draft").set({ slug: "ef1-draft", status: "draft", tournamentId: tid, title: t("초안"), publishedAt: admin.firestore.Timestamp.now() });
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = collectConsoleErrors(page);
  const uid = "e2e-ef1-play";
  await page.goto("/pitch?lang=ko");
  await dismissConsent(page);
  await signInFan(page, uid);
  await page.goto(`/arena/${tid}?lang=ko`);
  await closeConsentBar(page);

  const picks = await playToEnd(page);
  expect(picks).toBe(46);
  // 방금 이 화면에서 끝냈다 → 그 자리 카드(지금과 같다)
  await expect(page.getByTestId("crown-modal")).toBeVisible();
  const again = page.getByRole("button", { name: /다시 참여/ });
  await expect(again).toContainText("(1/5)", { timeout: 30_000 });
  await expect(again).toBeEnabled({ timeout: 30_000 });
  await expectThreeButtons(page);
  await expect(navBtn(page, "newsroom")).toHaveAttribute("href", "/news/ef1-new", { timeout: 15_000 });
  await page.screenshot({ path: shot("01-play-complete-1440") });

  // 완주 화면 새로고침 → 카드 그대로(새 판으로 넘어가지 않는다)
  await page.reload();
  await expect(page.getByTestId("crown-modal")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("vote-left")).toHaveCount(0);
  await page.screenshot({ path: shot("02-complete-refresh-1440") });
  const before = await runsDoc(uid, tid);
  expect(before).toMatchObject({ runIndex: 1, runsToday: 1 });

  // Newsroom → 이 대회의 가장 최근 발행 기사
  await expect(navBtn(page, "newsroom")).toHaveAttribute("href", "/news/ef1-new", { timeout: 15_000 });
  await navBtn(page, "newsroom").click();
  await expect(page).toHaveURL(/\/news\/ef1-new/, { timeout: 15_000 });

  // 메뉴바 The Arena → 이 대회 [입장하기] → 새 판 첫 매치(크라운 카드 아님)
  await menuArena(page, false);
  await clickActiveEnter(page, tid);
  await expectNewRunFirstMatch(page, uid, tid, 2, { runIndex: 1, runsToday: 1 });
  await page.screenshot({ path: shot("03-reenter-new-run-1440") });
  await expectNoConsoleErrors(errors);
});

for (const size of SIZES) {
  const mobile = size.width < 500;

  test(`② ${size.name} · 아레나 홈 [입장하기] 세 곳 · 피치 카드 → 전부 새 판 첫 매치 · 판 수 그대로`, async ({ page }) => {
    test.setTimeout(240_000);
    const tid = `ef1-entry-${size.name}`;
    const other = `ef1-other-${size.name}`;
    const { contestantIds } = await seedImageTournament(tid);
    await seedImageTournament(other);
    await page.setViewportSize({ width: size.width, height: size.height });
    const errors = collectConsoleErrors(page);
    const uid = `e2e-ef1-entry-${size.name}`;
    await page.goto("/pitch?lang=ko");
    await dismissConsent(page);
    await signInFan(page, uid);
    await seedFinished(uid, tid, contestantIds[0]);
    const runs = { runIndex: 1, runsToday: 1 };

    // (가) 메뉴바 The Arena → 전광판 [입장하기]
    await page.goto(`/arena?t=${tid}&lang=ko`);
    await closeConsentBar(page);
    await menuArena(page, mobile);
    await page.goto(`/arena?t=${tid}&lang=ko`);
    await page.getByTestId("arena-board-enter").click();
    await expectNewRunFirstMatch(page, uid, tid, 2, runs);
    await page.screenshot({ path: shot(`04-board-enter-${size.name}`) });

    // (나) 진행 중 목록 [입장하기]
    await menuArena(page, mobile);
    await clickActiveEnter(page, tid);
    await expectNewRunFirstMatch(page, uid, tid, 2, runs);

    // (다) 추천 대회 [입장하기] — 전광판에 다른 대회를 올려 두면 이 대회가 추천에 나온다
    await page.goto(`/arena?t=${other}&lang=ko`);
    const rec = page.locator(`[data-testid='arena-rec-card'][data-tid='${tid}']`);
    await expect(rec).toBeVisible({ timeout: 15_000 });
    await rec.getByTestId("arena-rec-enter").click();
    await expectNewRunFirstMatch(page, uid, tid, 2, runs);

    // (라) 피치 카드 [참가하기] → 아레나 홈 전광판 → [입장하기]
    await page.goto("/pitch?lang=ko");
    const card = page.locator(`a[href*="t=${tid}"]`).first();
    await expect(card).toBeVisible({ timeout: 15_000 });
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/arena\\?.*t=${tid}`), { timeout: 15_000 });
    await page.getByTestId("arena-board-enter").click();
    await expectNewRunFirstMatch(page, uid, tid, 2, runs);
    await page.screenshot({ path: shot(`05-pitch-enter-${size.name}`) });
    await expectNoConsoleErrors(errors);
  });

  test(`③ ${size.name} · 완주 화면 버튼 3개 — Charts · Newsroom(기사 없음 → 홈) · Locker Room(지난 카드)`, async ({ page }) => {
    test.setTimeout(180_000);
    const tid = `ef1-nav-${size.name}`;
    const { contestantIds } = await seedImageTournament(tid);
    await page.setViewportSize({ width: size.width, height: size.height });
    const errors = collectConsoleErrors(page);
    const uid = `e2e-ef1-nav-${size.name}`;
    await page.goto("/pitch?lang=ko");
    await dismissConsent(page);
    await signInFan(page, uid);
    await seedFinished(uid, tid, contestantIds[0], { runIndex: 2, runsToday: 2 });
    await openCompleteByReload(page, tid);
    await closeConsentBar(page);
    await expect(page.getByRole("button", { name: /다시 참여/ })).toBeEnabled({ timeout: 30_000 });
    await expectThreeButtons(page);
    await page.screenshot({ path: shot(`06-complete-buttons-${size.name}`), fullPage: true });

    await navBtn(page, "charts").click();
    await expect(page).toHaveURL(new RegExp(`/arena/${tid}/ranking`), { timeout: 15_000 });

    await openCompleteByReload(page, tid);
    await expect(navBtn(page, "newsroom")).toHaveAttribute("href", "/news");
    await navBtn(page, "newsroom").click();
    await expect(page).toHaveURL(/\/news(\?|$)/, { timeout: 15_000 });

    await openCompleteByReload(page, tid);
    await navBtn(page, "locker").click();
    await expect(page).toHaveURL(/\/account/, { timeout: 15_000 });
    // 지난 카드는 Locker Room 에서 본다(2판 다 보인다)
    await expect(page.getByTestId("locker-cards")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("locker-cards-count")).toContainText("2", { timeout: 20_000 });
    await page.screenshot({ path: shot(`07-locker-past-cards-${size.name}`) });
    await expectNoConsoleErrors(errors);
  });

  test(`④ ${size.name} · 새 판 불가(5판 · 게스트 3판 · 마감) → 카드 + 꺼진 [다시 참여] + 버튼 3개`, async ({ page, browser }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: size.width, height: size.height });

    // 5판 다 쓴 로그인 팬 — 다른 곳에서 들어와도 카드
    const t5 = `ef1-five-${size.name}`;
    const { contestantIds } = await seedImageTournament(t5);
    const uid = `e2e-ef1-five-${size.name}`;
    await page.goto("/pitch?lang=ko");
    await dismissConsent(page);
    await signInFan(page, uid);
    await seedFinished(uid, t5, contestantIds[0], { runIndex: 5, runsToday: 5 });
    await page.goto(`/arena?t=${t5}&lang=ko`);
    await closeConsentBar(page);
    await page.getByTestId("arena-board-enter").click();
    await expect(page.getByTestId("crown-modal")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: /다시 참여 \(5\/5\)/ })).toBeDisabled();
    await expectThreeButtons(page);
    await page.screenshot({ path: shot(`08-five-runs-${size.name}`), fullPage: true });
    expect(await runsDoc(uid, t5)).toMatchObject({ runIndex: 5, runsToday: 5 });

    // 마감 대회 — 끝낸 판이 있으면 카드
    const td = `ef1-dead-${size.name}`;
    const dead = await seedImageTournament(td);
    await db().doc(`tournaments/${td}`).update({ tournamentDeadline: admin.firestore.Timestamp.fromMillis(Date.now() - 60_000) });
    await seedFinished(uid, td, dead.contestantIds[0]);
    await page.goto(`/arena/${td}?lang=ko`);
    await expect(page.getByTestId("crown-modal")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: /다시 참여/ })).toBeDisabled();
    await expectThreeButtons(page);
    await page.screenshot({ path: shot(`09-deadline-${size.name}`), fullPage: true });

    // 3판 다 쓴 게스트
    const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, storageState: { cookies: [], origins: [] } });
    const guest = await ctx.newPage();
    const tg = `ef1-guest-${size.name}`;
    const g = await seedImageTournament(tg);
    await guest.goto(`/arena/${tg}?lang=ko`);
    await dismissConsent(guest);
    const anon = await anonUid(guest);
    await seedFinished(anon, tg, g.contestantIds[0], { guestRuns: 3 });
    await guest.goto(`/arena?t=${tg}&lang=ko`);
    await closeConsentBar(guest);
    await guest.getByTestId("arena-board-enter").click();
    await expect(guest.getByTestId("crown-modal")).toBeVisible({ timeout: 30_000 });
    await expect(guest.getByRole("button", { name: /다시 참여/ })).toBeDisabled();
    await expectThreeButtons(guest);
    await guest.screenshot({ path: shot(`10-guest-three-runs-${size.name}`), fullPage: true });
    await ctx.close();
  });

  test(`⑤ ${size.name} · 지난 판 7개(지난 날) · 카드를 본 뒤 메뉴 → [입장하기] 세 번 → 세 번 모두 새 판 첫 매치 · 카드가 다시 덮지 않음`, async ({ page }) => {
    test.setTimeout(300_000);
    const tid = `ef1-many-${size.name}`;
    const { contestantIds } = await seedImageTournament(tid);
    await page.setViewportSize({ width: size.width, height: size.height });
    const errors = collectConsoleErrors(page);
    const uid = `e2e-ef1-many-${size.name}`;
    await page.goto("/pitch?lang=ko");
    await dismissConsent(page);
    await signInFan(page, uid);
    // 대표 계정과 같은 모양 — 7판을 모두 끝냈고 마지막 판은 지난 날(오늘 쓴 판 0 → [다시 참여 (0/5)] 켜짐)
    await seedFinished(uid, tid, contestantIds[0], { runIndex: 7, runsToday: 5, lastRunDate: "2026-12-07" });
    const runs = { runIndex: 7, runsToday: 5 };
    // 실서비스처럼 망이 느리다 — 요청마다 왕복 지연
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 250, downloadThroughput: -1, uploadThroughput: -1 });

    // 완주 카드를 본다(그 자리 새로고침) — 아레나 스토어에 "끝난 7판째"가 남는다
    await openCompleteByReload(page, tid);
    await expect(page.getByRole("button", { name: /다시 참여 \(0\/5\)/ })).toBeEnabled({ timeout: 30_000 });
    await closeConsentBar(page);

    for (let i = 1; i <= 3; i++) {
      await menuArena(page, mobile);
      await clickActiveEnter(page, tid);
      await expectNewRunFirstMatch(page, uid, tid, 8, runs);
      // 늦게 끝나는 다시 읽기가 카드를 되살리지 않는지 — 잠시 지켜본다
      for (let k = 0; k < 8; k++) {
        await page.waitForTimeout(500);
        await expect(page.getByTestId("crown-modal"), `${i}번째 입장 · ${k * 0.5}초 뒤 카드가 다시 나오면 안 된다`).toHaveCount(0);
      }
      await expect(page.getByTestId("vote-left")).toBeVisible();
      if (i === 1) await page.screenshot({ path: shot(`11-many-runs-reenter-${size.name}`) });
      // 다음 입장 전 — 카드를 다시 본 상태로 되돌린다(대표가 카드에서 나간 것과 같게)
      if (i < 3) await openCompleteByReload(page, tid);
    }
    await expectNoConsoleErrors(errors);
  });
}
