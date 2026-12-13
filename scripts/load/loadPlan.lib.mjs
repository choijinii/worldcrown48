/**
 * LOAD-1 차트 증분 집계 부하 시험 — 판 계획(순수 · I/O 없음).
 *
 * 가상 팬의 판(Run)을 실제 대진 규칙대로 만든다: 라운드 1~4 는 둘 중 하나(24·12·6·3 Match),
 * THE FINAL 은 4라운드 승자 3개 중 1개(1v1 로 쪼개지 않는다) → 한 판 46건.
 * 앞쪽 엔트리가 조금 더 자주 이기게 기울인다(T5 E2E 와 같은 0.7) — 실제 인기 차이처럼 순서가 갈리게.
 *
 * 같은 씨앗(seed)이면 같은 기록이 나온다. 시험 대회 한 곳에만 쓰며, 실서비스에는 쓰지 않는다.
 */

export const RUN_VOTES = 46;

/** 결정적 난수(mulberry32) — T5 시험들과 같은 생성기. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 한 판의 선택 기록. `take` 가 있으면 앞에서 그만큼만(중간에 그만둔 판).
 * @param {{tid:string,contestantIds:string[],userId:string,runIndex:number,isGuest:boolean,startMs:number,stepMs:number,seed:number,take?:number}} o
 * @returns {{id:string,userId:string,runIndex:number,isGuest:boolean,round:number,matchId:string,contestantId:string,createdAtMs:number}[]}
 */
export function makeRun({ tid, contestantIds, userId, runIndex, isGuest, startMs, stepMs, seed, take }) {
  const r = rng(seed);
  const order = new Map(contestantIds.map((c, i) => [c, i]));
  const field = contestantIds.slice();
  for (let i = field.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [field[i], field[j]] = [field[j], field[i]];
  }
  const out = [];
  let t = startMs;
  const push = (round, m, contestantId) => {
    out.push({
      id: `${tid}_${userId}_${runIndex}_r${round}m${m}`,
      userId,
      runIndex,
      isGuest,
      round,
      matchId: `${tid}:r${round}:m${m}`,
      contestantId,
      createdAtMs: t,
    });
    t += stepMs;
  };
  let cur = field;
  for (let round = 1; round <= 4; round++) {
    const winners = [];
    for (let m = 0; m < cur.length / 2; m++) {
      const a = cur[2 * m];
      const b = cur[2 * m + 1];
      const favored = order.get(a) < order.get(b) ? a : b;
      const other = favored === a ? b : a;
      const w = r() < 0.7 ? favored : other;
      winners.push(w);
      push(round, m, w);
    }
    cur = winners;
  }
  const final3 = cur.slice().sort((x, y) => order.get(x) - order.get(y));
  push(5, 0, r() < 0.6 ? final3[0] : final3[Math.floor(r() * 3)]);
  return take === undefined ? out : out.slice(0, take);
}

const STEP_MIN_MS = 5_000;
const STEP_MAX_MS = 20_000;
const RUN_MAX_MS = RUN_VOTES * STEP_MAX_MS;

/** 섞기 비율(누적 경계) — 게스트 10% · 그만둔 판 3% · 옮길 게스트 판 1% · 게스트로 시작해 로그인으로 끝낸 판 0.5%. */
const MIX = { guest: 0.1, quit: 0.13, relink: 0.14, continued: 0.145 };
/** 단계의 새 판 중 발표 A 뒤(B 구간)에 시작하는 몫. */
const LATE_SHARE = 0.05;

/**
 * 한 단계의 새 판 `runs` 개를 만든다. 시각: 대부분 [startMs, endAMs) 에 시작(끝 무렵 시작한 판은 A 경계에 걸친다),
 * 5% 는 B 구간. 옮김은 relinkAtMs 에 한 번에 한다(지휘자가 실서비스 함수 relinkGuestVotes 로).
 *
 * parts[0] = createdAt < endA(발표 A 전에 심음) · parts[1] = [endA, relinkAt) · parts[2] = [relinkAt, endB)(옮긴 뒤에 심음).
 */
export function planStage({ seed, tid, contestantIds, stage, runs, startMs, endAMs, relinkAtMs, endBMs }) {
  const r = rng(seed * 1_000 + stage);
  const between = (lo, hi) => lo + Math.floor(r() * Math.max(1, hi - lo));
  const counts = { login: 0, guest: 0, quit: 0, relink: 0, continued: 0, voteDocs: 0 };
  const relinks = [];
  const votes = [];
  let user = null; // { id, left, next } — 로그인 팬 한 사람이 1~5판
  let n = 0;

  for (let i = 0; i < runs; i++) {
    const kind = r();
    const step = between(STEP_MIN_MS, STEP_MAX_MS + 1);
    const late = r() < LATE_SHARE;
    const start = late ? between(endAMs, endBMs - RUN_MAX_MS) : between(startMs, endAMs);
    const runSeed = Math.floor(r() * 2 ** 31);
    const base = { tid, contestantIds, stepMs: step, seed: runSeed };
    n += 1;

    if (kind < MIX.guest) {
      counts.guest += 1;
      votes.push(...makeRun({ ...base, userId: `g${stage}_${n}`, runIndex: 1, isGuest: true, startMs: Math.min(start, endBMs - RUN_MAX_MS) }));
    } else if (kind < MIX.quit) {
      counts.quit += 1;
      votes.push(...makeRun({ ...base, userId: `q${stage}_${n}`, runIndex: 1, isGuest: false, startMs: Math.min(start, endBMs - RUN_MAX_MS), take: between(5, RUN_VOTES) }));
    } else if (kind < MIX.relink) {
      counts.relink += 1;
      const anon = `a${stage}_${n}`;
      relinks.push({ anon, google: `g${anon}` });
      votes.push(...makeRun({ ...base, userId: anon, runIndex: 1, isGuest: true, startMs: Math.min(start, relinkAtMs - RUN_MAX_MS) }));
    } else if (kind < MIX.continued) {
      counts.continued += 1;
      const anon = `c${stage}_${n}`;
      const google = `g${anon}`;
      relinks.push({ anon, google });
      const k = between(5, 41);
      const full = makeRun({ ...base, userId: anon, runIndex: 1, isGuest: true, startMs: relinkAtMs - k * step - 1_000 });
      full.forEach((v, j) => {
        if (j < k) {
          votes.push(v);
        } else {
          votes.push({
            ...v,
            id: `${tid}_${google}_1_r${v.round}m${v.matchId.split(":m")[1]}`,
            userId: google,
            isGuest: false,
            createdAtMs: relinkAtMs + 60_000 + (j - k) * step,
          });
        }
      });
    } else {
      counts.login += 1;
      if (!user || user.left === 0) user = { id: `u${stage}_${n}`, left: 1 + Math.floor(r() * 5), next: 1 };
      votes.push(...makeRun({ ...base, userId: user.id, runIndex: user.next, isGuest: false, startMs: Math.min(start, endBMs - RUN_MAX_MS) }));
      user.left -= 1;
      user.next += 1;
    }
  }

  counts.voteDocs = votes.length;
  const parts = [[], [], []];
  for (const v of votes) {
    if (v.createdAtMs < endAMs) parts[0].push(v);
    else if (v.createdAtMs < relinkAtMs) parts[1].push(v);
    else parts[2].push(v);
  }
  return { parts, relinks, counts };
}
