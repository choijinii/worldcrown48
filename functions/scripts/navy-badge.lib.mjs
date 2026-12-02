/**
 * navy-badge.lib — 네이비 크라운 1기 지급 계획(순수 · LOCKER-1 PR B · 지시서 §4-6).
 * 운영자 계정 + 베타 명단(1차 · 2차 · config/betaAllowlist) → 계정 → users/{uid}.badges.navy.
 * 사전등록자 자동 지급 · 6개월 기한 · 5판 조건은 BADGE-NAVY-1 — 여기서 하지 않는다.
 */

/** 운영자 계정 메일(지시서 §4-6). */
export const NAVY_OPERATOR_EMAILS = ["worldcrown48@gmail.com"];

const norm = (e) => String(e ?? "").trim().toLowerCase();

/**
 * @param {{operatorEmails:string[], allowlist:string[], accounts:{email:string, uid:string}[], alreadyNavy:string[]}} input
 */
export function planNavyGrants({ operatorEmails, allowlist, accounts, alreadyNavy }) {
  const byEmail = new Map(accounts.map((a) => [norm(a.email), a.uid]));
  const already = new Set(alreadyNavy);
  /** @type {Map<string, "operator"|"beta">} */
  const want = new Map();
  for (const e of operatorEmails) if (norm(e)) want.set(norm(e), "operator");
  for (const e of allowlist) if (norm(e) && !want.has(norm(e))) want.set(norm(e), "beta");

  const grant = [];
  const alreadyOut = [];
  const missingEmails = [];
  const seenUid = new Set();
  for (const [email, source] of want) {
    const uid = byEmail.get(email);
    if (!uid) {
      missingEmails.push(email);
      continue;
    }
    if (seenUid.has(uid)) continue;
    seenUid.add(uid);
    if (already.has(uid)) alreadyOut.push(uid);
    else grant.push({ uid, email, source });
  }
  return { grant, already: alreadyOut, missingEmails };
}

export function maskEmail(email) {
  const [user, domain] = String(email).split("@");
  return `${(user ?? "").slice(0, 1)}***@${domain ?? ""}`;
}
