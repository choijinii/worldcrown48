/**
 * LOAD-1 지휘자 — 차트 증분 집계 부하 시험 (에뮬레이터 전용 · 비용 0원).
 *
 *   node scripts/load/run-load.mjs --stages 1000,5000,10000,20000 [--seed 48] [--tid load1T]
 *        [--page N] [--budget-ms N] [--helper-budget-ms N] [--delete-at 1] [--takedown-at 2] [--out outputs/load-1] [--date YYYY-MM-DD]
 *
 * 단계마다(누적 판): 판 심기(발표 A 구간) → 발표 A → B 구간 심기 → 게스트 판 옮기기(실서비스 함수) → 옮긴 뒤 판 심기
 * → (사건: 계정 삭제 · 엔트리 내리기) → 발표 B. 끝에 창 안 마지막 발표(마지막 다시 세기). 다시 세기가 예산 안에
 * 안 끝나면 이어 세기 도우미를 끝날 때까지 부른다(실서비스는 5분마다). 발표 · 도우미마다 따로 띄운 프로그램이 재고,
 * 캐시를 쓴 뒤마다 검산 프로그램이 옛 방식으로 전부 세어 맞댄다.
 *
 * 시간축(가상): 발표는 12시간 간격(실서비스 09:00 · 21:00 과 같은 폭) · 마지막 발표 = 지금(분 단위).
 * 마감 = 마지막 발표 − 1시간 → 마지막 발표만 "창 안 마지막 발표"다.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, RESULT_MARK, args } from "./emu.mjs";
import { planStage } from "./loadPlan.lib.mjs";
import { renderCsv, renderReport } from "./report.lib.mjs";

const a = args();
const MIN = 60_000;
const HOUR = 3_600_000;
const LAG = 2 * MIN; // 구간 끝 = 발표 − 2분 (PUBLISH_LAG_MS)
const HELPER_EVERY = 5 * MIN;

const stages = String(a.stages ?? "1000,5000,10000,20000").split(",").map(Number);
const seed = Number(a.seed ?? 48);
const tid = String(a.tid ?? "load1T");
const outDir = resolve(ROOT, String(a.out ?? "outputs/load-1"));
const date = String(a.date ?? new Date(Date.now() + 9 * HOUR).toISOString().slice(0, 10));
const deleteAt = Number(a["delete-at"] ?? 1);
const takedownAt = Number(a["takedown-at"] ?? 2);
// 예산은 발표와 도우미가 따로다(실서비스: 발표 240초 · 도우미 240초 — LOAD-1 고침 전에는 발표 400초). 시험이 다시 세기를 조각내려고 발표 예산을
// 아주 작게 주어도, 도우미 예산은 일을 시작할 만큼은 있어야 한다(도우미는 job 목록을 읽은 뒤 예산이 지났으면 손대지 않는다).
const extra = [];
if (a.page) extra.push("--page", String(a.page));
const publishExtra = a["budget-ms"] ? ["--budget-ms", String(a["budget-ms"])] : [];
const helperExtra = a["helper-budget-ms"] ? ["--budget-ms", String(a["helper-budget-ms"])] : [];
mkdirSync(outDir, { recursive: true });
const childLog = join(outDir, `child-log_${date}.jsonl`);
writeFileSync(childLog, "");

const say = (m) => process.stderr.write(`[LOAD-1 ${new Date().toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul" })}] ${m}\n`);

/** 자식 프로그램 하나 — 결과 표지 줄을 돌려준다. 함수 기록(logger) 줄은 증거 파일로. */
function child(script, argv, nodeFlags = []) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [...nodeFlags, join(ROOT, "scripts", "load", script), ...argv], { env: process.env, stdio: ["ignore", "pipe", "inherit"] });
    let buf = "";
    p.stdout.on("data", (d) => (buf += d));
    p.on("close", (code) => {
      const lines = buf.split("\n");
      appendFileSync(childLog, lines.filter((l) => l && !l.startsWith(RESULT_MARK)).map((l) => JSON.stringify({ script, line: l })).join("\n") + "\n");
      const hit = lines.find((l) => l.startsWith(RESULT_MARK));
      if (code !== 0 || !hit) return reject(new Error(`${script} ${argv.join(" ")} 실패(code ${code})`));
      resolve(JSON.parse(hit.slice(RESULT_MARK.length)));
    });
  });
}
const seedDo = (argv) => child("seed-load.mjs", argv, ["--max-old-space-size=4096"]);
const measure = (argv) =>
  child("measure-publish.mjs", ["--tid", tid, ...argv, ...extra, ...(argv.includes("--helper") ? helperExtra : publishExtra)], ["--expose-gc"]);
const verify = (expectArchive, checkCache) =>
  child("verify-full.mjs", ["--tid", tid, "--expectArchive", String(expectArchive), "--checkCache", checkCache ? "1" : "0"], ["--max-old-space-size=8192"]);

// ── 시간축 ─────────────────────────────────────────────────────────────────────
const nPublish = stages.length * 2 + 1;
const pFinal = Math.floor(Date.now() / MIN) * MIN;
const P = (k) => pFinal - (nPublish - 1 - k) * 12 * HOUR;
const deadline = pFinal - HOUR;

const publishes = [];
let archiveExpected = 0;
let lastRunsCum = 0;

async function record(stage, label, m, event) {
  if (m.cacheWritten) archiveExpected += m.helper ? m.helper.finalCaches : 1;
  const v = await verify(archiveExpected, m.cacheWritten);
  const readsTotal = m.readsTotal;
  const row = {
    stage,
    label,
    event,
    runsCum: stage,
    votesInDb: v.votes,
    mode: m.mode,
    ms: m.ms,
    peakRssMb: m.peakRssMb,
    baseRssMb: m.baseRssMb,
    peakHeapMb: m.peakHeapMb,
    reads: m.reads,
    readsTotal,
    writes: m.writes,
    shadow: m.shadow,
    cacheWritten: m.cacheWritten,
    mismatch: v.mismatch,
    guestRunsCounted: v.guestRunsCounted,
    archive: v.archive,
    check: { legacyRunsTotal: v.legacyRunsTotal, cacheRunsTotal: v.cacheRunsTotal, loginCompleted: v.loginCompleted, guestCompleted: v.guestCompleted, requestLeft: v.requestLeft, jobLeft: v.jobLeft, checkCache: v.checkCache, cacheRowsDiff: v.cacheRowsDiff, topOrder: v.topOrder, verifyMs: v.ms },
    helper: m.helper,
  };
  publishes.push(row);
  say(`${stage}판 ${label}: ${m.mode} · ${(m.ms / 1000).toFixed(1)}초 · 최고 ${Math.round(m.peakRssMb)}MiB · 읽음 ${readsTotal} · 검산 불일치 ${v.mismatch.total} · 기록 ${v.votes}건`);
  return row;
}

/** 다시 세기 job 이 남아 있으면 도우미를 끝날 때까지(가상 5분 간격). */
async function drainHelper(stage, fromMs, prefix) {
  let t = fromMs;
  for (let i = 1; i <= 500; i++) {
    t += HELPER_EVERY;
    const m = await measure(["--helper", "--now", String(t)]);
    await record(stage, `${prefix}helper-${i}`, m);
    if (!m.helper.jobAfter) return;
  }
  throw new Error("도우미 500번에도 다시 세기가 끝나지 않았다");
}

say(`시작 · 단계 ${stages.join(" → ")} · 씨앗 ${seed} · 대회 ${tid}`);
await seedDo(["--do", "setup", "--tid", tid]);
let deleteUid = null;

for (let s = 0; s < stages.length; s++) {
  const runs = stages[s] - lastRunsCum;
  const pA = P(2 * s);
  const pB = P(2 * s + 1);
  const plan = {
    seed,
    stage: s + 1,
    runs,
    startMs: s === 0 ? pA - 12 * HOUR - LAG : P(2 * s - 1) - LAG,
    endAMs: pA - LAG,
    relinkAtMs: pA - LAG + HOUR,
    endBMs: pB - LAG,
  };
  const planJson = JSON.stringify(plan);
  if (s === 0) {
    // 계정 삭제 대상 = 첫 단계에서 2판 이상 한 로그인 팬(판 계획은 순수 함수라 여기서도 같은 값이 나온다)
    const p0 = planStage({ ...plan, tid, contestantIds: Array.from({ length: 48 }, (_, i) => `${tid}c${i}`) });
    deleteUid = p0.parts.flat().find((v) => v.userId.startsWith("u") && v.runIndex === 2)?.userId ?? null;
  }

  const t0 = await seedDo(["--do", "part", "--tid", tid, "--plan", planJson, "--part", "0"]);
  say(`${stages[s]}판: A 구간 ${t0.written}건 심음(${(t0.ms / 1000).toFixed(0)}초)`);
  const mA = await measure(["--now", String(pA), "--deadline", String(deadline)]);
  await record(stages[s], "A", mA);
  if (mA.mode === "recount-pending") await drainHelper(stages[s], pA, "A-");

  await seedDo(["--do", "part", "--tid", tid, "--plan", planJson, "--part", "1"]);
  const rl = await seedDo(["--do", "relink", "--tid", tid, "--plan", planJson, "--atMs", String(plan.relinkAtMs)]);
  await seedDo(["--do", "part", "--tid", tid, "--plan", planJson, "--part", "2"]);
  say(`${stages[s]}판: B 구간 심음 · 게스트 ${rl.users}명 옮김(${rl.linked}건)`);

  let event;
  if (s === deleteAt && deleteUid) {
    const d = await seedDo(["--do", "delete", "--uid", deleteUid, "--atMs", String(plan.relinkAtMs + 30 * MIN)]);
    event = `계정 삭제(기록 ${d.deleted}건)`;
  }
  if (s === takedownAt) {
    await seedDo(["--do", "takedown", "--tid", tid, "--cid", `${tid}c0`]);
    event = event ? `${event} · 엔트리 내리기` : "엔트리 내리기";
  }
  const mB = await measure(["--now", String(pB), "--deadline", String(deadline)]);
  await record(stages[s], "B", mB, event);
  if (mB.mode === "recount-pending") await drainHelper(stages[s], pB, "B-");
  lastRunsCum = stages[s];
}

// ── 창 안 마지막 발표 = 마지막 다시 세기 ─────────────────────────────────────────
const last = stages[stages.length - 1];
const mF = await measure(["--now", String(pFinal), "--deadline", String(deadline)]);
await record(last, "final", mF);
if (mF.mode === "recount-pending") await drainHelper(last, pFinal, "");

const result = { meta: { seed, tid, stages, date, page: a.page ?? null, budgetMs: a["budget-ms"] ?? null, helperBudgetMs: a["helper-budget-ms"] ?? null, node: process.version, emulator: process.env.FIRESTORE_EMULATOR_HOST }, publishes };
writeFileSync(join(outDir, `result_${date}.json`), JSON.stringify(result, null, 2) + "\n");
writeFileSync(join(outDir, `결과_${date}.md`), renderReport(result));
writeFileSync(join(outDir, `결과_${date}.csv`), renderCsv(result));
say(`끝 · ${join(outDir, `결과_${date}.md`)}`);
process.stdout.write(`${RESULT_MARK}${JSON.stringify({ out: outDir, date, publishes: publishes.length })}\n`);
process.exit(0);
