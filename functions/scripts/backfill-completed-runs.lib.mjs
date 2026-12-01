/**
 * backfill-completed-runs.lib — 지난 완주 채우기 계획(순수 · LOCKER-1 PR B).
 *
 * roundProgress(complete:true) 문서를 계정별로 묶고, 익명 계정(옮겨지지 않은 게스트 판)은 뺀다(대표 2026-12-01).
 * 로그인 뒤 옮겨진 게스트 판은 이미 구글 uid 의 판이라 그대로 센다.
 */

/** @param {{id:string, userId?:unknown, tournamentId?:unknown, complete?:unknown}[]} docs */
export function groupCompletedRuns(docs) {
  /** @type {Map<string, {progressId:string, tournamentId:string}[]>} */
  const byUid = new Map();
  for (const d of docs) {
    if (d.complete !== true) continue;
    if (typeof d.userId !== "string" || !d.userId) continue;
    if (typeof d.tournamentId !== "string" || !d.tournamentId) continue;
    if (!byUid.has(d.userId)) byUid.set(d.userId, []);
    byUid.get(d.userId).push({ progressId: d.id, tournamentId: d.tournamentId });
  }
  return byUid;
}

/** 계정 기록(getUsers 결과) → 셀 계정 uid 목록. 없는 계정 · 로그인 수단 없는 계정(익명)은 뺀다. */
export function countableUids(uids, userRecords) {
  const byUid = new Map(userRecords.map((u) => [u.uid, u]));
  const keep = [];
  const skipped = { anonymous: 0, missing: 0 };
  for (const uid of uids) {
    const u = byUid.get(uid);
    if (!u) skipped.missing++;
    else if (!u.providerData || u.providerData.length === 0) skipped.anonymous++;
    else keep.push(uid);
  }
  return { keep, skipped };
}

/** 계정별 결과 → 요약(계정 수 · 판 수 · 배지 받을 계정 수). */
export function summarize(results) {
  const s = { accounts: 0, accountsWithNewRuns: 0, newRuns: 0, totalRuns: 0, turquoise: 0, crimson: 0 };
  for (const r of results) {
    s.accounts++;
    if (r.newRuns > 0) s.accountsWithNewRuns++;
    s.newRuns += r.newRuns;
    s.totalRuns += r.total;
    if (r.stamps.includes("turquoise")) s.turquoise++;
    if (r.stamps.includes("crimson")) s.crimson++;
  }
  return s;
}

/** 출력용 uid 가리기(앞 4글자). */
export const maskUid = (uid) => `${String(uid).slice(0, 4)}…`;
