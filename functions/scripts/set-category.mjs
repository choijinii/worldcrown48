#!/usr/bin/env node
/**
 * set-category.mjs — 채워진 `categories` 에 카테고리 하나를 더하거나 상태를 바꾼다(CELEB-1B · 쪽지 D-184).
 *
 *   node functions/scripts/set-category.mjs --add CELEB                    # 미리 보기(기본) — 아무것도 쓰지 않는다
 *   node functions/scripts/set-category.mjs --add CELEB --apply            # 쓰기 — 대표 허락 뒤에만
 *   node functions/scripts/set-category.mjs --status CELEB live [--apply]
 *
 * 다시 돌려도 같다 — 이미 있으면(이미 그 상태면) 쓰지 않는다. 쓰기는 한 트랜잭션(읽기 → 계획 → 쓰기). 쓴 뒤 다시 읽어 보인다.
 * 인증: FIREBASE_ADMIN_SDK_KEY(서비스 계정 JSON 원문 또는 base64). FIRESTORE_EMULATOR_HOST 가 있으면 에뮬레이터만.
 */
import admin from "firebase-admin";
import { planAddCategory, planSetStatus } from "./seed-categories.lib.mjs";

const PROJECT = "worldcrown48";
const USAGE = "사용법: --add <ID> [--apply] 또는 --status <ID> <hidden|scheduled|live> [--apply]";

function parse(argv) {
  const apply = argv.includes("--apply");
  const [cmd, id, status, ...more] = argv.filter((a) => a !== "--apply");
  if (cmd === "--add" && id && status === undefined) return { cmd, id, apply };
  if (cmd === "--status" && id && status && more.length === 0) return { cmd, id, status, apply };
  throw new Error(USAGE);
}

function connect() {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? "demo-wc48" });
    return `에뮬레이터 ${process.env.FIRESTORE_EMULATOR_HOST}`;
  }
  const raw = process.env.FIREBASE_ADMIN_SDK_KEY;
  if (!raw) throw new Error("FIREBASE_ADMIN_SDK_KEY 가 없다 — 멈춘다");
  const sa = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
  if (sa.project_id !== PROJECT) throw new Error(`열쇠의 프로젝트가 ${sa.project_id} — 멈춘다`);
  admin.initializeApp({ credential: admin.credential.cert(sa) });
  return `실서비스 ${PROJECT}`;
}

function table(title, docs) {
  console.log(`\n${title}\norder | id | 상태 | phase | ko / en / es`);
  for (const c of [...docs].sort((a, b) => a.order - b.order)) {
    console.log(`${c.order} | ${c.id} | ${c.status} | ${c.phase} | ${c.name?.ko} / ${c.name?.en} / ${c.name?.es}`);
  }
}

async function main() {
  const opts = parse(process.argv.slice(2));
  console.log(`${connect()} · ${opts.apply ? "쓰기" : "미리 보기"}`);
  const db = admin.firestore();
  const col = db.collection("categories");
  const docsOf = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));

  await db.runTransaction(async (tx) => {
    const now = docsOf(await tx.get(col));
    table("지금", now);
    console.log("");
    if (opts.cmd === "--add") {
      const plan = planAddCategory(now, opts.id);
      if (plan.exists) return console.log(`이미 있음: ${opts.id} — 덮지 않는다(바뀐 것 0)`);
      for (const r of plan.reorder) console.log(`순서 바꿈: ${r.id} ${r.from} → ${r.to}`);
      console.log(`새로 만듦: ${JSON.stringify(plan.create)}`);
      if (!opts.apply) return;
      for (const r of plan.reorder) tx.update(col.doc(r.id), { order: r.to });
      tx.create(col.doc(opts.id), plan.create);
    } else {
      const plan = planSetStatus(now, opts.id, opts.status);
      if (!plan.changed) return console.log(`이미 ${plan.to}: ${plan.id} — 바뀐 것 0`);
      console.log(`상태 바꿈: ${plan.id} ${plan.from} → ${plan.to}`);
      if (opts.apply) tx.update(col.doc(plan.id), { status: plan.to });
    }
  });

  if (opts.apply) table("쓴 뒤 다시 읽음", docsOf(await col.get()));
  else console.log("\n미리 보기만 했다. 실제로 쓰려면 대표 허락 뒤 --apply.");
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
