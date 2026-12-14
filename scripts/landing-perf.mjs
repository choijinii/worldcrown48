#!/usr/bin/env node
/**
 * 랜딩 페이지 성능 측정 (LANDING-PERF-1 · 추가 지시 1 §C). CI 에서는 돌리지 않는다 — 매치를 바꿀 때 사람이 돌린다.
 *
 * 창이 보이는 진짜 크롬(그래픽 카드 사용)에서 잰다. 먼저 `next build` → `next start` 로 띄운 주소를 준다.
 *
 *   node scripts/landing-perf.mjs --url http://localhost:3100 --label before --out outputs/landing-perf-1-evidence/perf-before.json
 *
 * 구간: 1번 화면 한 바퀴(매치 수 × 8초 + 2초) · 2번 화면(가만히 8초 → 왼쪽 끝 3초 → 오른쪽 끝 3초 → 가운데 3초 → 좌우 왕복 5번).
 * 기기: 1440×900 배율 2 · 390×844 배율 3. CPU 그대로 · 4배 느리게. 구간마다 3번 재서 가운데 값.
 * 재는 것: 화면 주사율 · 프레임 수 · 평균 / 가장 긴 프레임 · 50ms 넘는 프레임 수 · 놓친 프레임 비율(주사율 간격 1.5배 초과),
 *          크롬 추적(GPU 포함)의 화면에 내보낸 프레임 수 · 그 사이 끊김 비율 · 내보낸 프레임 하나당 평균
 *          Style+Layout · Paint · Raster · Composite · GPU swap(ms) · 합성 겹 수.
 *
 * 재는 동안 마우스를 크롬 창 위에 두지 마세요 — 1번 화면은 마우스를 올리면 멈춥니다.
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
const ONLY = args.only ? args.only.split(",") : null; // 예: rising-desktop-cpu1

const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
};

const TRACE_CATS = [
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "disabled-by-default-devtools.timeline.frame",
  "cc",
  "viz",
  "gpu",
  "benchmark",
].join(",");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 페이지 안에서 rAF 로 프레임 사이 간격을 모은다. */
const FRAME_PROBE = () => {
  const w = window;
  w.__perf = { on: false, t: [] };
  const tick = (now) => {
    if (w.__perf.on) w.__perf.t.push(now);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

async function rising(page) {
  // 마우스를 장면 밖(아래 신청 박스 쪽)에 둔다 — 장면 위면 멈춘다.
  const vp = page.viewportSize();
  await page.mouse.move(4, vp.height - 4);
  await sleep((MATCHES * 8 + 2) * 1000);
}

async function cinema(page) {
  const vp = page.viewportSize();
  await page.mouse.move(4, vp.height - 4);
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
  await sleep(3000);
  for (let k = 0; k < 5; k++) {
    await page.mouse.move(L, y, { steps: 30 });
    await page.mouse.move(R, y, { steps: 30 });
  }
  await page.mouse.move(C, y, { steps: 10 });
}

function analyzeFrames(t) {
  const d = [];
  for (let i = 1; i < t.length; i++) d.push(t[i] - t[i - 1]);
  const sorted = [...d].sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)] ?? 16.7;
  const hz = med < 11 ? 120 : 60;
  const interval = 1000 / hz;
  return {
    hz,
    frames: d.length,
    avgMs: d.reduce((a, b) => a + b, 0) / (d.length || 1),
    maxMs: sorted[sorted.length - 1] ?? 0,
    over50: d.filter((x) => x > 50).length,
    missedPct: (100 * d.filter((x) => x > interval * 1.5).length) / (d.length || 1),
  };
}

/** 크롬 추적(브라우저 전체 · GPU 포함)에서 한 프레임 평균 비용과 화면에 실제로 내보낸 프레임 사이 간격을 본다. */
function analyzeTrace(events, hz) {
  const sum = (name) => events.filter((e) => e.ph === "X" && e.name === name).reduce((a, e) => a + (e.dur ?? 0) / 1000, 0);
  const swaps = events
    .filter((e) => e.ph === "X" && e.name === "Display::DrawAndSwap")
    .map((e) => e.ts / 1000)
    .sort((a, b) => a - b);
  const n = swaps.length || 1;
  const interval = 1000 / hz;
  let swapJank = 0;
  for (let i = 1; i < swaps.length; i++) {
    const g = swaps[i] - swaps[i - 1];
    // 500ms 넘게 비면 움직임이 없던 때(멈춤 구간)다 — 끊김으로 치지 않는다.
    if (g > interval * 1.5 && g < 500) swapJank++;
  }
  return {
    styleLayoutMs: sum("LocalFrameView::RunStyleAndLayoutLifecyclePhases") / n,
    paintMs: sum("LocalFrameView::RunPaintLifecyclePhase") / n,
    rasterMs: (sum("RasterDecoderImpl::DoEndRasterCHROMIUM") + sum("RasterTask")) / n,
    compositeMs: (sum("ProxyImpl::ScheduledActionDraw") + sum("Display::DrawAndSwap")) / n,
    gpuSwapMs: sum("SkiaOutputSurfaceImplOnGpu::SwapBuffers") / n,
    swaps: swaps.length,
    swapJankPct: (100 * swapJank) / n,
  };
}

async function measureOnce(browser, { path, device, cpu, scenario }) {
  const ctx = await browser.newContext({ ...DEVICES[device], reducedMotion: "no-preference" });
  const page = await ctx.newPage();
  await page.addInitScript(FRAME_PROBE);
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`${BASE}${path}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await sleep(1500);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });

  let layers = 0;
  await cdp.send("LayerTree.enable");
  cdp.on("LayerTree.layerTreeDidChange", (e) => {
    if (e.layers) layers = Math.max(layers, e.layers.length);
  });

  const events = [];
  const bcdp = await browser.newBrowserCDPSession();
  bcdp.on("Tracing.dataCollected", (e) => events.push(...e.value));
  const done = new Promise((r) => bcdp.once("Tracing.tracingComplete", r));
  await bcdp.send("Tracing.start", { categories: TRACE_CATS, transferMode: "ReportEvents" });
  await page.evaluate(() => {
    window.__perf.t = [];
    window.__perf.on = true;
  });
  await scenario(page);
  const t = await page.evaluate(() => {
    window.__perf.on = false;
    return window.__perf.t;
  });
  await bcdp.send("Tracing.end");
  await done;
  await bcdp.detach();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const f = analyzeFrames(t);
  const tr = analyzeTrace(events, f.hz);
  await ctx.close();
  return { ...f, ...tr, layers };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const CASES = [];
for (const [name, path, scenario] of [
  ["rising", "/launch?landing=1", rising],
  ["cinema", "/launch?landing=2", cinema],
]) {
  for (const device of ["desktop", "mobile"]) {
    for (const cpu of [1, 4]) CASES.push({ id: `${name}-${device}-cpu${cpu}`, path, device, cpu, scenario });
  }
}

const browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--window-position=0,0"] });
const out = { label: args.label ?? "", url: BASE, matches: MATCHES, at: new Date().toISOString(), results: {} };
for (const c of CASES) {
  if (ONLY && !ONLY.includes(c.id)) continue;
  const runs = [];
  for (let k = 0; k < RUNS; k++) {
    const r = await measureOnce(browser, c);
    runs.push(r);
    console.log(`${c.id} #${k + 1}`, JSON.stringify(r));
  }
  const keys = Object.keys(runs[0]);
  out.results[c.id] = Object.fromEntries(keys.map((key) => [key, median(runs.map((r) => r[key]))]));
  out.results[c.id].runs = runs;
}
await browser.close();
if (args.out) {
  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, JSON.stringify(out, null, 2));
}
console.log("\n| 구간 | 주사율 | 프레임 | 평균ms | 최장ms | 50ms초과 | 놓친% | 내보낸 프레임 | 내보냄 끊김% | Style+Layout | Paint | Raster | Composite | GPU swap | 겹 |");
for (const [id, r] of Object.entries(out.results)) {
  console.log(
    `| ${id} | ${r.hz} | ${r.frames} | ${r.avgMs.toFixed(1)} | ${r.maxMs.toFixed(0)} | ${r.over50} | ${r.missedPct.toFixed(1)} | ${r.swaps} | ${r.swapJankPct.toFixed(1)} | ${r.styleLayoutMs.toFixed(2)} | ${r.paintMs.toFixed(2)} | ${r.rasterMs.toFixed(2)} | ${r.compositeMs.toFixed(2)} | ${r.gpuSwapMs.toFixed(2)} | ${r.layers} |`,
  );
}
