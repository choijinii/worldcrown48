/**
 * LOAD-1 심기 · 사건 프로그램 (에뮬레이터 전용). 지휘자(run-load.mjs)가 따로 띄운다 — 심은 데이터가
 * 발표 재기 프로그램의 메모리에 섞이지 않게.
 *
 *   --do setup    --tid T                         시험 대회 1개 + 엔트리 48개
 *   --do part     --tid T --plan '<json>' --part N   planStage 의 parts[N] 을 votes 로 심는다
 *   --do relink   --tid T --plan '<json>' --atMs X   planStage 의 relinks 를 실서비스 함수 relinkGuestVotes 로 옮긴다
 *   --do delete   --uid U --atMs X                 실서비스 함수 deleteUserVotes(계정 삭제 · 다시 세기 요청)
 *   --do takedown --tid T --cid C                  엔트리 내리기 표지(media.takedown)
 *
 * 서버 시각 자리(relinkedAt · requestedAt)에는 가상 시각 X 를 넣는다(발표 시계와 같은 시간축).
 */
import { adminDb as db, Timestamp, args, emitResult, fnLib } from "./emu.mjs";
import { planStage } from "./loadPlan.lib.mjs";

const a = args();
const CONTESTANTS = (tid) => Array.from({ length: 48 }, (_, i) => `${tid}c${i}`);
const VIDEO = (i) => `vid${String(i).padStart(8, "0")}`; // 11자 — 유튜브 영상 id 모양

async function setup(tid) {
  const batch = db.batch();
  CONTESTANTS(tid).forEach((cid, i) => {
    batch.set(db.collection("contestants").doc(cid), {
      tournamentId: tid,
      hostUid: "e2e-admin",
      order: i + 1,
      name: `엔트리${String(i + 1).padStart(2, "0")}`,
      nationality: "KR",
      affiliation: "",
      imageSearchKeyword: "",
      media: { type: "embed", embed: { videoId: VIDEO(i), start: 0, end: 15, sourceUrl: `https://www.youtube.com/watch?v=${VIDEO(i)}` } },
    });
  });
  const title = "LOAD-1 부하 시험 대회";
  batch.set(db.collection("tournaments").doc(tid), {
    title,
    titleI18n: { ko: title, en: "LOAD-1 Load Test", es: "LOAD-1 Load Test" },
    description: { ko: "", en: "", es: "" },
    keywords: ["시험"],
    category: "KPOP",
    status: "active",
    hostUid: "e2e-admin",
    // 화면이 읽는 마감(실제 시계 기준 · 7일 뒤). 발표 함수에는 지휘자가 가상 마감을 따로 넘긴다.
    tournamentDeadline: Timestamp.fromMillis(Date.now() + 7 * 86_400_000),
    currentRound: 1,
    totalContestants: 48,
    settings: { aiNews: false, multiLang: false, showRanking: true },
    featured: true,
    entryUnit: "individual",
    e2e: true,
    thumbnailPair: { a: CONTESTANTS(tid)[0], b: CONTESTANTS(tid)[1], aPos: 50, bPos: 50 },
    createdAt: Timestamp.now(),
  });
  await batch.commit();
  return { contestants: 48 };
}

async function seedPart(tid, plan, part) {
  const votes = planStage({ ...plan, tid, contestantIds: CONTESTANTS(tid) }).parts[part];
  const writer = db.bulkWriter();
  writer.onWriteError((err) => err.failedAttempts < 10);
  for (const v of votes) {
    writer.set(db.collection("votes").doc(v.id), {
      tournamentId: tid,
      userId: v.userId,
      runIndex: v.runIndex,
      isGuest: v.isGuest,
      round: v.round,
      matchId: v.matchId,
      contestantId: v.contestantId,
      createdAt: Timestamp.fromMillis(v.createdAtMs),
    });
  }
  await writer.close();
  return { written: votes.length };
}

async function relink(tid, plan, atMs) {
  const { relinkGuestVotes } = fnLib("linkSessionVote");
  const { relinks } = planStage({ ...plan, tid, contestantIds: CONTESTANTS(tid) });
  let linked = 0;
  for (const { anon, google } of relinks) {
    const res = await relinkGuestVotes(db, anon, google, new Set(), { serverTime: () => Timestamp.fromMillis(atMs) });
    linked += res.linked;
  }
  return { users: relinks.length, linked };
}

async function del(uid, atMs) {
  const { deleteUserVotes } = fnLib("onUserDelete");
  const deleted = await deleteUserVotes(db, uid, { serverTime: () => Timestamp.fromMillis(atMs) });
  return { deleted };
}

async function takedown(tid, cid) {
  // 실서비스 내리기(core/entryTakedown)와 같은 모양 — 엔트리는 남고 media 는 { type, takedown: { at } } 로 바뀐다.
  await db.collection("contestants").doc(cid).update({ media: { type: "embed", takedown: { at: Date.now() } } });
  return { cid, tid };
}

const t0 = Date.now();
let out;
switch (a.do) {
  case "setup": out = await setup(a.tid); break;
  case "part": out = await seedPart(a.tid, JSON.parse(a.plan), Number(a.part)); break;
  case "relink": out = await relink(a.tid, JSON.parse(a.plan), Number(a.atMs)); break;
  case "delete": out = await del(a.uid, Number(a.atMs)); break;
  case "takedown": out = await takedown(a.tid, a.cid); break;
  default: throw new Error(`모르는 --do ${a.do}`);
}
emitResult({ ...out, ms: Date.now() - t0 });
process.exit(0);
