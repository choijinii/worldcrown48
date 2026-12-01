#!/usr/bin/env node
/**
 * backfill-completed-runs.mjs — 지난 완주를 라커룸 완주 수로 채운다 (LOCKER-1 PR B · 대표 2026-12-01).
 *
 * roundProgress(complete:true) 를 계정별로 묶어(익명 계정 = 옮겨지지 않은 게스트 판은 뺀다) 계정마다:
 *   표지 users/{uid}/completedRunLog/{판 id} 가 없는 판만 표지를 만들고 completedRuns = 표지 수로 맞춘다 —
 *   배포(onRunCompleted)와 이 스크립트 사이에 끝난 판이 두 번 세지지 않는다. 결과가 100 · 1,000 을 넘고
 *   earnedAt 이 없으면 badges.{turquoise|crimson}.earnedAt 도 적는다(functions/src/core/runCountStore).
 *
 * 기본은 dry-run — 계정 수 · 판 수 · 배지 받을 계정 수만 찍고 아무것도 쓰지 않는다. 대표 확인 뒤 --apply.
 * 출력에 uid 원문 · 메일은 남기지 않는다.
 *
 * 먼저 함수 빌드(functions/lib)가 있어야 한다: (cd functions && npm run build)
 *   FIREBASE_ADMIN_SDK_KEY="$(cat <키파일>)" node functions/scripts/backfill-completed-runs.mjs
 *   FIREBASE_ADMIN_SDK_KEY="$(cat <키파일>)" node functions/scripts/backfill-completed-runs.mjs --apply
 * 에뮬레이터: FIRESTORE_EMULATOR_HOST · FIREBASE_AUTH_EMULATOR_HOST 가 있으면 그쪽(--project demo-…).
 */
import admin from "firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { countableUids, groupCompletedRuns, maskUid, summarize } from "./backfill-completed-runs.lib.mjs";
import runCountStore from "../lib/core/runCountStore.js";

const { backfillUserRuns } = runCountStore;

function parseArgs(argv) {
  const out = { apply: false, project: undefined, verbose: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") out.apply = true;
    else if (a === "--verbose") out.verbose = true;
    else if (a === "--project") out.project = argv[++i];
    else if (a === "--help" || a === "-h") {
      console.log("backfill-completed-runs [--apply] [--verbose] [--project id]  (기본 dry-run)");
      process.exit(0);
    } else throw new Error(`알 수 없는 인자: ${a}`);
  }
  return out;
}

function init(project) {
  const raw = process.env.FIREBASE_ADMIN_SDK_KEY;
  if (raw) {
    const json = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
    admin.initializeApp({ credential: admin.credential.cert(json) });
  } else {
    admin.initializeApp({ projectId: project ?? process.env.GCLOUD_PROJECT ?? "demo-wc48" });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  init(args.project);
  const db = admin.firestore();

  const snap = await db.collection("roundProgress").where("complete", "==", true).get();
  const byUid = groupCompletedRuns(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  const uids = [...byUid.keys()];

  const records = [];
  for (let i = 0; i < uids.length; i += 100) {
    const r = await admin.auth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
    records.push(...r.users);
  }
  const { keep, skipped } = countableUids(uids, records);

  const results = [];
  for (const uid of keep) {
    const r = await backfillUserRuns(db, uid, byUid.get(uid), FieldValue, { apply: args.apply });
    results.push(r);
    if (args.verbose) console.log(`  ${maskUid(uid)} 새 판 ${r.newRuns} · 합 ${r.total} · 배지 ${r.stamps.join(",") || "-"}`);
  }
  const s = summarize(results);
  console.log(args.apply ? "[실행] 채웠습니다" : "[dry-run] 쓰지 않았습니다");
  console.log(`완주 판(roundProgress complete) ${snap.size}건 · 계정 ${uids.length}개`);
  console.log(`  세지 않는 계정: 익명 ${skipped.anonymous} · 계정 없음 ${skipped.missing}`);
  console.log(`  세는 계정 ${s.accounts}개 · 그중 새로 채울 계정 ${s.accountsWithNewRuns}개`);
  console.log(`  새로 셀 판 ${s.newRuns}건 · 채운 뒤 완주 수 합 ${s.totalRuns}`);
  console.log(`  배지 받을 계정: 터쿼이즈 ${s.turquoise} · 크림슨 ${s.crimson}`);
}

main().catch((e) => {
  console.error("ERR", e.message);
  process.exit(1);
});
