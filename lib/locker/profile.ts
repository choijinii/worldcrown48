/**
 * 라커룸 프로필 순수 규칙 (LOCKER-1 PR A · 지시서 §4-1 · §4-3).
 *
 * 표시 이름 = 정리(앞뒤 공백 지움 · 이어진 공백 → 한 칸)한 뒤 2~24자(공백 포함) · 한글 · 로마자(스페인어 악센트 · ñ 포함) ·
 * 숫자 낱말을 빈칸 한 칸으로 이은 것(LOCKER-FIX-2 — 낱말 사이 띄어쓰기 한 칸 허용 · 대표 눈검사 2026-12-07).
 * 금지어 검사는 런칭 후(지시서 §4-1) — 여기서 하지 않는다.
 * 개인 설정 마친 시각(`profileCompletedAt`) = 이름과 관심 카테고리(1개 이상)가 **처음** 갖춰진 저장에서
 * 한 번만 찍는다. 규칙(firestore.rules users)도 같은 조건으로 한 번만 받는다.
 */

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 24;
export const FAVORITE_CATEGORIES_MAX = 20;

/** 한글(음절 · 자모) · 로마자 · 숫자 낱말 + (빈칸 한 칸 + 낱말)*. 규칙 쪽 정규식과 같은 꼴(예시 표 displayNameCases.ts). */
const NAME_WORD = "[\\p{Script=Hangul}\\p{Script=Latin}0-9]+";
const NAME_CHARS = new RegExp(`^${NAME_WORD}(?: ${NAME_WORD})*$`, "u");

export type DisplayNameCheck = "ok" | "short" | "long" | "chars";

/** 저장 전 정리 — 앞뒤 공백을 지우고, 이어진 공백(탭 · 줄바꿈 포함)은 한 칸으로 줄인다. */
export function normalizeDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function validateDisplayName(raw: string): DisplayNameCheck {
  const s = normalizeDisplayName(raw);
  const len = Array.from(s).length;
  if (len < DISPLAY_NAME_MIN) return "short";
  if (len > DISPLAY_NAME_MAX) return "long";
  return NAME_CHARS.test(s) ? "ok" : "chars";
}

/** `users/{uid}` 문서 — 본인이 쓰는 칸 + 서버만 쓰는 칸(avatarPath · badges · completedRuns). */
export interface UserProfileDoc {
  uid?: string;
  displayName?: string;
  favoriteCategories?: string[];
  newsEmail?: boolean;
  newsEmailAt?: unknown;
  profileCompletedAt?: unknown;
  updatedAt?: unknown;
  avatarPath?: string;
  avatarUpdatedAt?: unknown;
  /** LOCKER-1 PR B — 서버(onRunCompleted · 채우기 스크립트)만 쓴다. */
  completedRuns?: number;
  badges?: Partial<Record<"turquoise" | "crimson" | "amber" | "navy", unknown>>;
  /** 축하를 본 배지 이름 — 본인이 쓴다. */
  badgeSeen?: string[];
}

type ProfilePart = Pick<UserProfileDoc, "displayName" | "favoriteCategories" | "profileCompletedAt">;

export function isProfileComplete(p: ProfilePart | null | undefined): boolean {
  if (!p) return false;
  return validateDisplayName(p.displayName ?? "") === "ok" && (p.favoriteCategories?.length ?? 0) > 0;
}

/** 이번 저장에서 마친 시각을 찍을지 — 이미 찍혔으면 false, 이번에 처음 갖춰지면 true. */
export function shouldStampProfileComplete(prev: ProfilePart | null | undefined, next: ProfilePart): boolean {
  if (prev?.profileCompletedAt != null) return false;
  return isProfileComplete(next);
}

/**
 * 메뉴바 · 라커룸 알약에 보일 이름 · 사진 (시안 2p).
 * 사진: 라커룸에서 사진을 한 번이라도 다뤘으면(avatarUpdatedAt 있음) 그 사진만 — 지웠으면 첫 글자.
 * 아직 안 다뤘으면 구글 사진(지금 동작 그대로).
 */
export function pillView(input: {
  user: { displayName: string | null; email: string | null; photoURL: string | null };
  profile: Pick<UserProfileDoc, "displayName" | "avatarPath" | "avatarUpdatedAt"> | null;
  avatarUrl: string | null;
  lang?: "ko" | "en" | "es";
}): { name: string; photo: string | null; initial: string } {
  const { user, profile, avatarUrl, lang = "ko" } = input;
  const name = profile?.displayName || user.displayName || user.email || (lang === "ko" ? "팬" : "Fan");
  const managed = profile?.avatarUpdatedAt != null;
  const photo = managed ? (profile?.avatarPath ? avatarUrl : null) : user.photoURL;
  return { name, photo: photo || null, initial: profileInitial(name) };
}

/** 사진이 없을 때 동그라미에 넣는 첫 글자(로마자는 대문자). */
export function profileInitial(name: string | null | undefined): string {
  const first = Array.from((name ?? "").trim())[0];
  return first ? first.toUpperCase() : "?";
}
