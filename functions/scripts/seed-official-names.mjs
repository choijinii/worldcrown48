#!/usr/bin/env node
/**
 * seed-official-names.mjs — 우리 이름 사전 첫 채우기 (ENTRY-NAME-2 · 원장 D-170).
 *
 * 기본은 **dry-run**: 넣을 짝 수 · 엇갈린 짝을 보여 주기만 한다. `--write` 일 때만 official_names 에 쓴다(같은 열쇠면 덮음).
 * 계획은 seed-official-names.lib.mjs(단위 시험). 쓰기는 nameLookupStore.upsertDictionaryRow 와 같은 모양.
 *
 * Usage (관리자 열쇠):
 *   FIREBASE_ADMIN_SDK_KEY="$(cat <키파일>)" node functions/scripts/seed-official-names.mjs
 *   FIREBASE_ADMIN_SDK_KEY="$(cat <키파일>)" node functions/scripts/seed-official-names.mjs --write
 */
import admin from "firebase-admin";
import { planDictionaryRows } from "./seed-official-names.lib.mjs";

const norm = (s) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

async function main() {
  const write = process.argv.includes("--write");
  const raw = process.env.FIREBASE_ADMIN_SDK_KEY;
  if (!raw) {
    console.error("ABORT: FIREBASE_ADMIN_SDK_KEY 가 필요하다.");
    process.exit(1);
  }
  const sa = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
  admin.initializeApp({ credential: admin.credential.cert(sa) });
  const db = admin.firestore();
  const tournaments = (await db.collection("tournaments").get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const contestants = (await db.collection("contestants").get()).docs.map((d) => d.data());
  const { rows, conflicts } = planDictionaryRows(tournaments, contestants);
  console.log(`project: ${sa.project_id} · 넣을 짝 ${rows.length}개 · 엇갈려 뺀 짝 ${conflicts.length}개`);
  for (const c of conflicts) console.log(`  · 엇갈림: ${c.ko} (${c.affiliation || "소속 없음"}) → ${c.ens.join(" / ")}`);
  if (!write) {
    console.log("DRY-RUN — 쓰지 않았다. --write 로 쓴다.");
    return;
  }
  for (let i = 0; i < rows.length; i += 400) {
    const batch = db.batch();
    for (const r of rows.slice(i, i + 400)) {
      batch.set(db.collection("official_names").doc(`${norm(r.ko)}|${norm(r.affiliation)}`), {
        ...r,
        source: "seed-2026-12",
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }
  console.log(`WRITE — ${rows.length}개 썼다.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
