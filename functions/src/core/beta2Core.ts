/**
 * beta2Core — 2차 베타 신청 저장 핵심 (LANDING-1 §4-8).
 *
 * 사전등록(waitlistCore)과 같은 틀: 메일 정규화 · 형식 검사 · 문서 ID = sha256(메일) · 같은 메일은 한 번만 ·
 * 시험 메일(@wc48.test)은 시험 모음으로. 다른 점: **선착순 번호가 없다** — 문서 하나를 읽고 만드는 트랜잭션뿐이다.
 * 처음 들어온 경로는 `first_utm_*` 낱칸으로 붙인다(분석 이벤트의 이름과 같다).
 *
 * 저장 = `beta2Applicants`(시험 = `beta2Applicants_test`): { email, createdAt, lang?, first_utm_source? … first_utm_term? }
 * 브라우저는 읽지도 쓰지도 못한다(firestore.rules) — Admin SDK 만.
 *
 * 마감 시각은 여기서 보지 않는다. 닫기는 화면이 한다(환경 변수 BETA2_CLOSE_AT — 대표가 정한다).
 * 신청자를 명단 로그인 통과(config/betaAllowlist)에 자동으로 넣지 않는다 — 사람이 넣는다.
 *
 * Firestore · 서버 시각 표지는 주입받는다(waitlistCore 와 같은 이유 — 콜러블과 에뮬레이터 시험이 같은 코드를 돈다).
 */
import type { Firestore } from "firebase-admin/firestore";
import {
  WaitlistInputError,
  isTestEmail,
  isValidWaitlistEmail,
  normalizeEmail,
  sanitizeLang,
  sanitizeUtm,
  waitlistDocId,
  type RegisterDeps,
  type RegisterResult,
} from "./waitlistCore";

export const BETA2_COLLECTION = "beta2Applicants";
export const BETA2_TEST_COLLECTION = "beta2Applicants_test";

export async function registerBeta2Core(
  db: Firestore,
  input: Record<string, unknown>,
  deps: RegisterDeps,
): Promise<RegisterResult> {
  const email = normalizeEmail(input.email);
  if (!isValidWaitlistEmail(email)) throw new WaitlistInputError();
  const utm = sanitizeUtm(input.utm);
  const lang = sanitizeLang(input.lang);

  const entry: Record<string, unknown> = { email, createdAt: deps.serverTime() };
  if (lang) entry.lang = lang;
  for (const [key, value] of Object.entries(utm ?? {})) entry[`first_utm_${key}`] = value;

  const ref = db.collection(isTestEmail(email) ? BETA2_TEST_COLLECTION : BETA2_COLLECTION).doc(waitlistDocId(email));
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return { status: "duplicate" };
    tx.create(ref, entry);
    return { status: "registered" };
  });
}
