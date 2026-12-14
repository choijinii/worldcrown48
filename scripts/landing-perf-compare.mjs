#!/usr/bin/env node
/**
 * 랜딩 겉모습 비교 (LANDING-PERF-1 · 추가 지시 1 §D). 고치기 전 · 후를 같은 시각에 세워 찍고 픽셀 차이 비율을 낸다.
 *
 *   node scripts/landing-perf-compare.mjs --before http://localhost:3100 --after http://localhost:3200 --out outputs/landing-perf-1-evidence/compare
 *
 * 1번(떠오르는 매치) — 매치마다 0.4 · 1.0 · 3.0 · 7.6 · 7.9초(1440×900) + 3.0초(390). 시각 세우기:
 *   고치기 전 = 모든 CSS 애니메이션의 currentTime 을 (매치-1)×8초 + t 로 세우고 멈춤(32초 한 바퀴 · 매치마다 8초 늦게).
 *   고친 뒤 = 지금 매치의 8초 애니메이션을 끝내(finish) 다음 매치로 넘긴 뒤, 지금 매치 애니메이션은 t ·
 *            앞 매치 빛은 8초 + t 로 세우고 멈춤. 둘 다 Web Animations 로만 하고 실서비스 코드는 건드리지 않는다.
 * 2번(영화관 스크린) — 움직임 줄이기(스스로 안 흐름)에서 마우스로 끌어 흐름 값 0 · 0.5 · +2 · −2 칸(1440 · 1920),
 *   390 에서 0 · 0.5, 가운데 스크린에 마우스를 올린 금색 테두리 1쌍.
 * 픽셀 차이 = 두 그림에서 채널 차이가 8(256 중)을 넘는 픽셀의 비율. 0.5% 를 넘으면 차이 그림도 남긴다.
 * 쌍마다 before-…png · after-…png · side-…png(나란히). 결과 표 = compare.json.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]]);
    return acc;
  }, []),
);
const BEFORE = args.before ?? "http://localhost:3100";
const AFTER = args.after ?? "http://localhost:3200";
const OUT = args.out ?? "outputs/landing-perf-1-evidence/compare";
const MATCHES = 4;
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(browser, vp, reduced) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: vp.width <= 400 ? 3 : 2, reducedMotion: reduced ? "reduce" : "no-preference" });
  for (const base of [BEFORE, AFTER]) {
    await ctx.addCookies([{ name: "wc48_consent", value: `1.0.${Date.now() - 86_400_000}`, url: base }]);
  }
  return [ctx, await ctx.newPage()];
}

async function load(page, url) {
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(2, page.viewportSize().height - 2);
  await page.evaluate(() => Promise.all(Array.from(document.images).map((i) => i.decode().catch(() => undefined))));
}

/** 고치기 전: 전역 시각 T(ms)에 모든 애니메이션을 세운다. */
async function freezeBefore(page, T) {
  await page.evaluate((T) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = T;
    }
  }, T);
}

/** 고친 뒤: k번(1부터) 매치의 t(ms)에 세운다. */
async function freezeAfter(page, k, t) {
  for (let guard = 0; guard < 20; guard++) {
    const seq = Number(await page.getByTestId("landing-rising").getAttribute("data-seq"));
    if (seq === k - 1) break;
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid^="landing-match-"][data-state="on"]');
      const own = el?.getAnimations().find((a) => a.effect?.target === el);
      own?.finish();
    });
    await page.waitForFunction((s) => Number(document.querySelector('[data-testid="landing-rising"]').dataset.seq) === s, seq + 1);
  }
  await page.evaluate(
    ({ k, t }) => {
      const seq = k - 1;
      for (const a of document.getAnimations()) {
        const target = a.effect?.target;
        const glow = target?.dataset?.glowSeq;
        a.pause();
        a.currentTime = glow !== undefined && Number(glow) !== seq ? 8000 + t : t;
      }
    },
    { k, t },
  );
}

/** 2번: 움직임 줄이기에서 마우스로 끌어 흐름 값을 cells 칸만큼 옮긴다. */
async function dragCinema(page, cells) {
  const box = await page.getByTestId("landing-cinema").boundingBox();
  const sceneScale = await page.evaluate(() => {
    const sc = document.querySelector('[data-testid="landing-cinema"] [class*="scene"]');
    return sc ? sc.getBoundingClientRect().width / sc.offsetWidth : 1;
  });
  const y = box.y + box.height - 30;
  const x0 = box.x + box.width / 2;
  const dx = -cells * 580 * sceneScale;
  if (cells !== 0) {
    await page.mouse.move(x0, y);
    await page.mouse.down();
    const steps = 20;
    for (let s = 1; s <= steps; s++) await page.mouse.move(x0 + (dx * s) / steps, y);
    await page.mouse.up();
  }
  await page.mouse.move(2, 2);
  await sleep(400);
  return Number(await page.getByTestId("landing-cinema").getAttribute("data-offset"));
}

const pairs = [];

async function shotPair(name, vp, reduced, prepare) {
  const files = {};
  const meta = {};
  for (const [label, base] of [["before", BEFORE], ["after", AFTER]]) {
    const [ctx, page] = await newPage(browser, vp, reduced);
    meta[label] = await prepare(page, base, label);
    const file = path.join(OUT, `${label}-${name}.png`);
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: vp.width, height: Math.min(vp.height, 900) } });
    files[label] = file;
    await ctx.close();
  }
  pairs.push({ name, ...files, meta });
}

const browser = await chromium.launch({ channel: "chrome", headless: false });

// 1번 — 1440
for (let k = 1; k <= MATCHES; k++) {
  for (const t of [400, 1000, 3000, 7600, 7900]) {
    await shotPair(`rising-1440-m${k}-${t}ms`, { width: 1440, height: 900 }, false, async (page, base, label) => {
      await load(page, `${base}/launch?lang=ko&landing=1`);
      if (label === "before") await freezeBefore(page, (k - 1) * 8000 + t);
      else await freezeAfter(page, k, t);
      await sleep(300);
    });
  }
}
// 1번 — 390 · 3.0초
for (let k = 1; k <= MATCHES; k++) {
  await shotPair(`rising-390-m${k}-3000ms`, { width: 390, height: 844 }, false, async (page, base, label) => {
    await load(page, `${base}/launch?lang=ko&landing=1`);
    if (label === "before") await freezeBefore(page, (k - 1) * 8000 + 3000);
    else await freezeAfter(page, k, 3000);
    await sleep(300);
  });
}
// 2번
for (const w of [1440, 1920]) {
  for (const cells of [0, 0.5, 2, -2]) {
    await shotPair(`cinema-${w}-o${cells}`, { width: w, height: 900 }, true, async (page, base) => {
      await load(page, `${base}/launch?lang=ko&landing=2`);
      return { offset: await dragCinema(page, cells) };
    });
  }
}
for (const cells of [0, 0.5]) {
  await shotPair(`cinema-390-o${cells}`, { width: 390, height: 844 }, true, async (page, base) => {
    await load(page, `${base}/launch?lang=ko&landing=2`);
    return { offset: await dragCinema(page, cells) };
  });
}
await shotPair("cinema-1440-hover", { width: 1440, height: 900 }, true, async (page, base) => {
  await load(page, `${base}/launch?lang=ko&landing=2`);
  const b = await page.getByTestId("landing-screen-0").boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await sleep(600);
});

// 차이 계산 · 나란히 그림 — 브라우저 캔버스로(새 패키지 없이).
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.setContent("<html><body></body></html>");
const rows = [];
for (const p of pairs) {
  const a = `data:image/png;base64,${readFileSync(p.before).toString("base64")}`;
  const b = `data:image/png;base64,${readFileSync(p.after).toString("base64")}`;
  const r = await page.evaluate(
    async ({ a, b }) => {
      const img = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; });
      const [A, B] = await Promise.all([img(a), img(b)]);
      const w = A.width;
      const h = A.height;
      const c = (W, H) => Object.assign(document.createElement("canvas"), { width: W, height: H });
      const ca = c(w, h).getContext("2d");
      ca.drawImage(A, 0, 0);
      const cb = c(w, h).getContext("2d");
      cb.drawImage(B, 0, 0);
      const da = ca.getImageData(0, 0, w, h).data;
      const db = cb.getImageData(0, 0, w, h).data;
      const diff = c(w, h);
      const dc = diff.getContext("2d");
      const out = dc.createImageData(w, h);
      let bad = 0;
      // 달라진 픽셀이 모인 네모(그림 픽셀) — 제목 부분만 달라졌는지 보는 데 쓴다.
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let i = 0; i < da.length; i += 4) {
        const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
        const on = d > 8;
        if (on) {
          bad++;
          const px = (i / 4) % w, py = Math.floor(i / 4 / w);
          if (px < x0) x0 = px;
          if (px > x1) x1 = px;
          if (py < y0) y0 = py;
          if (py > y1) y1 = py;
        }
        out.data[i] = on ? 255 : da[i] / 4;
        out.data[i + 1] = on ? 0 : da[i + 1] / 4;
        out.data[i + 2] = on ? 0 : da[i + 2] / 4;
        out.data[i + 3] = 255;
      }
      dc.putImageData(out, 0, 0);
      const side = c(w * 2 + 20, h);
      const sc = side.getContext("2d");
      sc.fillStyle = "#808080";
      sc.fillRect(0, 0, side.width, h);
      sc.drawImage(A, 0, 0);
      sc.drawImage(B, w + 20, 0);
      return { pct: (100 * bad) / (w * h), box: x1 < 0 ? null : { x0, y0, x1, y1, w, h }, side: side.toDataURL("image/png"), diff: diff.toDataURL("image/png") };
    },
    { a, b },
  );
  writeFileSync(path.join(OUT, `side-${p.name}.png`), Buffer.from(r.side.split(",")[1], "base64"));
  if (r.pct > 0.5) writeFileSync(path.join(OUT, `diff-${p.name}.png`), Buffer.from(r.diff.split(",")[1], "base64"));
  rows.push({ name: p.name, diffPct: Number(r.pct.toFixed(3)), diffBox: r.box, meta: p.meta });
  console.log(`${p.name}\t${r.pct.toFixed(3)}%\t${JSON.stringify(r.box)}\t${JSON.stringify(p.meta)}`);
}
await browser.close();
writeFileSync(path.join(OUT, "compare.json"), JSON.stringify(rows, null, 2));
