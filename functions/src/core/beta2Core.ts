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
 * BETA-GATE-2 (2026-12-07 대표) — 신청이 저장되면 같은 호출 안에서 그 주소를 통과 명단(config/betaAllowlist.emails)에
 * 더한다(addToBetaAllowlist). 2차 베타는 공개 모집이라 신청자가 곧 명단이다. 구글 로그인 요구는 그대로다 —
 * 명단은 "들어올 수 있는 구글 메일"일 뿐이고, 통과증은 여전히 /beta 에서 로그인한 계정에만 나간다(betaPass).
 * 시험 메일은 명단에 넣지 않는다 · 명단 문서가 없으면 만들지 않는다 · 명단 추가가 실패해도 신청은 성공이다(신청이 먼저).
 * 같은 메일로 다시 신청해도(duplicate) 명단에 없으면 그때 더한다 — 이미 있으면 그대로.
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
/** 런칭 전 커튼을 지나게 해 주는 구글 메일 목록(BETA-PASS-1) — 칸 emails: string[]. */
export const BETA_ALLOWLIST_PATH = "config/betaAllowlist";

export interface Beta2Deps extends RegisterDeps {
  /** FieldValue.arrayUnion (부르는 쪽 SDK 의 것) — 이미 있는 주소는 다시 들어가지 않는다. */
  arrayUnion: (...values: string[]) => unknown;
  /** 명단 추가가 실패했을 때 알림(로그). 주소를 넘기지 않는다. */
  onAllowlistError?: (err: unknown) => void;
}

export type AllowlistResult = "added" | "test-skipped" | "no-list";

/** 통과 명단에 주소 하나를 더한다(소문자로 다듬어). 시험 메일은 넣지 않고, 명단 문서가 없으면 만들지 않는다. */
export async function addToBetaAllowlist(
  db: Firestore,
  rawEmail: string,
  deps: Pick<Beta2Deps, "arrayUnion">,
): Promise<AllowlistResult> {
  const email = normalizeEmail(rawEmail);
  if (isTestEmail(email)) return "test-skipped";
  const ref = db.doc(BETA_ALLOWLIST_PATH);
  if (!(await ref.get()).exists) return "no-list";
  await ref.update({ emails: deps.arrayUnion(email) });
  return "added";
}

export async function registerBeta2Core(
  db: Firestore,
  input: Record<string, unknown>,
  deps: Beta2Deps,
): Promise<RegisterResult> {
  const email = normalizeEmail(input.email);
  if (!isValidWaitlistEmail(email)) throw new WaitlistInputError();
  const utm = sanitizeUtm(input.utm);
  const lang = sanitizeLang(input.lang);

  const entry: Record<string, unknown> = { email, createdAt: deps.serverTime() };
  if (lang) entry.lang = lang;
  for (const [key, value] of Object.entries(utm ?? {})) entry[`first_utm_${key}`] = value;

  const ref = db.collection(isTestEmail(email) ? BETA2_TEST_COLLECTION : BETA2_COLLECTION).doc(waitlistDocId(email));
  const result = await db.runTransaction<RegisterResult>(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return { status: "duplicate" };
    tx.create(ref, entry);
    return { status: "registered" };
  });

  // 다시 신청한 분(duplicate)도 명단에 없으면 그때 더한다 — 이미 있으면 그대로(arrayUnion). 대표 2026-12-07.
  // 처음 신청 때 명단 추가가 실패했거나 명단 추가가 붙기 전에 신청한 분이 다시 신청해서 들어올 수 있게.
  try {
    await addToBetaAllowlist(db, email, deps);
  } catch (err) {
    deps.onAllowlistError?.(err);
  }
  return result;
}
