# REVIEW-PASS-1 유튜브 심사 전용 통과 링크 — 계획

**Spec:** 지시서 REVIEW-PASS-1 v1.0(2026-11-28, 대표 결정 "②로 하자") + 대표 설계 승인(2026-11-29).

**Goal:** `/review?k=<열쇠>` 한 번으로 그 브라우저가 런칭 전 커튼을 지나게 한다(로그인 없음).

## Global Constraints
- 비밀 = Vercel 환경 변수 `REVIEW_PASS_SECRET`(BETA_PASS_SECRET 과 다른 값). 값은 코드 · 저장소 · .env.example 에 넣지 않는다(이름만).
- 열쇠 = `<만료 ms>.<HMAC-SHA256("<만료 ms>", REVIEW_PASS_SECRET) base64url>` · Web Crypto(Edge · Node 공용).
- 쿠키 `wc48_review=<열쇠>; Path=/; Max-Age=<만료까지 초>; SameSite=Lax; Secure; HttpOnly`(HttpOnly = 대표 승인 11-29).
- `/review`: 커튼 켜짐 + 유효 열쇠 → 쿠키 + 307 `/`(쿼리 전부 뗌) · 틀림 · 만료 · k 없음 → 307 `/launch`(쿼리 뗌) · 커튼 꺼짐 또는 런칭 뒤 → 307 `/`(열쇠 상관없음).
- `/review` 응답에 noindex · 사이트맵 · robots 변경 없음 · 301 없음 · 3언어 키 없음 · 화면 없음 · 익명 계정 없음.
- 기본 유효 기간 21일 · `wc48_preview` · `wc48_beta` 동작 그대로.

## Review Focus
1. `wc48_review` 쿠키를 손으로 심은 값(`1` · 잘린 값 · 다른 비밀) → 통과 못 함.
2. 비밀 환경 변수가 비어 있으면 어떤 열쇠도 통과 못 함(`/review` → /launch).
3. `/review/` · `/review/x` 같은 아래 길도 같은 처리.
4. 열쇠의 만료가 아주 먼 미래(스크립트 오용)여도 Max-Age 는 그 값대로 — 끄기는 비밀 교체.
5. 쿼리에 `k` 가 여러 개 · 빈 값 → /launch.

## Tasks
1. `lib/launch/reviewPass.ts` — `REVIEW_COOKIE` · `REVIEW_PASS_DEFAULT_DAYS=21` · `signReviewKey(expMs, secret)` · `verifyReviewKey(key, secret, nowMs)` · `reviewCookieString(key, expMs, nowMs)` · `reviewKeyExpiryMs(key)`. 시험: `lib/__tests__/launch/reviewPass.test.ts`.
2. `lib/launch/curtain.ts` — `REVIEW_PATH="/review"` · `isCurtainExempt` 에 /review · `shouldCurtain` 에 `reviewPassValid`. 시험: curtain.test.ts 에 조합 표.
3. `middleware.ts` — /review 처리 + 유효 `wc48_review` 통과. 시험: curtainMiddleware.test.ts(307 · Location · Set-Cookie 속성).
4. `scripts/make-review-key.mjs`(비밀은 환경 변수 `REVIEW_PASS_SECRET` 에서 · 일수 인자 · 주소 한 줄) · `.env.example` 이름만.
5. E2E `e2e/review-pass-1.spec.ts` + `playwright.review.config.ts`(next start 켜짐 · 런칭 뒤) + `.github/workflows/review-pass-1-e2e.yml`.
6. §6 실측(실서비스 · 읽기만) → PR 본문 표.
