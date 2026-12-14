#!/usr/bin/env node
/**
 * 랜딩 페이지 "화면에 실제로 나간 그림 사이 간격" 측정 (LANDING-PERF-1 · 코티오 검사 2026-12-13 ①~④).
 * scripts/landing-perf.mjs 의 평균 숫자로는 순간 끊김이 묻힌다 — 여기서는 움직이는 구간만 잘라 본다.
 *
 *   node scripts/landing-perf-gaps.mjs --url http://localhost:3100 --screen builtin --label before --out …json
 *
 * --screen builtin  맥북 화면 · 창 1440×900 · 배율 2
 * --screen external 바깥 세로 모니터(1080×1920 · 배율 1) · 창 1060×1600 — 창 자리 = --pos x,y(크롬 창 왼쪽 위 · 전역 좌표)
 *
 * 1번 화면: 캐시가 빈 새 창에서 추적을 먼저 켜고 페이지를 연다 → 두 바퀴. 첫 바퀴 = 처음 여는 순간(그림을 처음 푸는 때 · ④),
 *   둘째 바퀴 = 그림이 이미 풀린 때(①). 매치마다 들어오는 구간 · 사라지는 구간(7.232~8.0초)에서
 *   화면에 나간 그림(Display::DrawAndSwap) 사이 가장 긴 간격과 33ms 넘는 간격 수.
 *   구간 자르기: 매치가 멈춘 5초 동안은 그림이 안 나가므로 그 빈틈으로 움직이는 덩어리를 나눈다(시계 맞추기 불필요).
 * 2번 화면: landing-perf.mjs 와 같은 길(가만히 8초 → 왼쪽 끝 → 오른쪽 끝 → 가운데 → 왕복 5번) 내내 가장 긴 간격 · 33ms 넘는 간격 수.
 * 재는 동안 마우스를 크롬 창 위에 두지 마세요.
 */
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]?.startsWith("--") || all[i + 1] === undefined ? "1" : all[i + 1]]);
    return acc;
  }, []),
);
const BASE = args.url ?? "http://localhost:3100";
const RUNS = Number(args.runs ?? 3);
const MATCHES = Number(args.matches ?? 5); // ëí ë§¤ì¹ ì(lib/landing/matches.ts Â· ì§ê¸ 5ê° â ì¶ê° ì§ì 2)
const SCREEN = args.screen ?? "builtin";
const ONLY = args.only ? args.only.split(",") : ["rising", "cinema"];
const PER = 8000;
/** 사라지기는 7.23초(작은 그림 · 제목이 먼저 내려감)에 시작해 8.0초에 끝난다. */
const EXIT = [7232, 8000];
const ENTRY_MS = 2350;

const SCREENS = {
  builtin: { ctx: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, pos: "0,0" },
  external: { ctx: { viewport: { width: 1060, height: 1600 }, deviceScaleFactor: 1 }, pos: args.pos ?? "-1080,-813" },
};
const S = SCREENS[SCREEN];

const CATS = [
  "devtools.timeline",
  "disabled-by-default-devtools.timeline.frame",
  "blink.user_timing",
  "cc",
  "viz",
  "gpu",
].join(",");

/** --net 4g : 실서비스처럼 그림을 받는 데 시간이 걸리게 한다(왕복 40ms · 내려받기 20Mbps · 올리기 5Mbps). 없으면 로컬 그대로. */
const NET = { "4g": { latency: 40, downloadThroughput: (20e6 / 8), uploadThroughput: (5e6 / 8) } }[args.net];
async function slowNet(page) {
  if (!NET) return;
  const c = await page.context().newCDPSession(page);
  await c.send("Network.enable");
  await c.send("Network.emulateNetworkConditions", { offline: false, ...NET });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function traced(browser, fn) {
  const events = [];
  const cdp = await browser.newBrowserCDPSession();
  cdp.on("Tracing.dataCollected", (e) => events.push(...e.value));
  const done = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
  await cdp.send("Tracing.start", { categories: CATS, transferMode: "ReportEvents" });
  await fn();
  await cdp.send("Tracing.end");
  await done;
  await cdp.detach();
  return { events };
}

/** 그림이 나가는 세 자리 — 합성(viz) 이 그림을 내보냄 · GPU 가 바꿔 끼움 · 맥 화면 층(CoreAnimation)에 올림.
 *  마지막 것이 눈에 보이는 화면에 가장 가깝다. 구간 자르기는 첫 것으로 한다. */
const SOURCES = { viz: "Display::DrawAndSwap", gpu: "SkiaOutputSurfaceImplOnGpu::SwapBuffers", ca: "CommitPresentedFrameToCA" };
const timesOf = (events, name) =>
  events
    .filter((e) => e.ph === "X" && e.name === name)
    .map((e) => e.ts / 1000)
    .sort((a, b) => a - b);
const swapTimes = (events) => timesOf(events, SOURCES.viz);
/** [from, to] 안 그림 사이 간격(구간 안 그림끼리만). */
function statBetween(ts, from, to) {
  const inside = ts.filter((t) => t >= from && t <= to);
  const g = [];
  for (let i = 1; i < inside.length; i++) g.push(inside[i] - inside[i - 1]);
  return { max: g.length ? Math.max(...g) : NaN, over33: g.filter((x) => x > 33).length, n: g.length };
}

/** [from, to](추적 시계 ms) 안의 그림 사이 간격들. 구간 시작 → 첫 그림도 간격으로 치고, 구간 끝을 넘겨 다음 그림이 오면 그 빈 시간도 친다. */
function gapsIn(swaps, from, to) {
  const g = [];
  let prev = null;
  for (const t of swaps) {
    if (t < from) {
      prev = t;
      continue;
    }
    if (t > to) {
      if (prev !== null && prev < to) g.push(t - prev);
      break;
    }
    // 구간 안 첫 그림은 구간 시작부터 잰다 — 앞의 멈춤(그림을 안 보내도 되는 때)을 끊김으로 세지 않게.
    g.push(t - Math.max(prev ?? from, from));
    prev = t;
  }
  return { max: g.length ? Math.max(...g) : NaN, over33: g.filter((x) => x > 33).length, n: g.length };
}

async function risingRun(browser) {
  const ctx = await browser.newContext({ ...S.ctx, reducedMotion: "no-preference" });
  const page = await ctx.newPage();
  await slowNet(page);
  await page.mouse.move(2, S.ctx.viewport.height - 2);
  const { events } = await traced(browser, async () => {
    await page.goto(`${BASE}/launch?landing=1`, { waitUntil: "commit" });
    await page.mouse.move(2, S.ctx.viewport.height - 2);
    await page.waitForSelector('[data-testid="landing-match-1"]', { state: "attached" });
    await sleep(2 * MATCHES * PER + 1500);
  });
  await ctx.close();
  // 매치가 멈춰 있는 약 5초 동안은 그림을 보내지 않는다(바뀐 게 없으니 맞다). 그 긴 빈틈으로 움직이는 덩어리를 자른다.
  // 덩어리 0 = 1번 매치 들어오기(페이지 처음 열기) · 덩어리 j = j번 매치 사라지기(앞 768ms = 7.232→8.0초) + 다음 매치 들어오기.
  // 멈춰 있다가 움직이기 시작하는 순간이 늦는 것은 눈에 끊김으로 보이지 않는다 — 움직이기 시작한 뒤의 빈틈만 센다.
  const swaps = swapTimes(events);
  const segs = [];
  let cur = [];
  for (const t of swaps) {
    if (cur.length && t - cur[cur.length - 1] > 1500) {
      segs.push(cur);
      cur = [];
    }
    cur.push(t);
  }
  if (cur.length) segs.push(cur);
  // 다음 매치를 미리 그리는 판(사라지기 1초쯤 전에 그림 몇 장이 먼저 나간다): 덩어리 앞머리에 0.2초 넘는 빈틈이 있으면
  // 그 앞(미리 그리기)은 떼어 낸다 — 사라지기 · 들어오기 움직임 안에는 0.2초 빈틈이 없다(가장 긴 것도 70ms 아래). 첫 덩어리(처음 열기)는 그대로.
  for (let j = 1; j < segs.length; j++) {
    const g = segs[j];
    let cut = 0;
    for (let i = 1; i < g.length && g[i] - g[0] < 1500; i++) if (g[i] - g[i - 1] > 200) cut = i;
    if (cut) segs[j] = g.slice(cut);
  }
  const real = segs.filter((g) => g.length >= 10);
  const segInfo = segs.map((g) => `${g.length}개 ${Math.round(g[0] - swaps[0])}~${Math.round(g.at(-1) - swaps[0])}`).join(" · ");
  console.log("  덩어리:", segInfo);
  // 덩어리가 모자라면(멈춤 중에도 그림이 계속 나간 판) 이 판은 버린다 — 구간을 나눌 수 없다.
  if (real.length < 2 * MATCHES) {
    console.log(`  ⚠ 덩어리 ${real.length}개 — ${2 * MATCHES}개가 아니라 이 판은 빼고 셈`);
    return null;
  }
  const EXIT_MS = EXIT[1] - EXIT[0];
  const stat = (ts) => {
    const g = [];
    for (let i = 1; i < ts.length; i++) g.push(ts[i] - ts[i - 1]);
    return { max: g.length ? Math.max(...g) : NaN, over33: g.filter((x) => x > 33).length, n: g.length };
  };
  const ca = timesOf(events, SOURCES.ca);
  const gpu = timesOf(events, SOURCES.gpu);
  const rows = [];
  for (let j = 0; j < Math.min(real.length, 2 * MATCHES); j++) {
    const seg = real[j];
    const a = seg[0];
    const z = seg[seg.length - 1];
    const cut = j === 0 ? a : a + EXIT_MS;
    const part = (from, to) => ({ viz: statBetween(seg, from, to), gpu: statBetween(gpu, from, to + 20), ca: statBetween(ca, from, to + 40) });
    rows.push({
      cycle: Math.floor(j / MATCHES) + 1,
      match: (j % MATCHES) + 1,
      // 들어오기는 매치 시작부터 2.35초(마지막 작은 그림이 2.27초에 멈춘다)까지만 — 그 뒤 그림(다음 매치 준비 등)은 세지 않는다.
      entry: part(cut, Math.min(z, cut + ENTRY_MS)),
      exitOfPrev: j === 0 ? null : part(a, cut),
    });
  }
  // 사라지기를 그 매치 줄로 옮긴다: k 번 매치의 사라지기 = 덩어리 k+1 의 앞부분.
  const none = { max: NaN, over33: NaN, n: 0 };
  for (let i = 0; i < rows.length; i++) rows[i].exit = rows[i + 1]?.exitOfPrev ?? { viz: none, gpu: none, ca: none };
  return rows;
}

async function cinemaRun(browser) {
  const ctx = await browser.newContext({ ...S.ctx, reducedMotion: "no-preference" });
  const page = await ctx.newPage();
  await slowNet(page);
  await page.goto(`${BASE}/launch?landing=2`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await sleep(1500);
  const vp = S.ctx.viewport;
  await page.mouse.move(2, vp.height - 2);
  const t = {};
  const { events } = await traced(browser, async () => {
    t.a = await page.evaluate(() => {
      performance.mark("wc48-a");
      return 0;
    });
    await sleep(8000);
    const r = await page.getByTestId("landing-cinema").boundingBox();
    const y = Math.min(vp.height - 10, r.y + Math.min(r.height, vp.height - r.y) / 2);
    const L = r.x + 3;
    const R = r.x + r.width - 3;
    const C = r.x + r.width / 2;
    await page.mouse.move(L, y, { steps: 10 });
    await sleep(3000);
    await page.mouse.move(R, y, { steps: 20 });
    await sleep(3000);
    await page.mouse.move(C, y, { steps: 10 });
    await page.evaluate(() => performance.mark("wc48-c0"));
    await sleep(3000);
    await page.evaluate(() => performance.mark("wc48-c1"));
    for (let k = 0; k < 5; k++) {
      await page.mouse.move(L, y, { steps: 30 });
      await page.mouse.move(R, y, { steps: 30 });
    }
    await page.mouse.move(C, y, { steps: 10 });
    await page.evaluate(() => performance.mark("wc48-b"));
  });
  await ctx.close();
  const a = events.find((e) => e.name === "wc48-a");
  const b = events.find((e) => e.name === "wc48-b");
  const swaps = swapTimes(events);
  // 커서가 가운데에 머무는 3초와 마지막 가운데(빠르기 0 으로 내려앉아 멈춘 때)는 그림을 안 내보내는 게 맞다 — 그 구간은 뺀다.
  const from = a.ts / 1000;
  const idle = gapsIn(swaps, from + 300, from + 8000);
  const c0 = events.find((e) => e.name === "wc48-c0").ts / 1000;
  const c1 = events.find((e) => e.name === "wc48-c1").ts / 1000;
  const both = (ts) => {
    const p1 = gapsIn(ts, from + 300, c0);
    const p2 = gapsIn(ts, c1 + 100, b.ts / 1000 - 1500);
    return { max: Math.max(p1.max, p2.max), over33: p1.over33 + p2.over33, n: p1.n + p2.n };
  };
  return { idle, all: both(swaps), ca: both(timesOf(events, SOURCES.ca)), gpu: both(timesOf(events, SOURCES.gpu)) };
}

const median = (xs) => {
  const s = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

const browser = await chromium.launch({ channel: "chrome", headless: false, args: [`--window-position=${S.pos}`] });
const out = { url: BASE, screen: SCREEN, label: args.label ?? "", at: new Date().toISOString(), rising: [], cinema: [] };
if (ONLY.includes("rising")) {
  for (let k = 0; k < RUNS; k++) {
    const r = await risingRun(browser);
    console.log(`rising #${k + 1} ${r ? "끝" : "버림"}`);
    if (r) out.rising.push(r);
  }
}
if (ONLY.includes("cinema")) {
  for (let k = 0; k < RUNS; k++) {
    out.cinema.push(await cinemaRun(browser));
    console.log(`cinema #${k + 1}`, JSON.stringify(out.cinema.at(-1)));
  }
}
await browser.close();
if (args.out) {
  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, JSON.stringify(out, null, 2));
}
const f = (x) => (Number.isFinite(x) ? x.toFixed(0) : "-");
if (out.rising.length) {
  console.log(`\n[1번 · ${SCREEN} · ${BASE}] 가운데 값(${out.rising.length}번) — 가장 긴 간격 ms / 33ms 넘는 간격 수 · 맥 화면 층에 올린 그림 기준(괄호 = 합성이 내보낸 그림)`);
  console.log("| 바퀴 | 매치 | 들어올 때 최장 | 들어올 때 33ms+ | 사라질 때 최장 | 사라질 때 33ms+ |");
  for (let i = 0; i < out.rising[0].length; i++) {
    const rs = out.rising.map((r) => r[i]);
    const r0 = rs[0];
    const c = (k, src, key) => f(median(rs.map((r) => r[k][src][key])));
    console.log(
      `| ${r0.cycle === 1 ? "첫 바퀴(처음 열기)" : "둘째 바퀴"} | ${r0.match} | ${c("entry", "ca", "max")} (${c("entry", "viz", "max")}) | ${c("entry", "ca", "over33")} (${c("entry", "viz", "over33")}) | ${c("exit", "ca", "max")} (${c("exit", "viz", "max")}) | ${c("exit", "ca", "over33")} (${c("exit", "viz", "over33")}) |`,
    );
  }
}
if (out.cinema.length) {
  const c = (src, key) => f(median(out.cinema.map((x) => x[src][key])));
  console.log(`\n[2번 · ${SCREEN} · ${BASE}] 흐르는 동안 — 맥 화면 층 최장 ${c("ca", "max")}ms · 33ms+ ${c("ca", "over33")} | 합성 최장 ${c("all", "max")}ms · 33ms+ ${c("all", "over33")} | 가만히 흐름(합성) 최장 ${c("idle", "max")}ms`);
}
