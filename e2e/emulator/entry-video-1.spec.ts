/**
 * ENTRY-VIDEO-1 — 사라진 영상: 같은 엔트리의 영상만 바꾸기 (지시서 §5 완료 기준 · §11 E2E · 에뮬레이터).
 *
 *   ① 시험 대회(e2e: true · 영상 대회)에서 관리자 [영상 바꾸기] → 매치 무대(이미 시작한 판) · 차트 · 피치 차트 칸 ·
 *      크라운 카드 화면 · 카드 공유 그림(서버 PNG)에 새 영상 · 새 썸네일. 기록 · 점수 · 순위는 바뀌기 전과 같다(숫자 비교 표 →
 *      outputs/entry-video-1-evidence/numbers.md). 판은 끝까지 간다.
 *   ② 저장 거절 — 재생이 막힌 영상(서버 판정 빨강) · 없는 영상 · 유튜브가 아닌 주소 · 우리 사이트 안에서 플레이어가 막힘(오류 150)
 *   ③ 내린 엔트리 줄 · 이미지 대회에는 [영상 바꾸기]가 없다
 *
 * 바깥 사이트는 부르지 않는다: 유튜브 데이터 API = 가짜 서버(9314 · YT_API_BASE) · 서버 카드 썸네일 = 가짜 서버(9312 ·
 * YT_THUMB_BASE) · 화면 썸네일 = page.route 시험 그림 · 유튜브 플레이어 = 가짜 iframe_api.
 */
import { createRequire } from "node:module";
import { createServer, type Server } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as admin from "firebase-admin";
import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  ADMIN_UID,
  FIXTURE_48,
  adminApp,
  collectConsoleErrors,
  db,
  dismissConsent,
  expectNoConsoleErrors,
  resetEmulators,
  seedCategories,
  seedImageTournament,
  seedVideoTournament,
  signInAsAdmin,
  stubAiCallables,
  stubYouTubeImages,
  videoIdAt,
} from "./helpers";

const EVIDENCE = join(__dirname, "..", "..", "outputs", "entry-video-1-evidence");
mkdirSync(EVIDENCE, { recursive: true });
const shot = (name: string) => join(EVIDENCE, name);

const NEW_ID = "newVideo001";
const BLOCKED_ID = "blockedVid1"; // 서버 판정 빨강(바깥 재생 꺼짐)
const MISSING_ID = "missingVid1"; // 유튜브에 없음
const EMBED_OFF_ID = "embedOff150"; // 서버 판정은 통과 · 우리 사이트 플레이어가 오류 150

const THUMB_PORT = 9312;
const API_PORT = 9314;
let thumbServer: Server;
let apiServer: Server;
const thumbHits: string[] = [];
const apiHits: string[] = [];

test.beforeAll(async () => {
  // 가짜 유튜브 썸네일 — 새 영상은 시험 그림 06(다른 색), 나머지는 01.
  thumbServer = createServer((req, res) => {
    const m = /^\/vi\/([A-Za-z0-9_-]{11})\/[a-z0-9]+\.jpg/.exec(req.url ?? "");
    if (!m) {
      res.writeHead(404);
      res.end();
      return;
    }
    thumbHits.push(m[1]);
    const body = readFileSync(FIXTURE_48[m[1] === NEW_ID ? 5 : 0]);
    res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": body.length });
    res.end(body);
  });
  await new Promise<void>((r) => thumbServer.listen(THUMB_PORT, "127.0.0.1", () => r()));

  // 가짜 YouTube Data API videos.list — 편집기 검수기와 [영상 바꾸기] 서버 확인이 같이 부른다.
  apiServer = createServer((req, res) => {
    const u = new URL(req.url ?? "/", `http://127.0.0.1:${API_PORT}`);
    if (u.pathname !== "/videos") {
      res.writeHead(404);
      res.end();
      return;
    }
    const ids = (u.searchParams.get("id") ?? "").split(",").filter(Boolean);
    apiHits.push(...ids);
    const items = ids
      .filter((id) => id !== MISSING_ID)
      .map((id) => ({
        id,
        status: { embeddable: id !== BLOCKED_ID, privacyStatus: "public", uploadStatus: "processed" },
        contentDetails: { duration: "PT2M59S" },
        snippet: { title: `시험 영상 ${id}`, channelTitle: "The CHOOM", liveBroadcastContent: "none" },
      }));
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ items }));
  });
  await new Promise<void>((r) => apiServer.listen(API_PORT, "127.0.0.1", () => r()));
});

test.afterAll(async () => {
  console.log(`[ENTRY-VIDEO-1] 가짜 썸네일 ${thumbHits.length}번 · 가짜 videos.list id ${apiHits.length}개 (진짜 유튜브 0번)`);
  for (const s of [thumbServer, apiServer]) {
    await new Promise<void>((r) => {
      s.closeAllConnections();
      s.close(() => r());
    });
  }
});

test.beforeEach(async () => {
  await resetEmulators();
  await seedCategories();
});

// ── 공용 ─────────────────────────────────────────────────────────────────────

/**
 * 가짜 유튜브 플레이어 — 진짜 iframe_api 대신. `embedOff150` 은 준비 뒤 오류 150(바깥 사이트 재생 막힘)을 낸다.
 * 그 밖의 영상은 준비만 하고 조용히 있는다(재생 상태를 흉내 내지 않는다).
 */
async function fakeYouTubePlayer(page: Page): Promise<void> {
  await page.route(/youtube(-nocookie)?\.com\/embed/, (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.route(/youtube\.com\/s\/player/, (route) => route.fulfill({ contentType: "application/javascript", body: "" }));
  await page.route(/youtube\.com\/iframe_api/, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `(() => {
        function Player(el, opts) {
          const target = this;
          const noop = () => {};
          Object.assign(target, { playVideo: noop, pauseVideo: noop, mute: noop, unMute: noop, isMuted: () => true,
            getPlayerState: () => -1, seekTo: noop, getCurrentTime: () => 0, destroy: noop });
          setTimeout(() => {
            opts.events && opts.events.onReady && opts.events.onReady({ target });
            if (opts.videoId === ${JSON.stringify(EMBED_OFF_ID)}) opts.events && opts.events.onError && opts.events.onError({ target, data: 150 });
          }, 30);
        }
        window.YT = { Player, PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 } };
        window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();
      })();`,
    }),
  );
}

async function newPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await stubYouTubeImages(p);
  await fakeYouTubePlayer(p);
  return p;
}

async function pngPixel(path: string, x = 100, y = 100): Promise<number[]> {
  const [png] = await adminApp().storage().bucket().file(path).download();
  const requireFn = createRequire(join(__dirname, "..", "..", "functions", "package.json"));
  const { createCanvas, loadImage } = requireFn("canvas");
  const img = await loadImage(png);
  const c = createCanvas(img.width, img.height);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  return Array.from(ctx.getImageData(x, y, 1, 1).data as Uint8ClampedArray);
}

async function completeRunFor(voter: string, tournamentId: string, championId: string, runIndex = 1) {
  const pid = runIndex === 1 ? `${voter}_${tournamentId}` : `${voter}_${tournamentId}_r${runIndex}`;
  const ref = db().collection("roundProgress").doc(pid);
  await ref.set({ userId: voter, tournamentId, runIndex, complete: false, championId: null });
  await ref.update({ complete: true, championId });
}

async function waitCard(voter: string, tournamentId: string, runIndex = 1): Promise<{ id: string; path: string; url: string }> {
  const id = runIndex === 1 ? `${voter}_${tournamentId}` : `${voter}_${tournamentId}_r${runIndex}`;
  let url = "";
  await expect
    .poll(async () => {
      url = ((await db().collection("crown_cards").doc(id).get()).get("imageUrl") as string | undefined) ?? "";
      return Boolean(url);
    }, { timeout: 60_000 })
    .toBe(true);
  return { id, path: decodeURIComponent(url.split("/o/")[1].split("?")[0]), url };
}

/** 차트 캐시 — 그 엔트리 1위 · 다른 엔트리 2위(점수 · 세 비율 · 판 수를 비교 표에 쓴다). */
async function seedChart(tournamentId: string, rows: { contestantId: string; n: number; crownScore: number }[]) {
  await db().collection("ranking_cache").doc(tournamentId).set({
    tournamentId,
    rankings: rows.map((r, i) => ({
      rank: i + 1,
      contestantId: r.contestantId,
      name: `엔트리${String(r.n).padStart(2, "0")}`,
      videoId: videoIdAt(r.n - 1),
      crownScore: r.crownScore,
      placementRate: 0.29130434782608694 - i / 10,
      winRate: 0.17391304347826086 - i / 20,
      shareRate: 0.7397260273972602 - i / 10,
    })),
    generationSequence: 3,
    runsTotal: 230,
    generatedAt: admin.firestore.Timestamp.now(),
    previousGeneratedAt: null,
  });
  await db().collection("ranking_accum").doc(tournamentId).set({ tournamentId, runs: 230, entries: { [rows[0].contestantId]: { wins: 40 } } });
}

async function enterStage(fan: Page, tournamentId: string): Promise<number> {
  await fan.goto(`/arena/${tournamentId}?lang=ko`);
  await dismissConsent(fan);
  await expect(fan.getByTestId("vote-left")).toBeVisible({ timeout: 30_000 });
  const intro = fan.getByTestId("arena-intro");
  if (await intro.isVisible()) await fan.getByTestId("arena-intro-start").click();
  await expect(intro).toHaveCount(0);
  const name = (await fan.getByTestId("vote-left").innerText()).trim();
  return Number(/엔트리(\d+)/.exec(name)?.[1]);
}

async function openVideoDialog(lab: Page, tournamentId: string) {
  await stubAiCallables(lab);
  await lab.goto("/admin/lab?lang=ko");
  await signInAsAdmin(lab);
  await dismissConsent(lab);
  const open = lab.getByTestId(`takedown-open-${tournamentId}`);
  await expect(open).toHaveText("영상 내리기", { timeout: 30_000 });
  await open.click();
  await expect(lab.getByTestId("takedown-dialog")).toBeVisible();
}

/** 기록 · 점수 · 순위 — 바꾸기 전후를 같은 모양으로 읽는다. */
async function numbers(tournamentId: string, contestantId: string, cardId: string) {
  const cache = (await db().collection("ranking_cache").doc(tournamentId).get()).data()!;
  const row = (cache.rankings as Record<string, unknown>[]).find((r) => r.contestantId === contestantId)!;
  const c = (await db().collection("contestants").doc(contestantId).get()).data()!;
  const card = (await db().collection("crown_cards").doc(cardId).get()).data()!;
  const votes = await db().collection("votes").where("tournamentId", "==", tournamentId).get();
  return {
    "차트 등수": row.rank,
    "Crown Score": row.crownScore,
    "순위점수율": row.placementRate,
    "우승율": row.winRate,
    "점유율": row.shareRate,
    "차트 판 수(runsTotal)": cache.runsTotal,
    "선택 기록 수(votes)": votes.size,
    "누적 집계(ranking_accum)": JSON.stringify((await db().collection("ranking_accum").doc(tournamentId).get()).data()),
    "엔트리 이름": c.name,
    "칸 번호(order)": c.order,
    "크라운 카드 주인": card.voterUid,
    "크라운 카드 Champion": card.championContestantId,
    "무대 영상 번호": (c.media as { embed?: { videoId?: string } }).embed?.videoId ?? "",
    "차트 줄 영상 번호": row.videoId,
  };
}

// ── ① 바꾸기 → 모든 자리에 새 영상 · 기록은 그대로 ──────────────────────────────

test("① [영상 바꾸기] → 무대(이미 시작한 판) · 차트 · 피치 차트 칸 · 크라운 카드에 새 영상 · 기록 · 점수 · 순위는 그대로", async ({ browser }) => {
  test.setTimeout(300_000);
  const { id, contestantIds } = await seedVideoTournament("evT1");
  await db().collection("tournaments").doc(id).update({ e2e: true, mediaKind: "video" });

  // 팬이 먼저 판을 시작한다 — 왼쪽 엔트리를 바꿀 엔트리로
  const fan = await newPage(browser);
  const fanErrors = collectConsoleErrors(fan);
  const n = await enterStage(fan, id);
  const target = contestantIds[n - 1];
  const oldId = videoIdAt(n - 1);
  const other = contestantIds[n === 1 ? 1 : 0];
  await expect(fan.getByTestId("stage-box-L").getByTestId("stage-poster").locator("img")).toHaveAttribute("src", new RegExp(oldId));
  // 선택 하나는 바꾸기 전에 해 둔다(기록 수 비교용)
  await db().collection("votes").add({ tournamentId: id, winnerId: target, loserId: other, voterUid: "fanX", createdAt: admin.firestore.Timestamp.now() });

  await seedChart(id, [
    { contestantId: target, n, crownScore: 391 },
    { contestantId: other, n: n === 1 ? 2 : 1, crownScore: 300 },
  ]);
  await completeRunFor(ADMIN_UID, id, target);
  const card = await waitCard(ADMIN_UID, id);
  const cardBefore = await pngPixel(card.path);

  const chart = await newPage(browser);
  await chart.goto(`/arena/${id}/ranking?lang=ko`);
  const chartAv = chart.getByTestId("rank-row").first().locator(".rank-av img");
  await expect(chartAv).toHaveAttribute("src", new RegExp(oldId), { timeout: 30_000 });
  const pitch = await newPage(browser);
  await pitch.goto("/pitch?lang=ko");
  const pitchAv = pitch.locator(".pitch .charts-box img").first();
  await expect(pitchAv).toHaveAttribute("src", new RegExp(oldId), { timeout: 30_000 });
  // 관리자 창을 먼저 연다 — 크라운 카드 화면은 카드 주인(관리자)이 로그인한 같은 창 묶음에서 본다(내리기 시험과 같음).
  const lab = await newPage(browser);
  const labErrors = collectConsoleErrors(lab);
  await openVideoDialog(lab, id);
  const cardPage = await lab.context().newPage();
  await stubYouTubeImages(cardPage);
  await fakeYouTubePlayer(cardPage);
  await cardPage.goto(`/arena/${id}/champion?run=1&lang=ko`);
  const cardPhoto = cardPage.getByTestId("crown-card-photo");
  await expect(cardPhoto).toHaveAttribute("src", new RegExp(`i\\.ytimg\\.com/vi/${oldId}/`), { timeout: 30_000 });

  const before = await numbers(id, target, card.id);

  // 관리자 [영상 바꾸기]
  await lab.getByTestId(`video-change-pick-${n}`).click();
  const panel = lab.getByTestId("video-change-panel");
  await expect(panel).toContainText("새 유튜브 영상 주소");
  await expect(panel).toContainText("바꾸는 사유 (필수)");
  const save = lab.getByTestId("video-change-save");
  await expect(save).toHaveText("이 영상으로 저장");
  await expect(save).toBeDisabled();
  await lab.getByTestId("video-change-url").fill(`https://www.youtube.com/watch?v=${NEW_ID}&t=60s`);
  await expect(lab.getByTestId("video-change-title")).toHaveText(`시험 영상 ${NEW_ID}`, { timeout: 30_000 });
  await expect(lab.getByTestId("video-change-thumb")).toHaveAttribute("src", new RegExp(`/vi/${NEW_ID}/`));
  // 미리보기는 주소의 시작 시각부터 15초(대표 결정 (가))
  await expect(lab.getByTestId("video-change-player")).toHaveAttribute("data-start", "60");
  await expect(lab.getByTestId("video-change-player")).toHaveAttribute("data-end", "75");
  await expect(save).toBeEnabled();
  // 사유를 비우면 서버를 부르지 않는다
  await save.click();
  await expect(lab.getByTestId("video-change-reason-error")).toHaveText("간단하게 사유를 적어 주세요.");
  await lab.getByTestId("video-change-reason").fill("올린 계정이 닫혀 영상이 사라짐");
  await lab.getByTestId("takedown-dialog").screenshot({ path: shot("lab-video-change-preview-1440.png") });
  const t0 = Date.now();
  await save.click();
  await expect(lab.getByText("영상을 바꿨어요. 기록과 순위는 그대로예요.")).toBeVisible({ timeout: 30_000 });
  await expectNoConsoleErrors(labErrors);

  // 화면 — 1분 안에 새 영상 · 새 썸네일
  const timings: Record<string, number> = {};
  const within = async (name: string, check: () => Promise<void>) => {
    await check();
    timings[name] = Math.round((Date.now() - t0) / 100) / 10;
    expect(timings[name]).toBeLessThan(60);
  };
  await within("매치 무대(이미 시작한 판)", () =>
    expect(fan.getByTestId("stage-box-L").getByTestId("stage-poster").locator("img")).toHaveAttribute("src", new RegExp(NEW_ID), { timeout: 60_000 }),
  );
  await within("차트(이미 열린 화면은 새로 읽기 뒤)", async () => {
    await chart.reload();
    await expect(chartAv).toHaveAttribute("src", new RegExp(NEW_ID), { timeout: 60_000 });
  });
  await within("피치 차트 칸", async () => {
    await pitch.reload();
    await expect(pitchAv).toHaveAttribute("src", new RegExp(NEW_ID), { timeout: 60_000 });
  });
  await within("크라운 카드 화면", () => expect(cardPhoto).toHaveAttribute("src", new RegExp(`i\\.ytimg\\.com/vi/${NEW_ID}/`), { timeout: 60_000 }));
  await within("카드 공유 그림(서버 PNG 다시 굽기)", async () => {
    await expect
      .poll(async () => (await db().collection("crown_cards").doc(card.id).get()).get("photoChangedAt") !== undefined, { timeout: 60_000 })
      .toBe(true);
  });
  const cardAfter = await pngPixel(card.path);
  expect(cardAfter).not.toEqual(cardBefore);
  expect(thumbHits).toContain(NEW_ID);
  expect(((await db().collection("crown_cards").doc(card.id).get()).get("imageUrl") as string)).toMatch(/&v=\d+$/);

  // 숫자 비교 — 영상 번호 두 줄만 바뀌고 나머지는 같다
  const after = await numbers(id, target, card.id);
  for (const k of Object.keys(before) as (keyof typeof before)[]) {
    if (k === "무대 영상 번호" || k === "차트 줄 영상 번호") continue;
    expect(after[k], k).toEqual(before[k]);
  }
  expect([before["무대 영상 번호"], after["무대 영상 번호"]]).toEqual([oldId, NEW_ID]);
  expect([before["차트 줄 영상 번호"], after["차트 줄 영상 번호"]]).toEqual([oldId, NEW_ID]);
  // 다음 화면 — 판은 끊기지 않는다: 하나 고르면 다음 매치가 온다
  const leftBefore = (await fan.getByTestId("vote-left").innerText()).trim();
  await fan.getByTestId("vote-left").click();
  await expect.poll(async () => (await fan.getByTestId("vote-left").innerText().catch(() => "")).trim(), { timeout: 30_000 }).not.toBe(leftBefore);
  // 바꾼 뒤의 선택도 그대로 기록된다(숫자 비교는 이 선택 전에 읽었다)
  await expect.poll(async () => (await db().collection("votes").where("tournamentId", "==", id).get()).size, { timeout: 30_000 }).toBe(
    Number(before["선택 기록 수(votes)"]) + 1,
  );

  const changes = await db().collection("entry_video_changes").get();
  expect(changes.size).toBe(1);
  expect(changes.docs[0].data()).toMatchObject({ contestantId: target, oldVideoId: oldId, newVideoId: NEW_ID, start: 60, end: 75, byUid: ADMIN_UID });

  const table = [
    "| 항목 | 바꾸기 전 | 바꾼 뒤 | 같은가 |",
    "|---|---|---|---|",
    ...Object.keys(before).map((k) => {
      const b = String(before[k as keyof typeof before]);
      const a = String(after[k as keyof typeof after]);
      return `| ${k} | ${b} | ${a} | ${a === b ? "같음" : "바뀜(의도)"} |`;
    }),
  ].join("\n");
  writeFileSync(shot("numbers.md"), `# ENTRY-VIDEO-1 숫자 비교 — 시험 대회 ${id} · 엔트리${String(n).padStart(2, "0")}\n\n${table}\n`);
  writeFileSync(shot("timings.json"), JSON.stringify({ seconds: timings }, null, 2));
  console.log("[ENTRY-VIDEO-1] 걸린 초", JSON.stringify(timings));
  await fan.screenshot({ path: shot("stage-after-1440.png") });
  await chart.screenshot({ path: shot("chart-after-1440.png") });
  await pitch.locator(".pitch .charts-box").screenshot({ path: shot("pitch-charts-after-1440.png") });
  await cardPage.screenshot({ path: shot("crown-card-after-1440.png") });
  writeFileSync(shot("crown-card-server-after.png"), (await adminApp().storage().bucket().file(card.path).download())[0]);
  await expectNoConsoleErrors(fanErrors);
});

// ── ② 저장 거절 ─────────────────────────────────────────────────────────────

test("② 재생이 막힌 영상 · 없는 영상 · 유튜브가 아닌 주소 · 사이트 안 플레이어 오류 150 → 저장 잠금 · 아무것도 바뀌지 않음", async ({ browser }) => {
  test.setTimeout(180_000);
  const { id, contestantIds } = await seedVideoTournament("evT2");
  await db().collection("tournaments").doc(id).update({ e2e: true, mediaKind: "video" });
  const lab = await newPage(browser);
  await openVideoDialog(lab, id);
  await lab.getByTestId("video-change-pick-3").click();
  const url = lab.getByTestId("video-change-url");
  const save = lab.getByTestId("video-change-save");
  await lab.getByTestId("video-change-reason").fill("시험");
  const BLOCKED_TEXT = "이 영상은 사이트 안에서 재생할 수 없어요. 다른 영상을 넣어 주세요.";

  await url.fill("https://vimeo.com/76979871");
  await expect(lab.getByTestId("video-change-bad-url")).toHaveText("영상 ID를 찾을 수 없습니다 (채널·재생목록 링크?)");
  await expect(save).toBeDisabled();

  for (const bad of [BLOCKED_ID, MISSING_ID, EMBED_OFF_ID]) {
    await url.fill(`https://youtu.be/${bad}`);
    await expect(lab.getByTestId("video-change-blocked")).toHaveText(BLOCKED_TEXT, { timeout: 30_000 });
    await expect(save).toBeDisabled();
    await lab.getByTestId("takedown-dialog").screenshot({ path: shot(`lab-video-change-blocked-${bad}.png`) });
  }
  // 지금과 같은 영상 — 안내 없이 잠금
  await url.fill(`https://youtu.be/${videoIdAt(2)}`);
  await expect(save).toBeDisabled();
  await expect(lab.getByTestId("video-change-blocked")).toHaveCount(0);

  // 서버도 같은 판정으로 거절한다 — 화면을 건너뛴 호출은 통합 시험 tests/rules/entry-video-change.store.test.ts "거절이면 아무것도 바뀌지 않는다".
  expect((await db().collection("contestants").doc(contestantIds[2]).get()).get("media.embed.videoId")).toBe(videoIdAt(2));
  expect((await db().collection("entry_video_changes").get()).size).toBe(0);
});

// ── ③ 버튼이 없는 줄 ────────────────────────────────────────────────────────

test("③ 내린 엔트리 줄 · 이미지 대회에는 [영상 바꾸기]가 없다", async ({ browser }) => {
  test.setTimeout(120_000);
  const { id, contestantIds } = await seedVideoTournament("evT3");
  await db().collection("contestants").doc(contestantIds[0]).update({ media: { type: "embed", takedown: { at: Date.now() } } });
  const lab = await newPage(browser);
  await openVideoDialog(lab, id);
  await expect(lab.getByTestId("takedown-done-1")).toBeVisible();
  await expect(lab.getByTestId("video-change-pick-1")).toHaveCount(0);
  await expect(lab.getByTestId("video-change-pick-2")).toHaveText("영상 바꾸기");
  await lab.getByTestId("takedown-close").click();

  const img = await seedImageTournament();
  await db().collection("tournaments").doc(img.id).update({ mediaKind: "image" });
  await lab.reload();
  const open = lab.getByTestId(`takedown-open-${img.id}`);
  await expect(open).toHaveText("그림 내리기", { timeout: 30_000 });
  await open.click();
  await expect(lab.getByTestId("takedown-row-1")).toBeVisible();
  await expect(lab.locator("[data-testid^='video-change-pick-']")).toHaveCount(0);
});
