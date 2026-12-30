# CELEB-1A · 서랍 The Arena 아래 CELEB 링크 (설계 + 계획)

**목표:** CELEB 카테고리가 공개(live)인 동안에만 서랍의 CREATOR 다음에 CELEB 줄(`/arena?cat=celeb`)을 보인다.
**지시서(= 설계):** `outputs/prompts/PROMPT_ClaudeCode_CELEB-1A_서랍셀럽링크_v1.0_2026-12-29.md`
**실행:** 이 세션에서 바로(대표 "그대로 진행" 2026-12-29). 결정 쪽지는 CELEB-1B 가 쓴다.

## 방법
- 고른 것: 뉴스 분류 줄(D-151)과 같은 길 — 작은 서버 경로 `GET /api/categories/live` + CDN 30초 캐시. 서랍을 아무리 많이 열어도 Firestore 읽기는 캐시 시간에 한 번.
- 고르지 않은 것 ①: 브라우저의 `loadCategories()` — 방문자마다 카테고리 문서 전부를 한 번씩 읽어 서랍을 여는 사람 수만큼 는다.
- 고르지 않은 것 ②: `/api/news/sections` 에 같이 싣기 — 기사 읽기가 실패하면 CELEB 줄도 같이 사라진다.

## 부품
- `lib/taxonomy/loadCategories.ts` — `readCategories(): Promise<CategoryDoc[]>`(캐시 없는 읽기 · `loadCategories` 도 이것을 씀)
- `lib/taxonomy/liveCategories.ts` — `LIVE_CATEGORIES_PATH` · `LIVE_CATEGORIES_CACHE_SECONDS = 30` · `liveCategoryIds` · `liveCategoriesCacheControl` · `parseLiveCategories` · `fetchLiveCategories`
- `lib/taxonomy/useLiveCategories.ts` — `useLiveCategories(active: boolean): readonly string[]`
- `app/api/categories/live/route.ts` — `{ live: string[] }` · 실패 503 + 빈 목록 + `no-store`
- `lib/layout/navMap.ts` — `arenaSubs(live: readonly string[]): NavSub[]` · `drawerItems({ liveCategories? })`

## 놓치기 쉬운 것 (시험으로 묶음)
1. 공개를 되돌리면(live → scheduled) 서랍을 다시 열 때 줄이 사라짐 — E2E ②
2. 자료를 못 받으면 CELEB 만 없고 K-POP · CREATOR 는 그대로 — 유닛 · E2E ③
3. 서버 경로가 옛 답을 붙잡아 공개해도 안 보임(모듈 캐시) — 통합
4. 메뉴바 · 펼침 메뉴는 바뀌지 않음 — 유닛

## 할 일
- [x] 유닛 · 통합 빨강 → 고침 → 초록
- [x] E2E 에뮬레이터(1440 · 390) `e2e/emulator/celeb-1a.spec.ts` · 기존 `drawer-fix-1` 통과
- [x] CI 용 E2E — `e2e/nav1-menu.spec.ts` 에 목록 응답을 정해 둔 시험
- [x] tsc · 전체 유닛 · 통합 · hex · 문서 검사 · PR · 미리보기 사전 점검
