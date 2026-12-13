/**
 * LOAD-1 발표 재기 프로그램 (에뮬레이터 전용) — 한 번 띄워 발표 한 번(또는 이어 세기 도우미 한 번)만 부른다.
 *
 *   node --expose-gc scripts/load/measure-publish.mjs --tid T --now <가상 발표 ms> --deadline <가상 마감 ms>
 *        [--helper] [--budget-ms N] [--page N]
 *
 * 크론 껍데기(scheduleRankingCache)와 같은 값을 넘긴다: 발표 시각 = 분 단위 · 예산 끝 = 시작 + RECOUNT_BUDGET_MS(400초)
 * (--budget-ms 로 줄일 수 있다 — 통합 시험이 이어 세기를 흉내 낸다). 시계는 가상 시계: 발표 시각에서 출발해
 * 실제로 흐른 만큼 흐른다(예산 · 임대 · 소요 시간이 실제와 같다).
 *
 * 재는 것: 실행 시간 · 최고 메모리(rss · 50ms 표본 · 시작 전 기준값) · 읽은 문서(코드가 센 종류별 + 이 프로그램이
 * 모든 조회에서 센 합계) · 쓴 문서(모든 쓰기 묶음 · 트랜잭션의 쓰기 수).
 */
import { args, emitResult, fnLib, fnAdmin } from "./emu.mjs";
import { adminDb as db } from "./emu.mjs";

const a = args();
const fs = fnAdmin("@google-cloud/firestore");
const { AggregateQuery } = fnAdmin("@google-cloud/firestore/build/src/reference/aggregate-query.js");

// ── 읽기 · 쓰기 세기 (재기만 · 동작은 그대로) ─────────────────────────────────────
const io = { reads: 0, writes: 0 };
const wrap = (proto, name, after) => {
  const orig = proto[name];
  proto[name] = async function (...xs) {
    const pre = after.pre ? after.pre(this, xs) : undefined;
    const res = await orig.apply(this, xs);
    after.post?.(res, pre, xs);
    return res;
  };
};
wrap(fs.Query.prototype, "get", { post: (snap) => (io.reads += Math.max(1, snap.size)) });
wrap(fs.DocumentReference.prototype, "get", { post: () => (io.reads += 1) });
wrap(fs.Transaction.prototype, "get", { post: (r) => (io.reads += r && typeof r.size === "number" ? Math.max(1, r.size) : 1) });
wrap(AggregateQuery.prototype, "get", { post: (snap) => (io.reads += Math.max(1, Math.ceil((snap.data().count ?? 0) / 1000))) });
wrap(fs.WriteBatch.prototype, "_commit", { pre: (self) => self._ops.length, post: (_r, n) => (io.writes += n) });

// 실서비스 함수 인스턴스처럼 함수 전체(functions/lib/index.js)를 먼저 불러 둔다 — 시작 메모리가 실제와 가깝게
// (발표 모듈만 부르면 다른 함수 코드 몫만큼 메모리가 적게 나온다).
fnLib("index");

// ── 메모리 표본 ───────────────────────────────────────────────────────────────────
const MB = 1_048_576;
if (global.gc) global.gc();
const baseRssMb = process.memoryUsage().rss / MB;
let peakRssMb = baseRssMb;
let peakHeapMb = process.memoryUsage().heapUsed / MB;
const sample = () => {
  const m = process.memoryUsage();
  peakRssMb = Math.max(peakRssMb, m.rss / MB);
  peakHeapMb = Math.max(peakHeapMb, m.heapUsed / MB);
};
const timer = setInterval(sample, 50);

const store = fnLib("core/rankingAccumStore");
const nowMs = Number(a.now);
const realStart = Date.now();
const clock = () => nowMs + (Date.now() - realStart);
const budgetMs = a["budget-ms"] ? Number(a["budget-ms"]) : undefined;
const pageSize = a.page ? Number(a.page) : undefined;

let out;
if (a.helper) {
  const jobBefore = (await db.collection(store.JOBS).doc(a.tid).get()).exists;
  const res = await store.runRecountHelper(db, { clock, budgetMs, pageSize });
  const jobAfter = (await db.collection(store.JOBS).doc(a.tid).get()).exists;
  out = {
    mode: jobAfter ? "recount-pending" : res.finalCaches > 0 ? "final-recount" : "recount",
    helper: { ...res, jobBefore, jobAfter },
    shadow: "skipped",
    cacheWritten: res.finalCaches > 0,
    reads: null,
  };
} else {
  const log = await store.publishTournament(db, a.tid, Number(a.deadline), nowMs, {
    clock,
    deadlineAtMs: clock() + (budgetMs ?? store.RECOUNT_BUDGET_MS),
    recountPageSize: pageSize,
  });
  out = { mode: log.mode, shadow: log.shadow, cacheWritten: log.cacheWritten, reads: log.reads, readsFixed: log.readsFixed, endMs: log.endMs, logMs: log.ms, logRssMb: log.rssMb };
}
const ms = Date.now() - realStart;
sample();
clearInterval(timer);
emitResult({ ...out, ms, baseRssMb, peakRssMb, peakHeapMb, readsTotal: io.reads, writes: io.writes });
process.exit(0);
