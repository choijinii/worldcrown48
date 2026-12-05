# LANDING-1 PR A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/` · `/launch` 가 랜딩 페이지(1번 "떠오르는 매치" + 신청 박스)를 그리고, 피치는 `/pitch`, `/apply` 는 신청 박스로, 2차 베타 신청은 `registerBeta2` 로 저장된다.

**Architecture:** 서버 컴포넌트 `LandingPage` 가 요청마다 시각 · 쿼리 · 쿠키로 `phase · variant · pickMode · beta2Open` 을 정해 클라이언트 부품에 내려 준다. 판단은 `lib/landing/*.ts` 순수 함수. 저장은 `waitlistCore` 틀을 다시 쓰는 `beta2Core` + onCall 어댑터.

**Tech Stack:** Next.js 14 App Router · TypeScript · CSS Modules + `app/globals.css` 토큰 · Firebase Functions v2(onCall) · Vitest · Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-landing-1-design.md`

## Global Constraints

- 화면 문구 = 지시서 §5 표 글자 그대로(`landing.*` 키 · ko · en · es 모두 채움). 지어내지 않는다. 맞는 문구가 없으면 `MARKETING_PENDING`.
- [모든 대회 보기] 단추 없음 · 배너 자리 없음 · 엔트리 이름 없음.
- raw hex 금지 — `var(--color-…)` / 새 `--landing-*` 토큰(`app/globals.css`). `npm run check:hex` 통과.
- Tailwind · framer-motion 없음. 움직임은 CSS keyframes.
- 랜딩은 익명 계정을 만들지 않는다(`lib/__tests__/auth/anonCreationSites.test.ts`).
- 금지 낱말: 표 · 투표 · 참가자 · 후보자 · 48명 · FIFA · 전투 은유.
- `lib/launch/launchAt.ts` · `/beta` · 명단 통과 · 배지 · 피치 안쪽 · 매치 무대는 고치지 않는다.
- PR A 에서는 `LANDING_READY_VARIANTS = [1]`.
- 커밋은 작업마다. main 직접 커밋 금지. 대표 폴더에서 git 명령 금지.

## Review Focus

1. 16일 이후 · `?landing=2` · `?landing=abc` 로 들어와도 PR A 에서는 1번이 깨지지 않고 보인다 → Task 1 테스트.
2. `LAUNCH_AT` 이 못 읽는 글자일 때 런칭 전/뒤 판정이 기본값(12/10 0시 KST)으로 간다 → Task 1.
3. `/apply` 에 `#` · 이상한 쿼리 · 끝 슬래시(`/apply/`)가 붙어도 같은 곳으로 간다 → Task 2.
4. 같은 메일을 대문자 · 앞뒤 공백으로 다시 신청하면 한 번만 저장된다 → Task 4.
5. 390 폭에서 1번 무대가 가로 스크롤을 만들지 않는다 → Task 8 E2E.

---

### Task 1: 판단 함수 `lib/landing/`

**Files:** Create `lib/landing/variant.ts` · `lib/landing/phase.ts` · Test `lib/__tests__/landing/variant.test.ts` · `phase.test.ts`

**Produces:**
```ts
// variant.ts
export type LandingVariant = 1 | 2;
export const LANDING_READY_VARIANTS: readonly LandingVariant[] = [1];
export function kstDayOfMonth(nowMs: number): number;
export function landingVariant(i: { nowMs: number; query: string | undefined; ready?: readonly LandingVariant[] }): LandingVariant;
// phase.ts
export type LandingPhase = "pre" | "post";
export interface LandingEnv extends CurtainEnv { BETA2_CLOSE_AT?: string }
export const BETA2_CLOSE_AT_DEFAULT_MS = Date.parse("2026-12-20T23:59:59+09:00");
export function landingPhase(env: CurtainEnv, nowMs: number): LandingPhase;      // nowMs < curtainLaunchAtMs(env) → "pre"
export function beta2CloseAtMs(env: LandingEnv): number;
export function isBeta2Open(env: LandingEnv, nowMs: number): boolean;            // nowMs <= closeAt
export type PickMode = "arena" | "scroll";
export function pickMode(i: { env: CurtainEnv; nowMs: number; previewCookie: string | undefined; betaPassValid: boolean; reviewPassValid: boolean }): PickMode; // shouldCurtain({pathname:"/arena/x",…}) ? "scroll" : "arena"
export function signupAnchor(phase: LandingPhase, beta2Open: boolean): "beta" | "preregister" | null; // beta2Open→"beta" · pre→"preregister" · else null
```

- [ ] 실패하는 테스트: `kstDayOfMonth` — `2026-12-15T14:59:59Z`→15 · `2026-12-15T15:00:00Z`→16 · `2026-12-31T14:59:59Z`→31 · `2026-12-31T15:00:00Z`→1 · `2027-02-28T15:00:00Z`→1.
  `landingVariant` — ready `[1,2]` 로 15일→1 · 16일→2 · 말일→2 · query "1"/"2" 강제 · "abc"/""/undefined 는 날짜 · ready `[1]` 이면 늘 1.
  `landingPhase` — 기본값 경계 · `LAUNCH_AT` 덮어씀 · 못 읽는 글자 → 기본값. `isBeta2Open` — 기본 12/20 23:59:59 KST 포함 · 1ms 뒤 닫힘 · env 덮어씀 · 못 읽으면 기본.
  `pickMode` — 커튼 켜짐+쿠키 없음 → scroll · 베타 통과/미리 보기/심사 통과 → arena · 커튼 꺼짐 → arena · 런칭 뒤 → arena. `signupAnchor` 네 조합.
- [ ] `npx vitest run lib/__tests__/landing/` → FAIL(모듈 없음) → 구현 → PASS → 커밋.

### Task 2: `/apply` + 사이트맵

**Files:** Modify `lib/launch/curtain.ts`(`APPLY_PATH = "/apply"` · `isCurtainExempt` 에 추가 · `applyRedirect`) · `middleware.ts`(맨 앞에서 처리 · `X-Robots-Tag: noindex, nofollow`) · `lib/seo/sitemapEntries.ts`(`/pitch` 추가 · `isPrivatePath("/apply")`) · Tests `lib/__tests__/launch/curtain.test.ts` · `curtainMiddleware.test.ts` · `lib/__tests__/seo/sitemap.test.ts`

**Produces:** `export function applyRedirect(url: URL, env: LandingEnv, nowMs: number): URL | null` — `/apply` · `/apply/…` 가 아니면 null. pathname = pre `/launch` · post `/`; search 그대로; hash = `signupAnchor` 값(없으면 "").

- [ ] 테스트: `/apply?utm_source=email&lang=es` 런칭 전 → 307 · Location `…/launch?utm_source=email&lang=es#beta` · 런칭 뒤 → `…/?utm_source=email&lang=es#beta` · 12/21 뒤(런칭 뒤) → `…/?…` 조각 없음 · `/apply/` 도 같음 · noindex 머리 · 커튼 켜짐에서도 `/launch` 로 한 번에 · `/applyx` 는 해당 없음(커튼). `/pitch` 는 커튼 켜짐에서 `/launch` 로. 사이트맵에 `/pitch` 3언어 있음 · `/apply` 없음.
- [ ] FAIL 확인 → 구현 → PASS → 커밋.

### Task 3: 대표 매치 설정 + 색 토큰

**Files:** Create `content/landing/matches.ts` · Test `lib/__tests__/landing/matches.test.ts` · Add `public/landing/m{1..4}/{fA.webp,fB.webp,bA.jpg,bB.jpg,s.jpg}`(복사됨) · Modify `app/globals.css`(`--landing-glow-1: #3B1E8F` · `-2: #7A0A2A` · `-3: #6B0F1A` · `-4: #5A1466` · `--landing-seat: #03031a` · 필요한 rgba 는 기존 토큰 우선)

**Produces:**
```ts
export interface LandingMatch { order: 1|2|3|4; tournamentId: string; title: Record<"ko"|"en"|"es", string>;
  art: { fA: string; fB: string; bA: string; bB: string; s: string };
  geo: { A: { w: number; l: number; t: number }; B: { w: number; l: number; t: number } }; glow: string }
export const LANDING_MATCHES: readonly LandingMatch[];   // 값 = spec §6 표 + geo.json
```
- [ ] 테스트: 길이 4 · order 1..4 순서 · tournamentId 4개 서로 다름 · 제목 3언어 빈 글 없음 · `art` 경로 파일이 `public/` 에 실제로 있음 · geo 가 `geo.json` 값(1A `{w:948,l:-97,t:-210}` … 4B `{w:890,l:-94,t:-210}`)과 같음.
- [ ] FAIL → 구현 → PASS · `npm run check:hex` → 커밋.

### Task 4: `registerBeta2`

**Files:** Create `functions/src/core/beta2Core.ts` · `functions/src/registerBeta2.ts` · `functions/src/__tests__/beta2Core.test.ts` · `lib/landing/beta2Submit.ts` · `lib/__tests__/landing/beta2Submit.test.ts` · `tests/rules/beta2-applicants.rules.test.ts` · `tests/rules/beta2-register.store.test.ts` · Modify `functions/src/index.ts`(export) · `firestore.rules`(waitlist 블록 바로 아래 두 블록 + 머리 주석 두 줄)

**Produces:**
```ts
// beta2Core.ts
export const BETA2_COLLECTION = "beta2Applicants"; export const BETA2_TEST_COLLECTION = "beta2Applicants_test";
export async function registerBeta2Core(db: Firestore, input: Record<string, unknown>, deps: RegisterDeps): Promise<RegisterResult>;
// 저장: { email, createdAt, lang?, first_utm_source?, first_utm_medium?, first_utm_campaign?, first_utm_content?, first_utm_term? } · tx: 있으면 duplicate · 없으면 create
// beta2Submit.ts
export const REGISTER_BETA2_FN = "registerBeta2";
export async function callRegisterBeta2(payload: WaitlistPayload): Promise<WaitlistOutcome>; // waitlistSubmit 의 payload · outcome 함수 재사용
```
- [ ] 유닛(`waitlistCore.test.ts` 의 가짜 db 방식 그대로): 형식 틀림 → `WaitlistInputError` · `" A@B.co "` → `a@b.co` 한 번 저장, 다시 → duplicate · `x@wc48.test` → 시험 모음 · utm 이 `first_utm_*` 로 · lang 틀리면 빠짐 · `founding_rank` 없음. 어댑터가 `WAITLIST_RATE_LIMIT` · `WAITLIST_RATE_WINDOW_MS` 를 쓰는지(소스 대조 테스트).
- [ ] 규칙 테스트: 비로그인 · 로그인 · 관리자 클레임 모두 `beta2Applicants` · `_test` 읽기 · 쓰기 거부. store 테스트(에뮬레이터 · `waitlist-register.store.test.ts` 방식): 실제 Firestore 에 저장 · 중복 · 동시 5건 중 1건만 registered.
- [ ] FAIL → 구현 → `cd functions && npx vitest run && npx tsc --noEmit` · `npm run test:rules` PASS → 커밋.

### Task 5: 문구 `landing.*`

**Files:** Modify `lib/i18n/messages.ts` · Test `lib/__tests__/messagesContent.test.ts`(또는 `lib/__tests__/landing/messages.test.ts`)

키(지시서 §5 표를 자리마다 쪼갬): `landing.headline` · `landing.beta.title` · `landing.beta.lead` · `landing.beta.perksLabel` · `landing.beta.perk1~3` · `landing.stepsLabel` · `landing.beta.step1~3` · `landing.beta.deadline` · `landing.beta.submit` · `landing.beta.consent` · `landing.prereg.title` · `landing.prereg.lead` · `landing.prereg.perksLabel` · `landing.prereg.perk1~3` · `landing.prereg.step1~3` · `landing.prereg.deadline` · `landing.prereg.submit` · `landing.deadlineLabel` · `landing.emailLabel` · `landing.pick` · `landing.intro.tagline`("Crown what you love." 3언어 같음) · `landing.intro.body1~3` · `landing.cinema.head`. 고정 글자 `NOW SHOWING` · `GLOBAL FAN ARENA` · `0n / 04` 는 코드 상수.
- 표의 "마감 · 12월 20일(일)까지 · 12월 9일(수)까지" = `deadlineLabel`("마감"/"Closes"/"Cierra") + `beta.deadline` + `prereg.deadline`. 소개 본문은 시안의 줄바꿈 세 줄로 나눔(en · es 는 문장 경계).
- [ ] 테스트: `landing.` 키 전부 ko · en · es 빈 글 아님 · `MARKETING_PENDING` 0 · 금지 낱말 없음 · 단추 글자가 정확히 `참가하기 / Pick Now / Elige ahora` · 표의 대표 문장 3개 글자 대조.
- [ ] FAIL → 구현 → PASS → 커밋.

### Task 6: 화면 부품

**Files:** Create `components/landing/LandingPage.tsx`(서버) · `LandingHeader.tsx` · `RisingMatch.tsx` + `RisingMatch.module.css` · `SignupBoxes.tsx` + `.module.css` · `Beta2Form.tsx` · `LandingIntro.tsx` · `LandingViewTracker.tsx` · `lib/landing/risingGeometry.ts` + test · Modify `components/launch/WaitlistForm.tsx`(선택 속성 `box?: boolean` · `eventParams?: Record<string, unknown>` — box 면 머리 글 숨김 · 박스 단추/칸 모양 · 보관 기간 · 삭제 줄은 유지)

**Consumes:** Task 1·3·4·5. **Produces:**
```ts
export default async function LandingPage(props: { searchParams: Record<string, string | string[] | undefined> }): Promise<JSX.Element>;
// risingGeometry.ts — 시안 값
export const STAGE = { w: 1440, h: 800, panel: { l: 80, t: 230, w: 1280, h: 430 }, half: 720, rightHalfLeft: 560, cycleS: 32, perMatchS: 8 };
export function entryImagePos(geo: {w:number;l:number;t:number}, side: "A"|"B"): { left: number; top: number; width: number }; // A: l+80 · B: l · top t+260
```
- `LandingPage`: `cookies()` · `process.env` · `Date.now()` → Task 1 함수. `verifyBetaPass` · `verifyReviewKey` 는 커튼이 켜진 때만. 데이터 속성 `data-landing-variant` · `data-landing-phase` · `data-pick-mode` 를 `<main data-testid="landing">` 에.
- `RisingMatch`("use client" 는 스크롤 · track 때문): 키프레임 · 자리 = `Main.dc.html` 줄 22~36 · 44~101 그대로 CSS Module 로. 무대 줄임 = 바깥 `container-type: inline-size` + 안쪽 `transform: scale(min(1, tan(atan2(100cqw, 1440px))))` · 바깥 높이 `min(800px, 100cqw * 800 / 1440)`. reduced-motion → `.s1 .an{opacity:1;animation:none}` 나머지 숨김. [참가하기] testid `landing-pick-{order}` · arena 면 `<a href="/arena/{id}">` · scroll 이면 `<a href="#{anchor}">` + `scrollIntoView({behavior:"smooth"})`. 누르면 `track("landing_pick", {variant, order, tournament_id})`.
- `SignupBoxes`: spec §7 박스(런칭 전 2칸 `id="beta"` · `id="preregister"` / 런칭 뒤 1칸 가로 배치). `Beta2Form` testid `beta2-form` · `beta2-email` · `beta2-submit` · `data-state`. 상태 안내 = `launch.waitlist.success|errDuplicate|errInvalid|errRateLimited|submitting`. 성공 → `track("beta2_submit", {variant})`.
- `LandingHeader`: 메뉴바가 숨은 때만(`hideNavOnLaunch`) 로고 + `components/i18n/LanguageToggle`.
- `LandingViewTracker`: mount 때 `track("landing_view", {variant})` 한 번.
- [ ] `risingGeometry` 유닛(1A → `{left:-17, top:50, width:948}` · 1B → `{left:-92, top:93, width:894}` · 2A → `{left:80, top:166, width:720}`) FAIL → 구현 → PASS.
- [ ] 부품 구현 → `npx tsc --noEmit` · `npm run check:hex` · `npx vitest run lib/__tests__/auth/anonCreationSites.test.ts` PASS → 커밋.

### Task 7: 주소 연결 · 옛 Launch Pad 정리

**Files:** Modify `app/page.tsx`(→ `LandingPage`) · `app/launch/page.tsx`(→ `LandingPage`) · `app/launch/layout.tsx`(canonical `/` — 런칭 뒤) · Create `app/pitch/page.tsx`(+ metadata = 지금 루트의 피치 설명) · Modify `app/layout.tsx` metadata(랜딩 = 지금 `/launch` 레이아웃 글) · `lib/layout/navMap.ts` · `lib/dev/devNav.ts` · `lib/banner/bannerSlot.ts` · `components/locker/LockerCards.tsx` · 아레나/차트/챔피언 `href="/"` 중 글자가 대회 목록을 뜻하는 것 · 기존 테스트(`navMap` · `bannerSlot` · `pageGutter` · `launchIllustration` · `featured` …) · 안 쓰게 된 `components/launch/{LaunchHero,LaunchIllustration,FeaturedTournament,SNSLinks,LaunchBanner}.tsx` 와 딸린 lib · 테스트 · css · 배너 자리 `launch-below`(다른 곳에서 안 쓰일 때만 삭제 — 목록을 PR 설명에)

- [ ] 먼저 테스트를 새 주소로 고친다(`navMap` pitch href `/pitch` 등) → FAIL → 구현 → `npx vitest run` 전체 PASS · `npx tsc --noEmit` · `npx next build` → 커밋.

### Task 8: E2E + 사전 점검 캡처

**Files:** Create `playwright.landing.config.ts`(에뮬레이터 판 · 포트 pre 3400 `LAUNCH_CURTAIN=on LAUNCH_AT=2099…` · post 3401 `LAUNCH_AT=2026-01-01…` · `BETA_PASS_SECRET`) · `e2e/landing-1.spec.ts` · `.github/workflows/landing-1-e2e.yml`(`beta-pass-1-e2e.yml` 을 본뜸) · Modify `e2e/curtain-1.spec.ts`(`main.lp` → `[data-testid=landing]`) · `e2e/pitch.spec.ts` · `thumb1-pitch.spec.ts` · `gutter20-pages.spec.ts` · `nav1-menu.spec.ts` · `beta-pass-1.spec.ts` · `review-pass-1.spec.ts`(`/` → `/pitch` 가 뜻인 곳) · 워크플로 paths

지시서 §10-2 의 길 하나에 테스트 하나:
1. pre `/` → `/launch` · 박스 2개 · [참가하기] → `#beta` 가 화면 안 · `e2e-…@wc48.test` 신청 → 성공 안내 · 에뮬레이터 `beta2Applicants_test` 에 문서 · 다시 → 중복 안내.
2. pre + `wc48_beta` 쿠키(`signBetaPass`) → [참가하기] → `/arena/{id}`.
3. post `/` → 박스 1개(`#preregister` 없음) · 메뉴바 보임 · [참가하기] href `/arena/{id}` · `/pitch` 가 피치 · `/launch` 도 런칭 뒤판.
4. `?landing=1` · `?landing=2`(PR A: 둘 다 variant 1) — 날짜 고정 15/16일은 유닛(Task 1)이 증거, E2E 는 `page.clock` 이 서버 시각을 못 바꾸므로 쿼리만.
5. `/apply?utm_source=email` → pre `/launch?utm_source=email#beta` · post `/?utm_source=email#beta`.
6. 캡처 pre · post × 1440 · 1920 · 2560 · 390(무대 너비 ≤ 1440 · 가운데 · 390 가로 스크롤 없음).
7. `reducedMotion: "reduce"` 캡처 — 1번 매치 제목 보임 · 애니메이션 없음.
8. **post `/` 1440 · 390: 메뉴바 아래 끝 ≤ 무대 위 끝, 제목 · VS 상자가 메뉴바와 겹치지 않음 + 캡처**(대표 요청).
9. 사전 등록 박스: 시험 메일 등록 → `waitlist_test`.
10. 랜딩을 열고 스크롤해도 Auth 에뮬레이터 계정 수 0.
- [ ] 스펙 작성 → `PW_CONFIG=playwright.landing.config.ts bash scripts/e2e-emulator.sh` FAIL 인 것 확인(구현 전 항목이 있으면) → 고침 → PASS → 캡처를 `outputs/landing-1/precheck/` 에 모음 → 커밋.

### Task 9: 마무리

- [ ] `npx vitest run` · `cd functions && npx vitest run && npx tsc --noEmit` · `npm run test:rules` · `npm run test:integration` · `npm run check:hex` · `npm run check:docs` · `npx tsc --noEmit` · `npm run typecheck:e2e` · `npm run lint` · `npx next build` · 커튼 · 베타 · 랜딩 E2E.
- [ ] 문서 전파(Stale-Doc Guard): `CLAUDE.md` 도메인 표 · `LANGUAGE.md` · `CONTEXT_v0_6.md` 에 "첫 화면 = 랜딩 · 피치 = `/pitch`" — 원장 결정 A~D 번호는 문서 PR 에서 붙이므로 여기서는 주소 사실만.
- [ ] 실서비스 `LAUNCH_AT` 값 확인(Vercel) → 보고. 최신 main 받아 맞춤(CARD-NO-1 과 `firestore.rules`). PR 열기(설명 끝에 결정 A~D 네 줄) → CI → 사전 점검 결과를 대표께.
