/**
 * newsSettings — 뉴스 편집기 설정창 서버(NEWS-3 PR 3b · 결정 S · 대표 추천 2026-11-29). 화면은 A줄 newsdesk 탭.
 *
 *   getNewsSettings  {} → { topics, interim, locked, policy: { lines, updatedAt } }
 *     · topics  = { open, result, weekly, streak, runaway, press, editorial, feature: boolean }(config/newsTopics · 없으면 모두 켬)
 *     · interim = { streakPublishes, runawayGap, runawayPublishes, minRuns }(config/newsInterim · 없으면 14 · 100 · 4 · 10)
 *     · locked  = 원장 원칙 · 금지 줄(🔒 · 읽기 전용) { group, source, locked: true, text }[]
 *     · policy  = 원칙 · 금지 줄(config/newsPolicy · group · enabled) — 저장은 지금처럼 saveNewsPolicy
 *     · auto    = { max, day, count, waiting } — 하루 자동 초안 한도 · 오늘(KST) 만든 수 · 대기 줄 수(NEWS-4 PR 4a · 원장 D-137)
 *     · crownLock = { locked, fans, tournaments, unlockedAt, countedAt } — 크라운 카드 언급 잠금(NEWS-15 · 보기만 · 손 스위치 없음)
 *   saveNewsSettings { autoDraftMax?: 1~50 정수 } 도 받는다(config/newsAuto · 기록 key "auto.max")
 *   saveNewsSettings { topics?: 일부, interim?: 일부, reason } → { topics, interim }
 *     · 이유 필수 · 바뀐 것만 news_settings_log 에 { by, at, reason, changes[{ key, from, to }] }
 *     · 거절 invalid-argument details.code = reason-required | bad-topic | bad-number | no-change | bad-shape
 * 관리자만(requireAdmin). 문서 셋 · 기록은 브라우저에서 직접 읽거나 쓰지 못한다(firestore.rules).
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldValue } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { adminAuth, adminDb } from "./admin";
import { readCrownLock, refreshCrownLock } from "./core/newsCrownLockStore";
import { ALLOWED_ORIGINS } from "./cors";
import { requireAdmin } from "./core/requireAdmin";
import { NEWS_INTERIM_DOC, interimSettingsFrom } from "./core/newsAfterChartCore";
import { LOCKED_RULES, NEWS_SETTINGS_LOG, NEWS_TOPICS_DOC, planSettingsSave, topicsFrom } from "./core/newsSettingsCore";
import { NEWS_POLICY_DOC, policyLinesFromDoc } from "./core/newsPolicyCore";
import { NEWS_AUTO_DOC, autoMaxFrom } from "./core/newsAutoQuota";
import { autoDraftStatus } from "./newsAutoStore";

export const getNewsSettings = onCall({ secrets: ["ADMIN_UID"], cors: ALLOWED_ORIGINS }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const [t, i, p, auto, crown] = await Promise.all([
    adminDb.doc(NEWS_TOPICS_DOC).get(),
    adminDb.doc(NEWS_INTERIM_DOC).get(),
    adminDb.doc(NEWS_POLICY_DOC).get(),
    autoDraftStatus(),
    readCrownLock(adminDb),
  ]);
  const at = (p.data()?.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? null;
  // 아직 한 번도 세지 않았으면(배포 첫날 00:05 전) 지금 한 번 센다 — 화면이 0 / 1,000 으로 보이지 않게.
  const crownLock = crown.countedAt === null ? await refreshCrownLock(adminDb, (n, pt) => adminAuth.listUsers(n, pt), Date.now()).catch((e) => (logger.error("news crown lock: first count failed", e), crown)) : crown;
  return {
    crownLock,
    topics: topicsFrom(t.data()),
    interim: interimSettingsFrom(i.data()),
    locked: LOCKED_RULES,
    auto,
    policy: { lines: p.exists ? policyLinesFromDoc(p.data()) : [], updatedAt: at },
  };
});

export const saveNewsSettings = onCall({ secrets: ["ADMIN_UID"], cors: ALLOWED_ORIGINS }, async (req) => {
  requireAdmin(req.auth?.uid, process.env.ADMIN_UID);
  const uid = req.auth!.uid;
  return adminDb.runTransaction(async (tx) => {
    const [t, i, a] = await Promise.all([tx.get(adminDb.doc(NEWS_TOPICS_DOC)), tx.get(adminDb.doc(NEWS_INTERIM_DOC)), tx.get(adminDb.doc(NEWS_AUTO_DOC))]);
    const plan = planSettingsSave({ topics: topicsFrom(t.data()), interim: interimSettingsFrom(i.data()), autoMax: autoMaxFrom(a.data()) }, req.data, uid, Date.now());
    if (!plan.ok) throw new HttpsError("invalid-argument", "설정을 저장할 수 없습니다.", { code: plan.code });
    tx.set(adminDb.doc(NEWS_TOPICS_DOC), { topics: plan.topics, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    tx.set(adminDb.doc(NEWS_INTERIM_DOC), { ...plan.interim, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    tx.set(adminDb.doc(NEWS_AUTO_DOC), { max: plan.autoMax, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    tx.set(adminDb.collection(NEWS_SETTINGS_LOG).doc(), plan.log);
    return { topics: plan.topics, interim: plan.interim, autoDraftMax: plan.autoMax };
  });
});
