# LANDING-DEADLINE-1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 랜딩 대표 매치 목록에서 마감 지난 대회 · 공개 아닌 대회를 서버에서 빼고, 1~4개에서도 두 시안이 깨지지 않게 한다.
**Architecture:** 순수 판정(`selectLiveMatches`) + 서버 읽기(`loadLandingMatches` · 클라이언트 SDK 공개 읽기 · 60초 기억) → `LandingPage` 가 걸러 낸 목록을 두 시안에 넘긴다.
**Tech Stack:** Next.js 14 서버 컴포넌트 · firebase/firestore(web) · `unstable_cache` · vitest · Playwright(에뮬레이터 판).
**Spec:** `docs/superpowers/specs/2026-12-27-landing-deadline-1-design.md`

## Global Constraints
- 마감 = `isDeadlinePassed(deadlineMs, nowMs)` (정각 = 열림) · 공개 = `isPublicTournament(t, currentDeployEnv())`.
- 문서 없음 · `permission-denied` = 뺀다 · 그 밖의 실패 · 5초 초과 = 그대로 둔다.
- 남은 게 0개면(대표 결정 전까지) 원래 5개 그대로.
- 새 화면 문구 0 · 배너 자리 변화 0 · 그림 재료 · `order` · 배열 순서 그대로. 브라우저 묶음에 Firebase 를 새로 싣지 않는다.

## Review Focus
- 1개만 남음 → 1번 시안이 8초 뒤 같은 매치를 다시 떠올린다(멈추지 않는다) — Task 3 E2E.
- 1·3번만 남음 → 번호 "01 / 02" · "02 / 02"(원래 order 아님) — Task 2 유닛.
- 읽기 시간 초과 → 5개 그대로 · 페이지가 5초 넘게 기다리지 않는다 — Task 1 유닛.
- 숨김(status hidden · featured 라 읽힘) → 빠진다 — Task 1 유닛.
- 시험 대회(e2e: true) → 실서비스에서만 빠진다 — Task 1 유닛.

### Task 1: 판정 + 서버 읽기
**Files:** Create `lib/landing/liveMatches.ts` · `lib/landing/liveMatchesData.ts` · Test `lib/__tests__/landing/liveMatches.test.ts`
**Interfaces (Produces):**
- `type LandingDocState = { kind: "ok"; doc: SitemapTournament & { deadlineMs: number | null } } | { kind: "absent" } | { kind: "unknown" }`
- `selectLiveMatches(matches: readonly LandingMatch[], states: Record<string, LandingDocState>, nowMs: number, env: DeployEnv): readonly LandingMatch[]`
- `loadLandingMatches(nowMs: number, read?: (ids: string[]) => Promise<Record<string, LandingDocState>>): Promise<readonly LandingMatch[]>`
- [ ] 유닛(RED): 마감 지남 → 빠짐 · 정각(deadline === now) → 남음 · 마감 없음(null) → 남음 · hidden → 빠짐 · absent → 빠짐 · unknown → 남음 · e2e 대회 production 빠짐/preview 남음 · 전부 빠지면 원래 5개 · 순서 유지 · 읽기 5초 초과 → 5개(가짜 타이머).
- [ ] 구현 → GREEN. 읽기 = `getDoc` 5개 병렬, 오류 code `permission-denied` → absent. 기억 = `unstable_cache(..., ["landing-matches"], { revalidate: LANDING_MATCH_CACHE_SECONDS ?? 60 })` (0 이면 기억하지 않음).
- [ ] 커밋.

### Task 2: 화면 연결 + 번호
**Files:** Modify `components/landing/LandingPage.tsx` · `components/landing/RisingMatch.tsx` · Test `lib/__tests__/landing/landingRender.test.ts` · Create `tests/integration/landingDeadline.test.ts`
- [ ] 유닛(RED): `describe.each` 를 1 · 2 · 3 · 4 · 5개(1·3번만 남은 경우 포함)로 — 첫 매치만 on · 번호 `01 / NN` 은 자리 순서 · 작은 그림 N장 · 2번 스크린 N×2장.
- [ ] 통합(RED): 가짜 읽기(4개 마감 · 1개 진행) → `loadLandingMatches` → 1개 → 두 시안 서버 렌더에 매치 1개 · [참가하기] href `/arena/{id}`.
- [ ] RisingMatch 번호를 `no(i + 1)` 로 · LandingPage `matches = await loadLandingMatches(nowMs)` → GREEN · 커밋.

### Task 3: E2E + 측정
**Files:** Modify `e2e/landing-1.spec.ts` · `playwright.landing.config.ts`(`LANDING_MATCH_CACHE_SECONDS: "0"`) · Create `e2e/landing-deadline-1.spec.ts`(같은 설정 testMatch 에 추가)
- [ ] 기존 landing-1 beforeEach 에서 대표 대회 5개를 에뮬레이터에 심는다(status active · 마감 먼 미래).
- [ ] 새 E2E: 4개 마감 · 1개 진행으로 심음 → 1번 · 2번 시안 × 1440 · 390 — 마감 4개의 testid 없음 · 남은 [참가하기] → `/arena/{id}` 매치 무대 · 1번은 8초 뒤 다시 떠오름 · 캡처.
- [ ] 측정: 고치기 전(main) · 뒤 빌드 — 랜딩 첫 응답 시간(5회 중앙값) · 첫 화면 JS 크기(`next build` 출력 `/` · `/launch`).
- [ ] 전체 유닛 · tsc · lint · check:hex → PR.
