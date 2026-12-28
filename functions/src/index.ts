/**
 * WorldCrown48 — Firebase Cloud Functions entry point.
 *
 * Currently exported:
 *   hashIp           — server-side SHA-256 of the calling client's IP.
 *                      Used by E-1 Policy Hub consent so the plaintext IP
 *                      never reaches the browser (handoff §9 trap 8).
 *   onUserDelete     — GDPR Art. 17 erasure (D-1 §3-4).
 *   linkSessionVote  — re-parent the guest vote after Google sign-in (D-1 §3-4).
 *
 * Future functions land here (Functions v2 callable pattern).
 *
 * Global safety options (CEO requirement):
 *   - maxInstances: 10  — caps concurrent execution to defuse runaway
 *                          billing if the endpoint is abused or hits an
 *                          autoscale spiral
 *   - region: 'asia-northeast3' — Seoul, lowest latency for KR users (the
 *                          MVP1 audience) and well-supported for Functions v2
 *
 * These apply to every function defined in this codebase unless a
 * per-function override (`onCall({ region: ... })`) is specified.
 */

import { setGlobalOptions } from "firebase-functions/v2";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import * as crypto from "node:crypto";
import { ALLOWED_ORIGINS } from "./cors";

setGlobalOptions({
  maxInstances: 10,
  region: "asia-northeast3",
});

// Secret containing the IP-hash salt. Set with:
//   firebase functions:secrets:set IP_HASH_SALT
// The salt prevents rainbow-table reversal of the hash (~4B IPv4 space).
const IP_HASH_SALT = defineSecret("IP_HASH_SALT");

// ── Rate limiter ──────────────────────────────────────────────────────
//
// Best-effort in-memory token bucket: 10 calls / IP / minute / instance.
//
// With maxInstances=10, an attacker hitting a single IP could in the
// worst case land 100 calls/min if every call hit a different instance.
// In practice instances stick to client connections, so the effective
// rate is much closer to 10/min for a determined attacker from one IP.
//
// State is per-instance memory only — no Firestore writes (which would
// invert the cost defense). Cleared on cold start, which is fine because
// the legitimate use is 1-3 calls per visitor per ~12 months.

const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;
const PRUNE_AFTER_MS = 5 * 60_000;

interface IpBucket {
  count: number;
  windowStart: number;
}

const ipBuckets = new Map<string, IpBucket>();

function checkRateLimit(ip: string, now: number): boolean {
  const bucket = ipBuckets.get(ip);
  if (!bucket || now - bucket.windowStart >= RATE_WINDOW_MS) {
    ipBuckets.set(ip, { count: 1, windowStart: now });
    pruneIpBuckets(now);
    return true;
  }
  bucket.count += 1;
  return bucket.count <= RATE_LIMIT;
}

function pruneIpBuckets(now: number): void {
  // Opportunistic cleanup — only walk the map when it has grown large
  // enough to matter. Keeps the rate-limit check O(1) amortized.
  if (ipBuckets.size < 1000) return;
  for (const [ip, bucket] of ipBuckets) {
    if (now - bucket.windowStart > PRUNE_AFTER_MS) {
      ipBuckets.delete(ip);
    }
  }
}

/**
 * hashIp — callable Cloud Function.
 *
 * Returns: `{ ipHash: string }` — 64-char lowercase hex.
 *
 * Implementation notes:
 *   - We deliberately do NOT require auth here. The function can run with
 *     an anonymous Firebase Auth uid (handoff §9 trap 9) or even without
 *     one — the IP itself is what we hash, no user context needed.
 *   - The caller's IP arrives via `req.rawRequest.ip`. On a Functions v2
 *     deployment behind Google Front End, this is the de-facto client IP
 *     after standard X-Forwarded-For trimming.
 *   - We salt with a project secret so two visitors with the same IP get
 *     different hashes per deployment (defeats rainbow tables).
 *   - Rate-limited at 10 calls / IP / minute (see checkRateLimit above).
 *     Throws `resource-exhausted` (HTTP 429) on exceed — the client
 *     handles this as a transient failure and falls back to `ipHash: ""`,
 *     so the consent save still succeeds without fraud-detection data.
 *   - On other failures (no IP, no salt) we either return an empty hash
 *     or throw `failed-precondition` so the misconfiguration is visible
 *     in logs without breaking the consent save for legitimate users.
 */
export const hashIp = onCall(
  {
    secrets: [IP_HASH_SALT],
    cors: ALLOWED_ORIGINS,
  },
  async (req): Promise<{ ipHash: string }> => {
    const ip = req.rawRequest?.ip ?? "";
    if (!ip) {
      // No IP available — return empty hash rather than crashing the
      // consent save. The client treats "" as "no fraud-detection data".
      return { ipHash: "" };
    }

    // Rate limit BEFORE secret access so a flood doesn't even read the
    // secret (which counts toward Secret Manager quota).
    if (!checkRateLimit(ip, Date.now())) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many requests from this IP. Please try again in a minute.",
      );
    }

    const salt = IP_HASH_SALT.value();
    if (!salt) {
      // Misconfiguration — throw so the maintainer sees it in logs.
      throw new HttpsError(
        "failed-precondition",
        "IP_HASH_SALT secret is not set. Run `firebase functions:secrets:set IP_HASH_SALT`.",
      );
    }

    const hash = crypto
      .createHash("sha256")
      .update(salt)
      .update(ip)
      .digest("hex");

    return { ipHash: hash };
  },
);

// D-1 Locker Room callables.
export { onUserDelete } from "./onUserDelete";
// LOCKER-1 PR A — 라커룸 프로필 사진(정사각 256×256).
export { setAvatar } from "./setAvatar";
export { linkSessionVote } from "./linkSessionVote";

// B-1 The Lab — AI Fill (operator-only Tournament seeding).
export { aiFillContestants } from "./aiFillContestants";

// B-2 The Lab — AI keyword suggestion (STEP 1 ✨ button, Haiku).
export { aiSuggestKeywords } from "./aiSuggestKeywords";
// LAB-FIX-4 — STEP 1 [AI에게 제안 받기]: "AI에게 알려 줄 내용" 제안(Haiku).
export { aiSuggestBrief } from "./aiSuggestBrief";
export { checkEntryRules } from "./checkEntryRules";
export { lookupOfficialNames } from "./lookupOfficialNames"; // ENTRY-NAME-2 (D-170) 공식 이름 찾기
export { getNameLookupSettings, saveNameLookupSettings } from "./nameLookupSettings"; // ENTRY-NAME 화면 PR A (D-170) 검색비 한도 설정

// B-2 The Lab — publish-time title/description translation (Haiku, 1회).
export { translateTournamentMeta } from "./translateTournamentMeta";
// NAME-I18N-1 (원장 D-61) — 발행 때 엔트리 이름 3언어(Haiku 1번에 48명).
export { translateContestantNames } from "./translateContestantNames";

// C-1 The Arena — vote engine.
export { onVote } from "./onVote";
export { advanceRound } from "./advanceRound";

// C-2 The Arena — Crown Card generation (roundProgress.complete → Storage PNG + doc).
export { onChampionConfirmed } from "./onChampionConfirmed";
// LOCKER-1 PR B — 라커룸 완주 수(같은 roundProgress 완주 순간 · 익명 계정은 안 셈).
export { onRunCompleted } from "./onRunCompleted";

// C-3 The Arena — ranking cache + anomaly detection (1h cron, asia-northeast3).
export { scheduleRankingCache } from "./scheduleRankingCache";
// T5 차트 증분 집계 — 예산에 닿아 멈춘 처음부터 다시 세기를 5분마다 이어 센다.
export { continueRankingRecount } from "./continueRankingRecount";

// G-1 Admin Dashboard — operator-only KPI snapshot + abuse-alert feed.
// Both re-verify ADMIN_UID server-side (defense-in-depth — handoff §9 trap #5).
export { getAdminKpis } from "./getAdminKpis";
export { listAdminAlerts } from "./listAdminAlerts";
// ARENA-2 PR 3 (원장 D-86) — 대회 삭제(참여 0명만) · 조기 마감 · 숨김. 관리자 전용.
export { manageTournament } from "./manageTournament";

// ND-1 News Desk — 승인제 뉴스 팩토리. 모든 경로는 draft 생성까지만 (자동 발행 0건).
export { getNewsPolicy, saveNewsPolicy } from "./newsPolicy"; // NEWS-1 4층 TIOZ 편집 방침(관리자만 · config/newsPolicy)
export { onNewsCheck } from "./onNewsCheck"; // NEWS-2 결정 J — 저장 뒤 생성 뒤 검사 다시(경고 남으면 발행 규칙이 막음)
export { clearNewsCheckWarnings } from "./newsCheckClear"; // NEWS-2 [경고 풀기](관리자만 · news_check_clears 기록)
export { onTournamentOpened } from "./onTournamentOpened"; // Tournament 오픈 → 오픈 draft
// NEWS-3 결정 P(대표 2026-11-30) — 첫 완주로 결과 초안을 만들던 onChampionForNews 는 없앴다 → 마감 뒤 차트 발표 15분 뒤에 만든다.
export { scheduleNewsAfterChart } from "./scheduleNewsAfterChart"; // 09:15 · 21:15 KST — 마감 결과 초안 · 장기 1위 · 1위 독주
export { getNewsSettings, saveNewsSettings } from "./newsSettings"; // NEWS-3 결정 S — 기사거리 켬 · 끔 · 중간 기사 숫자 · 원장 줄(🔒)
export { saveArticleRevision, onNewsRevisionCheck } from "./newsRevision"; // NEWS-7 ③ 발행된 기사의 글 · 그림 고친 판(D-133 남은 몫) — [저장] → 고친 판 · 고친 판 검사
export { resolveNewsProof } from "./newsProof"; // NEWS-3 결정 Q — 노랑 [제안대로 고치기] · [그대로 두기]
export { startNewsPlanning, sendNewsPlanningMessage, draftFromNewsPlanning } from "./newsPlanning"; // NEWS-3 결정 R — 사설 · 기획 대화
export { scheduleNewsAutoQueue } from "./scheduleNewsAutoQueue"; // NEWS-4 PR 4a 매일 00:05 KST — 하루 한도에서 넘친 자동 초안을 가치 순서대로
export { reapplyNewsTemplate } from "./reapplyNewsTemplate"; // NEWS-4 PR 4a [템플릿 다시 적용](관리자만 · 초안 한 건에 3번)
export { rewriteNewsDraft } from "./newsRewrite"; // NEWS-8 PR 2 [다시 쓰기] — 외신이 아닌 초안(관리자만 · 한 초안에 2번 · 웹 검색 없음)
export { onNewsTextHistory } from "./newsTextHistory"; // NEWS-8 PR 2 저장 기록 — 글이 바뀌면 직전 글을 news/{slug}/textHistory 에(최근 20번)
export { scheduleWeeklyNews } from "./scheduleWeeklyNews"; // 금 12:00 KST → 주간 차트 draft(대회 하나에 하나)
export { schedulePressDrafts } from "./schedulePressDrafts"; // PRESS-1 매일 06:40 KST → TIO 외신 종합 draft(K-POP · CREATOR)
export { generatePressNow, rewritePressDraft, getPressUsage } from "./pressDesk"; // PRESS-1 PR 2-1 뉴스데스크 외신 손 생성 · 다시 쓰기 · 이번 달 금액(관리자만)
export { listPressPhotos, setPressPhoto, makeBodyPhoto, getArticleRevision, republishArticle, fillPressPhotoOnPublish } from "./pressPhoto"; // PRESS-1 PR 3 기사 사진(고르기 · 직접 넣기) · 고친 판 · [다시 발행] · 발행 때 사진 채움 · NEWS-11 본문 사진 값
// PITCH-2 PR B — 기사 조회 기록(급등 재료 · D-78 후보). 로그인 없이 부른다(D-41) · 같은 연결 · 같은 기사 1시간 1번.
export { recordArticleView } from "./recordArticleView";
export { onArticleDeleted } from "./onArticleDeleted"; // 기사 지우면 news_views/{slug} 도 지움

// LAB-EV-1 유튜브 임베드 검수기 — 어드민 전용(ADR-EV-7), 키는 서버에만(ADR-EV-5).
export { validateYouTubeLinks } from "./validateYouTubeLinks"; // 링크 일괄 검증 (≤50/콜)
export { recommendKillingPart } from "./recommendKillingPart"; // 킬링파트 추천 3층
export { scheduleEmbedRecheck } from "./scheduleEmbedRecheck"; // 월 05:00 KST 주간 재검증
// POLICY-YT-1 — YouTube API 자료 30일(7일 지난 검색 캐시 · 끝난 대회 재생 판정 지우기), 매일 04:30 KST · 할당량 0.
export { scheduleYouTubeDataRetention } from "./scheduleYouTubeDataRetention";

// LAB-EV-2 자동 영상 소싱 — 이름 → 검색 → 검수(LAB-EV-1 재사용) → 슬롯 "제안".
// 토너먼트 생성은 사람이 누른다(R6 — 자동 발행 0건).
export { autoSourceVideos, refreshSlotVideo } from "./autoSourceVideos";
export { extractContestantsFromVideos } from "./extractContestants"; // 링크 제목 → 인물 추출

// PRE-REG-1 사전등록 — 로그인 없이 부른다(원장 D-41). 선착순 번호는 서버만 매기고 돌려주지 않는다.
export { registerWaitlist } from "./registerWaitlist";
// LANDING-1 — 2차 베타 신청(랜딩 페이지 박스). 사전등록과 같은 틀 · 선착순 번호 없음.
export { registerBeta2 } from "./registerBeta2";
// BETA-GATE-3 — 로그인한 계정의 메일로 2차 베타 신청 확인 · 자동 신청([설문 참여하기]의 큰 안내 창).
export { joinBeta2 } from "./joinBeta2";
// IMAGE-1 PR 1 (원장 D-77) — 엔트리 그림: ④ URL 한 장 · 발행 때 대회 경로로 복사
export { importEntryImage } from "./importEntryImage";
export { finalizeEntryImages } from "./finalizeEntryImages";
// IMAGE-1 PR 3 (원장 D-77 · D-83 · D-93) — 엔트리 내리기(관리자 콜러블) + 그 엔트리 크라운 카드 다시 굽기(트리거).
export { takeDownEntry } from "./takeDownEntry";
export { onEntryTakedown } from "./onEntryTakedown";
export { changeEntryVideo } from "./changeEntryVideo"; // ENTRY-VIDEO-1 — 사라진 영상을 같은 엔트리의 다른 영상으로
export { onEntryVideoChange } from "./onEntryVideoChange";
export { scheduleVideoGoneCheck } from "./scheduleVideoGoneCheck"; // 매일 06:00 KST 사라진 영상 알림(알리기만)
// IMAGE-1 PR 2 — ② 이미지 검색 AI(Brave). 비밀 BRAVE_SEARCH_API_KEY.
export { autoSourceImages } from "./autoSourceImages";
// BETA-PASS-1 — 1차 베타 명단 로그인 통과증. 비밀 BETA_PASS_SECRET(Vercel env 와 같은 값).
export { betaPass } from "./betaPass";
export { publishNewsArticle } from "./newsPublish"; // NEWS-10(원장 D-168) [발행] — 한국어가 바뀌었으면 번역 → 세 판 빨강 → 발행
