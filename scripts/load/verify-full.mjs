/**
 * LOAD-1 검산 프로그램 (에뮬레이터 전용) — 대회 기록을 **전부 처음부터** 옛 방식으로 세어(tallyVotes · tallyRuns ·
 * buildTallies · buildRankingUpdate — 증분이 생기기 전의 집계) 발표가 남긴 값과 맞댄다. 발표 재기와 다른 프로그램이라
 * 이 프로그램의 큰 메모리가 발표 측정에 섞이지 않는다.
 *
 *   node --max-old-space-size=8192 scripts/load/verify-full.mjs --tid T --expectArchive N [--checkCache 0]
 *
 * 불일치 수 = 누적(ranking_accum)의 엔트리별 선택 수가 다른 엔트리 수 + 판 집계(순위 점수 · 1등 · 뽑힌 수)가 다른 엔트리 수
 *           + 공개 차트(ranking_cache) 행이 옛 방식의 공개 행과 다른 수 + 완주 판수가 다르면 1.
 * 게스트 판 반영 = 차트의 완주 판수 − (게스트 기록이 하나도 없는 완주 판 수 · 이 프로그램이 따로 셈) 이 0 보다 큰 만큼.
 */
import { adminDb as db, args, emitResult, fnLib } from "./emu.mjs";

const a = args();
const tid = a.tid;
const { tallyVotes, buildTallies, contestantMetaOf } = fnLib("core/rankingAggregator");
const { tallyRuns } = fnLib("_ranking/tallyRuns");
const { buildRankingUpdate } = fnLib("core/scheduleRankingCacheCore");
const { toPublicEntry } = fnLib("_ranking/publicEntry");
const { ARCHIVE } = fnLib("core/rankingArchive");

const t0 = Date.now();
const FIELDS = ["userId", "runIndex", "isGuest", "round", "matchId", "contestantId"];
const rows = [];
// 페이지로 나눠 읽는다(에뮬레이터 한 번 응답 크기 한도) — 문서 id 순.
let last = null;
for (;;) {
  let q = db.collection("votes").where("tournamentId", "==", tid).orderBy("__name__").select(...FIELDS).limit(20_000);
  if (last) q = q.startAfter(last);
  const snap = await q.get();
  for (const d of snap.docs) rows.push(d.data());
  if (snap.size < 20_000) break;
  last = snap.docs[snap.docs.length - 1];
}
const contestants = await db.collection("contestants").where("tournamentId", "==", tid).get();

const counts = tallyVotes(rows);
const runs = tallyRuns(rows);
const legacy = buildRankingUpdate({
  tournamentId: tid,
  tallies: buildTallies(counts, contestants.docs.map((d) => contestantMetaOf(d.id, d.data()))),
  runs,
  prevCache: null,
  history24: null,
  existingUnresolvedTags: [],
});

// 게스트 기록이 하나도 없고 결승 기록이 있는 판 — 이 프로그램이 따로 센다(tallyRuns 와 독립).
const runKeys = new Map();
for (const r of rows) {
  const k = `${r.userId}#${r.runIndex ?? 1}`;
  const o = runKeys.get(k) ?? { guest: false, final: false };
  if (r.isGuest === true) o.guest = true;
  if (r.round === 5) o.final = true;
  runKeys.set(k, o);
}
const loginCompleted = Array.from(runKeys.values()).filter((o) => o.final && !o.guest).length;
const guestCompleted = Array.from(runKeys.values()).filter((o) => o.final && o.guest).length;

const [accumSnap, cacheSnap, gens, reqSnap, jobSnap] = await Promise.all([
  db.collection("ranking_accum").doc(tid).get(),
  db.collection("ranking_cache").doc(tid).get(),
  db.collection(ARCHIVE).doc(tid).collection("gens").get(),
  db.collection("ranking_recount_requests").doc(tid).get(),
  db.collection("ranking_recount_jobs").doc(tid).get(),
]);
const accum = accumSnap.exists ? accumSnap.data().accum : { voteCounts: {}, runsTotal: 0, byContestant: {} };
const cache = cacheSnap.exists ? cacheSnap.data() : { rankings: [], runsTotal: 0 };

const ids = new Set([...counts.keys(), ...Object.keys(accum.voteCounts), ...runs.byContestant.keys(), ...Object.keys(accum.byContestant)]);
let voteCounts = 0;
let runAccum = 0;
for (const id of ids) {
  if ((counts.get(id) ?? 0) !== (accum.voteCounts[id] ?? 0)) voteCounts += 1;
  const x = runs.byContestant.get(id) ?? { placementPoints: 0, wins: 0, picks: 0 };
  const y = accum.byContestant[id] ?? { placementPoints: 0, wins: 0, picks: 0 };
  if (x.placementPoints !== y.placementPoints || x.wins !== y.wins || x.picks !== y.picks) runAccum += 1;
}
const want = legacy.rankings.map(toPublicEntry);
let rowsDiff = Math.abs(want.length - cache.rankings.length);
for (let i = 0; i < Math.min(want.length, cache.rankings.length); i++) {
  if (JSON.stringify(want[i]) !== JSON.stringify(cache.rankings[i])) rowsDiff += 1;
}
// 캐시를 쓰지 않은 단계(도우미가 일반 다시 세기만 마침 — 캐시는 다음 발표가 쓴다)는 누적만 맞댄다.
const checkCache = a.checkCache !== "0";
const cacheRowsDiff = rowsDiff;
if (!checkCache) rowsDiff = 0;
const runsTotalDiff = (accum.runsTotal !== legacy.runsTotal ? 1 : 0) + (checkCache && cache.runsTotal !== legacy.runsTotal ? 1 : 0);

const BAD = ["voteCount", "rate", "videoId", "imageUrl"];
let badKeys = 0;
for (const g of gens.docs) {
  const d = g.data();
  if ("totalVotes" in d) badKeys += 1;
  for (const row of d.rows ?? []) for (const k of BAD) if (k in row) badKeys += 1;
}
const cacheBad = ("totalVotes" in cache ? 1 : 0) + cache.rankings.filter((r) => "voteCount" in r || "rate" in r).length;

emitResult({
  votes: rows.length,
  legacyRunsTotal: legacy.runsTotal,
  cacheRunsTotal: cache.runsTotal,
  accumCursorMs: accumSnap.exists ? accumSnap.data().cursorMs : null,
  loginCompleted,
  guestCompleted,
  // 캐시를 쓰지 않은 단계의 캐시는 지난 발표의 것이다(그 사이 지운 계정 기록이 남아 있을 수 있다) — 판정하지 않는다.
  guestRunsCounted: checkCache ? Math.max(0, cache.runsTotal - loginCompleted) : 0,
  mismatch: { voteCounts, runAccum, rows: rowsDiff, runsTotal: runsTotalDiff, total: voteCounts + runAccum + rowsDiff + runsTotalDiff },
  topOrder: want.slice(0, 5).map((r) => `${r.contestantId}:${r.crownScore}`),
  archive: { count: gens.size, expected: Number(a.expectArchive ?? gens.size), badKeys: badKeys + cacheBad },
  generationSequence: cache.generationSequence ?? null,
  checkCache,
  cacheRowsDiff,
  requestLeft: reqSnap.exists,
  jobLeft: jobSnap.exists,
  ms: Date.now() - t0,
});
process.exit(0);
