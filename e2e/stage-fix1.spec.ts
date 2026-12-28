/**
 * STAGE-FIX-1 — 매치 무대 세 가지 고침 E2E (대표 2026-12-11 · 지시서 §10 · §11).
 *
 *   ① 칸 크기 — 1710×860 · 1536×730 에서 칸이 커지고, 이름 버튼은 첫 화면 안, 배너는 내리면 보인다.
 *      결승 1536×730 = 426×240 · 휴대폰 세로 390×844 = 320×180 그대로.
 *   ② 소리 — 페이지를 실제로 한 번 누른 뒤 재생 칸의 플레이어가 소리를 켠다(`isMuted() == false`).
 *      `--autoplay-policy` 는 쓰지 않는다.
 *   ③ 1분 — DB 에 end = start + 15 로 저장된 엔트리의 무대 재생 구간이 start ~ start + 60.
 *   ④ 화면이 바뀐 뒤 소리가 남지 않는다 — 칸 포커스 이동 · 다음 매치 · 라운드 전환 안내 · 완주 화면.
 *
 * 소리 표시는 LoopPlayer 틀의 `data-sound`(실제 isMuted 값) · 구간은 `data-range` 로 읽는다.
 * 시드 · 정리는 arena1-split-stage 와 같은 방식. CI(프리뷰 + 시크릿)에서 돈다.
 */
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import * as admin from "firebase-admin";
import { round1OrderedIds } from "@/lib/arena/matches";
import { e2eMark } from "./e2eMark";

const TID = "stagefix1-e2e-tournament";
const UID = process.env.C1_TEST_UID ?? "";
const E2E_SEED = 1;

/** 가로(16:9) 실제 임베드 id — 48칸 모두 같은 영상. 저장 값은 옛 15초 구간(42 ~ 57). */
const VIDEO = "9bZkp7q19f0";
const START = 42;
const STORED_END = 57;

const YT_IFRAME = 'iframe[src*="youtube"]';
const SOUND_ON = '[data-testid="loop-player"][data-sound="on"]';

function loadServiceAccount(): admin.ServiceAccount | null {
  const raw = process.env.FIREBASE_ADMIN_SDK_KEY;
  if (!raw) return null;
  const decoded = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  return JSON.parse(decoded) as admin.ServiceAccount;
}
function db(): admin.firestore.Firestore {
  if (admin.apps.length === 0) {
    const sa = loadServiceAccount();
    if (!sa) throw new Error("FIREBASE_ADMIN_SDK_KEY required for STAGE-FIX-1 E2E.");
    admin.initializeApp({ credential: admin.credential.cert(sa) });
  }
  return admin.firestore();
}

function seededRound1Ids(): string[] {
  const contestants = Array.from({ length: 48 }, (_, i) => ({ id: `${TID}_c${i + 1}`, order: i + 1 }));
  return round1OrderedIds(contestants, E2E_SEED);
}
const nameOf = (id: string) => `P${id.slice(`${TID}_c`.length)}`;

async function seedTournament(): Promise<void> {
  const d = db();
  const batch = d.batch();
  batch.set(d.doc(`tournaments/${TID}`), {
    title: "STAGE-FIX-1 Stage",
    titleI18n: { ko: "STAGE-FIX-1 무대", en: "STAGE-FIX-1 Stage", es: "STAGE-FIX-1 Escenario" },
    // 대회 설명 두 줄 — 대표가 본 화면과 같은 조건(설명 줄은 그대로 둔다).
    description: {
      ko: "무대 칸 크기 · 소리 · 1분 재생을 보는 시험 대회입니다. 설명이 두 줄로 넘어가도록 조금 길게 적어 둡니다. 이름 버튼은 첫 화면 안에 있어야 합니다.",
      en: "Stage E2E",
      es: "Escenario E2E",
    },
    category: "KPOP",
    status: "active",
    ...e2eMark(),
    hostUid: "seed-operator",
    currentRound: 1,
    totalContestants: 48,
    settings: { aiNews: false, multiLang: false, showRanking: true },
    featured: false,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  for (let i = 1; i <= 48; i++) {
    batch.set(d.doc(`contestants/${TID}_c${i}`), {
      tournamentId: TID,
      hostUid: "seed-operator",
      order: i,
      name: `P${i}`,
      nationality: "KR",
      affiliation: "E2E",
      imageSearchKeyword: `p${i}`,
      media: { type: "embed", embed: { videoId: VIDEO, start: START, end: STORED_END } },
    });
  }
  await batch.commit();
}

async function resetVoterProgress(): Promise<void> {
  const d = db();
  const snap = await d.collection("votes").where("userId", "==", UID).where("tournamentId", "==", TID).get();
  const batch = d.batch();
  snap.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
  await d.doc(`tournament_runs/${UID}_${TID}`).delete().catch(() => {});
  for (let r = 1; r <= 5; r++) {
    const suffix = r === 1 ? "" : `_r${r}`;
    await d.doc(`roundProgress/${UID}_${TID}${suffix}`).delete().catch(() => {});
    await d.doc(`crown_cards/${UID}_${TID}${suffix}`).delete().catch(() => {});
    await d.doc(`bracket_seeds/${UID}_${TID}${suffix}`).delete().catch(() => {});
  }
  await d.doc(`bracket_seeds/${UID}_${TID}`).set({
    seed: E2E_SEED,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
}

async function cleanup(): Promise<void> {
  await resetVoterProgress().catch(() => {});
  const d = db();
  await d.doc(`bracket_seeds/${UID}_${TID}`).delete().catch(() => {});
  const snap = await d.collection("contestants").where("tournamentId", "==", TID).get();
  const batch = d.batch();
  snap.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
  await d.doc(`tournaments/${TID}`).delete().catch(() => {});
}

async function seedRound1Votes(n: number): Promise<void> {
  const d = db();
  const ids = seededRound1Ids();
  const batch = d.batch();
  for (let i = 0; i < n; i++) {
    batch.set(d.doc(`votes/${TID}_${UID}_r1_m${i}`), {
      userId: UID,
      tournamentId: TID,
      round: 1,
      matchId: `${TID}:r1:m${i}`,
      contestantId: ids[i * 2],
      date: "2020-01-01",
      runIndex: 1,
      isGuest: false,
    });
  }
  await batch.commit();
}

async function seedLaterRounds(): Promise<void> {
  const d = db();
  const batch = d.batch();
  for (const [round, count] of [
    [2, 12],
    [3, 6],
    [4, 3],
  ] as const) {
    for (let i = 0; i < count; i++) {
      batch.set(d.doc(`votes/${TID}_${UID}_r${round}_m${i}`), {
        userId: UID,
        tournamentId: TID,
        round,
        matchId: `${TID}:r${round}:m${i}`,
        contestantId: `${TID}_c${i + 1}`,
        date: "2020-01-01",
        runIndex: 1,
        isGuest: false,
      });
    }
  }
  await batch.commit();
}

const stage = (page: Page) => page.getByTestId("split-stage");

async function dismissCookieBanner(page: Page): Promise<void> {
  const reject = page.getByRole("button", { name: /Reject non-essential/ });
  const shown = await reject
    .waitFor({ state: "visible", timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  if (!shown) return;
  await reject.click();
  await expect(reject).toBeHidden({ timeout: 15_000 });
}

async function openStage(page: Page): Promise<void> {
  await page.goto(`/arena/${TID}?lang=ko`);
  await expect(stage(page)).toBeVisible({ timeout: 30_000 });
  await dismissCookieBanner(page);
  await expect(page.locator('[data-stage-ready="true"]')).toBeVisible({ timeout: 15_000 });
}

async function rect(page: Page, selector: string) {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`no box for ${selector}`);
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
}

async function shot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  const body = await page.screenshot({ path: `playwright-report/${name}.png` });
  await testInfo.attach(name, { body, contentType: "image/png" });
}

/** 배너 자리는 그대로 있고, 내리면 화면 안에 들어온다. */
async function expectBannerReachable(page: Page, viewportH: number): Promise<void> {
  const banner = page.getByTestId("banner-slot");
  await expect(banner).toHaveCount(1);
  await banner.scrollIntoViewIfNeeded();
  const b = await banner.boundingBox();
  if (!b) throw new Error("no banner box");
  expect(b.y, "배너 위쪽이 화면 안").toBeGreaterThanOrEqual(0);
  expect(b.y + b.height, "배너 아래쪽이 화면 안").toBeLessThanOrEqual(viewportH + 1);
  await page.evaluate(() => window.scrollTo(0, 0));
}

/**
 * 재생 칸의 플레이어가 소리를 켤 때까지 기다린다. 유튜브가 CI 의 데이터센터 IP 에 재생을 거절하면
 * 무대는 설계대로 플레이어를 내리고 포스터로 산다(2026-09-19 CI 실측) — 그때는 false 를 돌려준다.
 */
/**
 * 소리가 켜질 때까지 기다린다 — 켜지면 true, 플레이어가 내려가거나(유튜브 거절) 시간이 다 되면 false.
 * 기다리는 시간은 시험 제한(아래 ② 는 60초) 안에 들어가야 한다. 예전 40초는 시험 제한 30초보다 길어,
 * 유튜브가 거절도 재생도 하지 않고 붙잡아 두면 건너뛰기 대신 시간 초과로 실패했다(ENTER-FIX-1 · PR #289 CI).
 */
async function waitSoundOn(page: Page, side: "L" | "M" | "R", waitMs = 15_000): Promise<boolean> {
  const boxSel = `[data-testid="stage-box-${side}"]`;
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline) {
    if ((await page.locator(`${boxSel} ${SOUND_ON}`).count()) > 0) return true;
    if ((await page.locator(`${boxSel} [data-testid="stage-player"]`).count()) === 0) return false;
    await page.waitForTimeout(250);
  }
  return false;
}

/**
 * 가짜 유튜브 연결 스크립트 — 유튜브는 CI(데이터센터 IP)에서 재생을 거절하므로, 소리 조종을 끝까지 보려면
 * 플레이어를 우리가 쥐어야 한다. `iframe_api` 응답만 바꾸고, 플레이어는 **진짜 <audio> 요소**(무음 WAV 되풀이)다.
 * 앱 코드는 그대로다 — LoopPlayer 가 이 플레이어에 mute · unMute · isMuted 를 부른다.
 * `window.__blockUnmute = true` 면 브라우저가 소리를 막은 것처럼 unMute 때 재생을 멈춘다.
 */
const FAKE_IFRAME_API = `
(() => {
  const wav = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
  const players = (window.__fakePlayers = []);
  class Player {
    constructor(host, opts) {
      this.opts = opts; this.calls = []; this.alive = true; this.t0 = Date.now(); this.state = -1;
      this.el = document.createElement("audio");
      this.el.src = wav; this.el.loop = true; this.el.muted = true;
      this.el.setAttribute("data-fake-yt", opts.videoId);
      host.replaceWith(this.el);
      players.push(this);
      setTimeout(() => { if (this.alive) opts.events.onReady({ target: this }); }, 50);
    }
    emit(state) { this.state = state; if (this.alive) this.opts.events.onStateChange({ target: this, data: state }); }
    playVideo() { this.calls.push("playVideo"); this.el.play().catch(() => {}); setTimeout(() => this.emit(1), 30); }
    pauseVideo() { this.calls.push("pauseVideo"); this.emit(2); }
    mute() { this.calls.push("mute"); this.el.muted = true; }
    unMute() {
      this.calls.push("unMute");
      if (window.__blockUnmute) { this.el.pause(); this.state = 2; return; }
      this.el.muted = false;
    }
    isMuted() { return this.el.muted; }
    getPlayerState() { return this.state; }
    seekTo() { this.calls.push("seekTo"); }
    getCurrentTime() { return this.opts.playerVars.start + ((Date.now() - this.t0) / 1000) % 50; }
    destroy() { this.calls.push("destroy"); this.alive = false; this.mutedAtDestroy = this.el.muted; this.el.remove(); }
  }
  window.YT = { Player, PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 } };
  if (window.onYouTubeIframeAPIReady) window.onYouTubeIframeAPIReady();
})();
`;

async function useFakeYouTube(page: Page): Promise<void> {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "application/javascript", body: FAKE_IFRAME_API }),
  );
}

interface FakePlayerInfo {
  alive: boolean;
  muted: boolean;
  state: number;
  calls: string[];
  mutedAtDestroy: boolean | null;
}
interface FakePlayerRaw {
  alive: boolean;
  el: HTMLAudioElement;
  state: number;
  calls: string[];
  mutedAtDestroy?: boolean;
}
const fakePlayers = (page: Page): Promise<FakePlayerInfo[]> =>
  page.evaluate(() =>
    ((window as unknown as { __fakePlayers?: FakePlayerRaw[] }).__fakePlayers ?? []).map((p) => ({
      alive: p.alive,
      muted: p.el.muted,
      state: p.state,
      calls: [...p.calls],
      mutedAtDestroy: p.mutedAtDestroy ?? null,
    })),
  );
/** 살아 있고 소리가 나는 플레이어 수 — 0 이면 화면에 소리가 남지 않았다. */
const audibleCount = async (page: Page) => (await fakePlayers(page)).filter((p) => p.alive && !p.muted).length;
const aliveCount = async (page: Page) => (await fakePlayers(page)).filter((p) => p.alive).length;
/** 팬이 플레이어의 스피커 버튼을 누른 것처럼 — 살아 있는 플레이어의 소리를 끄거나 켠다. */
const fanSetsMuted = (page: Page, muted: boolean) =>
  page.evaluate((m) => {
    const list = (window as unknown as { __fakePlayers: FakePlayerRaw[] }).__fakePlayers;
    list.filter((p) => p.alive)[0].el.muted = m;
  }, muted);
/** 실제처럼 페이지를 한 번 누른다 — 무대 제목 글자(선택이 아니다). */
const pressPageOnce = (page: Page) => page.locator('[data-stage-layer="guide"] h1').click();

test.describe("STAGE-FIX-1 매치 무대 세 가지 고침", () => {
  test.skip(!process.env.PREVIEW_URL, "PREVIEW_URL not set — STAGE-FIX-1 E2E runs in CI");

  test.beforeAll(async () => {
    await cleanup().catch(() => {});
    await seedTournament();
  });
  test.afterAll(async () => cleanup());

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem("wc48:arena:intro:v1", "1");
      } catch {
        /* 저장소가 막힌 환경 */
      }
    });
    await resetVoterProgress();
  });

  // ── ① 칸 크기 ────────────────────────────────────────────────────────────
  test.describe("① 칸 크기 1710×860", () => {
    test.use({ viewport: { width: 1710, height: 860 } });

    test("평소 칸 640×360 · 재생 칸 768×432 · 이름 버튼 첫 화면 안 · 배너는 내리면 보인다", async ({ page }, testInfo) => {
      await openStage(page);
      await page.mouse.move(5, 5);
      const l = await rect(page, '[data-testid="stage-box-L"]');
      const r = await rect(page, '[data-testid="stage-box-R"]');
      expect([l.w, l.h, r.w, r.h]).toEqual([640, 360, 640, 360]);
      for (const id of ["vote-left", "vote-right"]) {
        const b = await rect(page, `[data-testid="${id}"]`);
        expect(b.y + b.h, `${id} 아래 끝이 첫 화면 안`).toBeLessThanOrEqual(860);
      }
      await shot(page, testInfo, "stage-fix1-1710x860");
      await page.hover('[data-testid="stage-box-L"]');
      await expect.poll(async () => (await rect(page, '[data-testid="stage-box-L"]')).w).toBe(768);
      const big = await rect(page, '[data-testid="stage-box-L"]');
      expect([big.w, big.h]).toEqual([768, 432]);
      const name = await rect(page, '[data-testid="vote-left"]');
      expect(name.y + name.h, "재생 칸이 커져도 이름 버튼은 첫 화면 안").toBeLessThanOrEqual(860);
      await page.mouse.move(5, 5);
      await expectBannerReachable(page, 860);
    });
  });

  test.describe("① 칸 크기 1536×730", () => {
    test.use({ viewport: { width: 1536, height: 730 } });

    test("평소 칸이 옛 값(388×218)보다 크다 · 16:9 · 이름 버튼 첫 화면 안 · 배너는 내리면 보인다", async ({ page }, testInfo) => {
      await openStage(page);
      await page.mouse.move(5, 5);
      const l = await rect(page, '[data-testid="stage-box-L"]');
      testInfo.annotations.push({ type: "실측", description: `1536×730 평소 칸 ${l.w}×${l.h}` });
      expect(l.w, "옛 계산 388 보다 커야 한다").toBeGreaterThan(480);
      expect(l.w).toBeLessThanOrEqual(640);
      expect(Math.abs(l.h - (l.w * 9) / 16)).toBeLessThanOrEqual(1);
      await page.hover('[data-testid="stage-box-L"]');
      await page.waitForTimeout(600);
      const big = await rect(page, '[data-testid="stage-box-L"]');
      expect(big.h, "재생 칸 세로 200 이상").toBeGreaterThanOrEqual(200);
      for (const id of ["vote-left", "vote-right"]) {
        const b = await rect(page, `[data-testid="${id}"]`);
        expect(b.y + b.h, `${id} 아래 끝이 첫 화면 안`).toBeLessThanOrEqual(730);
      }
      await shot(page, testInfo, "stage-fix1-1536x730");
      await page.mouse.move(5, 5);
      await expectBannerReachable(page, 730);
    });

    test("결승 — 세 칸 426×240 · 이름 버튼 첫 화면 안", async ({ page }, testInfo) => {
      await seedRound1Votes(24);
      await seedLaterRounds();
      await page.goto(`/arena/${TID}?lang=ko`);
      await dismissCookieBanner(page);
      await expect(page.getByTestId("final-stage")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('[data-stage-ready="true"]')).toBeVisible({ timeout: 15_000 });
      await page.mouse.move(5, 5);
      for (const side of ["L", "M", "R"]) {
        const b = await rect(page, `[data-testid="stage-box-${side}"]`);
        expect([b.w, b.h]).toEqual([426, 240]);
      }
      for (const id of ["vote-left", "vote-mid", "vote-right"]) {
        const b = await rect(page, `[data-testid="${id}"]`);
        expect(b.y + b.h, `${id} 아래 끝이 첫 화면 안`).toBeLessThanOrEqual(730);
      }
      await shot(page, testInfo, "stage-fix1-final-1536x730");
    });
  });

  test.describe("① 휴대폰 세로 390×844 — 변화 없음", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("상하 두 칸 320×180 그대로", async ({ page }, testInfo) => {
      await openStage(page);
      const l = await rect(page, '[data-testid="stage-box-L"]');
      const r = await rect(page, '[data-testid="stage-box-R"]');
      expect([l.w, l.h, r.w, r.h]).toEqual([320, 180, 320, 180]);
      await shot(page, testInfo, "stage-fix1-390x844");
    });
  });

  // ── ② 소리 · ③ 1분 · ④ 소리가 남지 않는다 ──────────────────────────────────
  test.describe("② 소리 · ③ 1분 · ④ 화면이 바뀐 뒤", () => {
    test.use({ viewport: { width: 1536, height: 730 } });

    test("③ 저장된 end = start+15 인 엔트리도 무대 구간은 start ~ start+60", async ({ page }) => {
      await openStage(page);
      await page.hover('[data-testid="stage-box-L"]');
      const player = page.locator('[data-testid="stage-box-L"] [data-testid="loop-player"]');
      await expect(player).toHaveCount(1);
      await expect(player).toHaveAttribute("data-range", `${START}-${START + 60}`);
      // 플레이어에 넘긴 값도 같다 — iframe 주소의 start · end.
      const iframe = page.locator(`[data-testid="stage-box-L"] ${YT_IFRAME}`);
      const hasIframe = await iframe
        .waitFor({ state: "attached", timeout: 15_000 })
        .then(() => true)
        .catch(() => false);
      if (hasIframe) {
        const src = (await iframe.getAttribute("src")) ?? "";
        expect(src).toContain(`start=${START}`);
        expect(src).toContain(`end=${START + 60}`);
        expect(src).toContain("mute=1"); // 무음으로 시작한다
      }
    });

    test("② 한 번 누른 뒤 소리가 켜진다 · ④-① 옆 칸으로 옮기면 앞 칸 플레이어는 사라진다", async ({ page }, testInfo) => {
      // 무대 열기(최대 45초) + 소리 기다리기(15초) + 뒤 확인이 30초 기본 제한을 넘을 수 있다.
      test.setTimeout(90_000);
      await openStage(page);
      // 누르기 전 — 호버만으로는 소리를 켜지 않는다(누름이 없다).
      const activatedBefore = await page.evaluate(
        () => (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? null,
      );
      testInfo.annotations.push({ type: "누르기 전 hasBeenActive", description: String(activatedBefore) });

      // 실제처럼 페이지를 한 번 누른다 — 영상 칸(마우스 클릭은 선택이 아니다).
      await page.click('[data-testid="stage-box-L"]');
      expect(
        await page.evaluate(
          () => (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive,
        ),
      ).toBe(true);
      await page.hover('[data-testid="stage-box-L"]');
      await expect(page.locator('[data-testid="stage-box-L"] [data-testid="stage-player"]')).toHaveCount(1);

      const on = await waitSoundOn(page, "L");
      testInfo.annotations.push({ type: "소리", description: on ? "켜짐(isMuted=false)" : "유튜브가 재생을 거절하거나 15초 안에 재생하지 않음" });
      test.skip(!on, "유튜브가 이 실행 환경(데이터센터 IP)에서 재생을 거절하거나 붙잡아 두었다 — 소리 단언은 사전 점검 표의 실측으로 본다");
      await expect(page.locator(SOUND_ON)).toHaveCount(1);
      await shot(page, testInfo, "stage-fix1-sound-on");

      // ④-① 포커스 이동 — 앞 칸의 플레이어(소리)는 사라지고, 소리 나는 플레이어는 많아야 하나.
      await page.hover('[data-testid="stage-box-R"]');
      await expect(stage(page)).toHaveAttribute("data-stage-status", "focusR");
      await expect(page.locator('[data-testid="stage-box-L"] [data-testid="loop-player"]')).toHaveCount(0);
      await expect(page.locator(`[data-testid="stage-box-L"] ${YT_IFRAME}`)).toHaveCount(0);
      for (let i = 0; i < 8; i++) {
        expect(await page.locator(SOUND_ON).count()).toBeLessThanOrEqual(1);
        expect(await page.locator(YT_IFRAME).count()).toBeLessThanOrEqual(1);
        await page.waitForTimeout(250);
      }
    });

    test("④-② 선택 뒤 다음 매치 — 앞 매치의 플레이어가 남지 않는다", async ({ page }) => {
      await openStage(page);
      const [m0Left] = seededRound1Ids();
      await page.click('[data-testid="stage-box-L"]');
      await page.hover('[data-testid="stage-box-L"]');
      await expect(page.locator('[data-testid="stage-player"]')).toHaveCount(1);
      await page.waitForTimeout(2500);
      await page.getByTestId("vote-left").click();
      await page.mouse.move(5, 5); // 다음 매치에서 어느 칸도 포커스하지 않게
      await expect(page.getByTestId("vote-left")).not.toContainText(nameOf(m0Left), { timeout: 15_000 });
      await expect(page.locator(SOUND_ON)).toHaveCount(0);
      await expect(page.locator('[data-testid="loop-player"]')).toHaveCount(0);
      await expect(page.locator(YT_IFRAME)).toHaveCount(0);
    });

    test("④-③ 라운드 전환 안내 — 플레이어가 하나도 없다", async ({ page }, testInfo) => {
      await seedRound1Votes(23);
      await openStage(page);
      await page.click('[data-testid="stage-box-L"]');
      await page.hover('[data-testid="stage-box-L"]');
      await expect(page.locator('[data-testid="stage-player"]')).toHaveCount(1);
      await page.waitForTimeout(2500);
      await page.getByTestId("vote-left").click();
      await expect(page.getByTestId("round-transition")).toBeVisible({ timeout: 20_000 });
      await expect(page.locator(SOUND_ON)).toHaveCount(0);
      await expect(page.locator('[data-testid="loop-player"]')).toHaveCount(0);
      await expect(page.locator(YT_IFRAME)).toHaveCount(0);
      await shot(page, testInfo, "stage-fix1-round-transition-no-player");
    });

    test("④-④ 결승 선택 뒤 완주 화면 — 플레이어가 하나도 없다", async ({ page }, testInfo) => {
      await seedRound1Votes(24);
      await seedLaterRounds();
      await page.goto(`/arena/${TID}?lang=ko`);
      await dismissCookieBanner(page);
      await expect(page.getByTestId("final-stage")).toBeVisible({ timeout: 30_000 });
      await page.click('[data-testid="stage-box-M"]');
      await page.hover('[data-testid="stage-box-M"]');
      await expect(page.locator('[data-testid="stage-player"]')).toHaveCount(1);
      expect(await page.locator(SOUND_ON).count()).toBeLessThanOrEqual(1);
      await page.waitForTimeout(2500);
      await page.getByTestId("vote-mid").click();
      await expect(page.locator('[data-arena-surface="champion"]')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator(SOUND_ON)).toHaveCount(0);
      await expect(page.locator('[data-testid="loop-player"]')).toHaveCount(0);
      await expect(page.locator(YT_IFRAME)).toHaveCount(0);
      await shot(page, testInfo, "stage-fix1-complete-no-player");
    });
  });

  // ── ② 소리 — 플레이어를 우리가 쥔 판(가짜 연결 스크립트 · 진짜 audio 요소) ───────────────────
  // 유튜브가 재생을 거절하는 실행 환경에서도 소리 조종을 끝까지 단언한다. 누름은 실제 클릭이다.
  test.describe("② 소리 조종 — 한 번 누른 뒤 · 막힘 · 팬이 끔 · 화면이 바뀐 뒤", () => {
    test.use({ viewport: { width: 1536, height: 730 } });

    test("누르기 전에는 무음으로 돈다 → 한 번 누른 뒤 isMuted() == false · 재생은 계속", async ({ page }) => {
      await useFakeYouTube(page);
      await openStage(page);
      // 누르기 전 — 호버만. (동의 바를 닫는 클릭이 있었으면 이미 누른 것이므로 이 단계는 건너뛴다.)
      const activeBefore = await page.evaluate(
        () => (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? false,
      );
      await page.hover('[data-testid="stage-box-L"]');
      await expect.poll(() => aliveCount(page)).toBe(1);
      if (!activeBefore) {
        await page.waitForTimeout(1500);
        const [p] = (await fakePlayers(page)).filter((x) => x.alive);
        expect(p.muted, "누름이 없으면 무음").toBe(true);
        expect(p.calls, "누름이 없으면 unMute 를 부르지 않는다").not.toContain("unMute");
        expect(p.state, "무음으로 재생 중").toBe(1);
        await expect(page.locator('[data-testid="loop-player"]')).toHaveAttribute("data-sound", "muted");
      }
      await page.mouse.move(5, 5);
      await pressPageOnce(page);
      await page.hover('[data-testid="stage-box-L"]');
      await expect(page.locator(SOUND_ON)).toHaveCount(1, { timeout: 10_000 });
      const live = (await fakePlayers(page)).filter((x) => x.alive);
      expect(live).toHaveLength(1);
      expect(live[0].muted, "isMuted() == false").toBe(false);
      expect(live[0].state, "재생 중").toBe(1);
      expect(live[0].calls[0], "무음으로 시작한다").toBe("mute");
      // 유예(1.5초)가 지나도 그대로 소리가 난다.
      await page.waitForTimeout(2200);
      expect(await audibleCount(page)).toBe(1);
    });

    test("브라우저가 소리를 막으면 무음으로 계속 돈다 — 멈춘 채 남지 않는다", async ({ page }) => {
      await useFakeYouTube(page);
      await page.addInitScript(() => {
        (window as unknown as { __blockUnmute: boolean }).__blockUnmute = true;
      });
      await openStage(page);
      await pressPageOnce(page);
      await page.hover('[data-testid="stage-box-L"]');
      await expect
        .poll(async () => (await fakePlayers(page)).filter((x) => x.alive)[0]?.calls.includes("unMute") ?? false)
        .toBe(true);
      await page.waitForTimeout(1200);
      const [p] = (await fakePlayers(page)).filter((x) => x.alive);
      expect(p.muted, "무음으로 돌아갔다").toBe(true);
      expect(p.state, "재생 중(멈춘 채 남지 않음)").toBe(1);
      expect(p.calls.filter((c) => c === "unMute"), "막힌 플레이어는 다시 켜지 않는다").toHaveLength(1);
      await expect(page.locator('[data-testid="loop-player"]')).toHaveAttribute("data-sound", "muted");
    });

    test("팬이 소리를 끄면 다음 칸 · 다음 매치에서도 무음 — 팬이 다시 켜면 다시 난다", async ({ page }) => {
      await useFakeYouTube(page);
      await openStage(page);
      const [m0Left] = seededRound1Ids();
      await pressPageOnce(page);
      await page.hover('[data-testid="stage-box-L"]');
      await expect(page.locator(SOUND_ON)).toHaveCount(1, { timeout: 10_000 });
      await page.waitForTimeout(2000); // 유예가 지난 뒤
      await fanSetsMuted(page, true);
      await expect(page.locator(SOUND_ON)).toHaveCount(0);
      await page.waitForTimeout(600);
      // 옆 칸 — 새 플레이어도 무음, unMute 를 부르지 않는다.
      await page.hover('[data-testid="stage-box-R"]');
      await expect(stage(page)).toHaveAttribute("data-stage-status", "focusR");
      await page.waitForTimeout(2500);
      let live = (await fakePlayers(page)).filter((x) => x.alive);
      expect(live).toHaveLength(1);
      expect(live[0].muted).toBe(true);
      expect(live[0].calls).not.toContain("unMute");
      // 다음 매치 — 여전히 무음.
      await page.getByTestId("vote-right").click();
      await expect(page.getByTestId("vote-left")).not.toContainText(nameOf(m0Left), { timeout: 15_000 });
      await page.hover('[data-testid="stage-box-L"]');
      await expect.poll(() => aliveCount(page)).toBe(1);
      await page.waitForTimeout(2500);
      live = (await fakePlayers(page)).filter((x) => x.alive);
      expect(live).toHaveLength(1);
      expect(live[0].muted, "다음 매치에서도 무음").toBe(true);
      expect(live[0].calls).not.toContain("unMute");
      // 팬이 다시 켠다 → 옆 칸에서는 소리가 난다.
      await fanSetsMuted(page, false);
      await expect(page.locator(SOUND_ON)).toHaveCount(1);
      await page.waitForTimeout(600);
      await page.hover('[data-testid="stage-box-R"]');
      await expect(page.locator(`[data-testid="stage-box-R"] ${SOUND_ON}`)).toHaveCount(1, { timeout: 10_000 });
    });

    test("화면이 바뀐 뒤 소리가 남지 않는다 — ① 칸 포커스 이동 ② 다음 매치", async ({ page }) => {
      await useFakeYouTube(page);
      await openStage(page);
      const [m0Left] = seededRound1Ids();
      await pressPageOnce(page);
      await page.hover('[data-testid="stage-box-L"]');
      await expect(page.locator(SOUND_ON)).toHaveCount(1, { timeout: 10_000 });
      // ① 옆 칸으로 — 앞 플레이어는 소리를 끄고 없어진다. 소리 나는 플레이어는 하나.
      await page.hover('[data-testid="stage-box-R"]');
      await expect(page.locator(`[data-testid="stage-box-R"] ${SOUND_ON}`)).toHaveCount(1, { timeout: 10_000 });
      let all = await fakePlayers(page);
      expect(all[0].alive, "앞 칸 플레이어는 없어졌다").toBe(false);
      expect(all[0].mutedAtDestroy, "없애기 전에 소리를 껐다").toBe(true);
      expect(all[0].calls.slice(-2)).toEqual(["mute", "destroy"]);
      expect(await audibleCount(page)).toBe(1);
      // ② 선택 → 다음 매치. 어느 칸도 포커스하지 않으면 소리 나는 플레이어 0.
      await page.getByTestId("vote-right").click();
      await page.mouse.move(5, 5);
      await expect(page.getByTestId("vote-left")).not.toContainText(nameOf(m0Left), { timeout: 15_000 });
      await expect.poll(() => audibleCount(page)).toBe(0);
      await expect.poll(() => aliveCount(page)).toBe(0);
      all = await fakePlayers(page);
      for (const p of all) expect(p.mutedAtDestroy, "없어진 플레이어는 모두 소리를 끄고 없어졌다").toBe(true);
    });

    test("화면이 바뀐 뒤 소리가 남지 않는다 — ③ 라운드 전환 안내", async ({ page }) => {
      await useFakeYouTube(page);
      await seedRound1Votes(23);
      await openStage(page);
      await pressPageOnce(page);
      await page.hover('[data-testid="stage-box-L"]');
      await expect(page.locator(SOUND_ON)).toHaveCount(1, { timeout: 10_000 });
      await page.getByTestId("vote-left").click();
      await expect(page.getByTestId("round-transition")).toBeVisible({ timeout: 20_000 });
      expect(await audibleCount(page), "라운드 전환 안내에서 소리 나는 플레이어 0").toBe(0);
      expect(await aliveCount(page)).toBe(0);
      await expect(page.locator("audio[data-fake-yt]")).toHaveCount(0);
    });

    test("화면이 바뀐 뒤 소리가 남지 않는다 — ④ 결승 선택 뒤 완주 화면", async ({ page }) => {
      await useFakeYouTube(page);
      await seedRound1Votes(24);
      await seedLaterRounds();
      await page.goto(`/arena/${TID}?lang=ko`);
      await dismissCookieBanner(page);
      await expect(page.getByTestId("final-stage")).toBeVisible({ timeout: 30_000 });
      await pressPageOnce(page);
      await page.hover('[data-testid="stage-box-M"]');
      await expect(page.locator(SOUND_ON)).toHaveCount(1, { timeout: 10_000 });
      expect(await audibleCount(page), "결승도 소리 나는 플레이어는 하나").toBe(1);
      await page.getByTestId("vote-mid").click();
      await expect(page.locator('[data-arena-surface="champion"]')).toBeVisible({ timeout: 30_000 });
      expect(await audibleCount(page), "완주 화면에서 소리 나는 플레이어 0").toBe(0);
      expect(await aliveCount(page)).toBe(0);
      await expect(page.locator("audio[data-fake-yt]")).toHaveCount(0);
    });
  });
});
