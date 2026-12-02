#!/usr/bin/env node
/**
 * navy-badge.mjs — 네이비 크라운 1기 지급 (LOCKER-1 PR B · 지시서 §4-6).
 *
 * 운영자 계정(worldcrown48@gmail.com) + 베타 명단(config/betaAllowlist.emails · 1차 · 2차)의 메일로 계정을 찾아
 * users/{uid}.badges.navy = { grantedAt, cohort: 1 } 를 적는다. 이미 받은 계정은 건너뛴다.
 * 기본은 dry-run — 줄 계정 수 · 이미 받은 수 · 계정이 없는 메일(가림)만 찍는다. 대표 확인 뒤 --apply.
 * 사전등록자 자동 지급 · 기한은 BADGE-NAVY-1(이번 아님).
 *
 *   FIREBASE_ADMIN_SDK_KEY="$(cat <키파일>)" node functions/scripts/navy-badge.mjs
 *   FIREBASE_ADMIN_SDK_KEY="$(cat <키파일>)" node functions/scripts/navy-badge.mjs --apply
 */
import admin from "firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { NAVY_OPERATOR_EMAILS, maskEmail, planNavyGrants } from "./navy-badge.lib.mjs";

const apply = process.argv.includes("--apply");

function init() {
  const raw = process.env.FIREBASE_ADMIN_SDK_KEY;
  if (raw) {
    const json = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
    admin.initializeApp({ credential: admin.credential.cert(json) });
  } else {
    admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? "demo-wc48" });
  }
}

async function main() {
  init();
  const db = admin.firestore();
  const allow = (await db.doc("config/betaAllowlist").get()).get("emails") ?? [];
  const emails = [...new Set([...NAVY_OPERATOR_EMAILS, ...allow].map((e) => String(e).trim().toLowerCase()).filter(Boolean))];

  const accounts = [];
  for (let i = 0; i < emails.length; i += 100) {
    const r = await admin.auth().getUsers(emails.slice(i, i + 100).map((email) => ({ email })));
    accounts.push(...r.users.filter((u) => u.email).map((u) => ({ email: u.email, uid: u.uid })));
  }
  const userDocs = await Promise.all(accounts.map((a) => db.doc(`users/${a.uid}`).get()));
  const alreadyNavy = userDocs.filter((d) => d.exists && d.get("badges.navy") != null).map((d) => d.id);

  const plan = planNavyGrants({ operatorEmails: NAVY_OPERATOR_EMAILS, allowlist: allow, accounts, alreadyNavy });
  console.log(apply ? "[실행] 네이비를 적습니다" : "[dry-run] 쓰지 않았습니다");
  console.log(`대상 메일 ${emails.length}개(운영자 ${NAVY_OPERATOR_EMAILS.length} · 베타 명단 ${allow.length})`);
  console.log(`  줄 계정 ${plan.grant.length}개(운영자 ${plan.grant.filter((g) => g.source === "operator").length} · 베타 ${plan.grant.filter((g) => g.source === "beta").length})`);
  console.log(`  이미 받은 계정 ${plan.already.length}개`);
  console.log(`  계정이 없는 메일 ${plan.missingEmails.length}개: ${plan.missingEmails.map(maskEmail).join(", ") || "-"}`);

  if (!apply) return;
  for (const g of plan.grant) {
    await db.doc(`users/${g.uid}`).set(
      { uid: g.uid, badges: { navy: { grantedAt: FieldValue.serverTimestamp(), cohort: 1, source: g.source } }, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  }
  console.log(`적었습니다: ${plan.grant.length}개`);
}

main().catch((e) => {
  console.error("ERR", e.message);
  process.exit(1);
});
