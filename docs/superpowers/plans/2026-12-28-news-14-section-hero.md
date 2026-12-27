# NEWS-14 · 뉴스룸 분류 줄 · 분류 목록 전광판 · 새 배너 자리 (설계 + 계획)

**목표:** 뉴스룸 홈에서 분류 목록으로 가는 길을 내고, 분류 목록도 첫눈에 그 분류의 대표 기사를 크게 보여 준다.
**지시서(= 설계):** `outputs/prompts/PROMPT_ClaudeCode_NEWS-14_뉴스룸분류줄·분류목록전광판·새배너자리_v1.0_2026-12-27.md`
**실행:** 이 세션에서 바로(대표 "그대로 진행" 2026-12-28).

## 지시서와 코드가 달랐던 점
지시서 §3 ①은 390 폭 분류 줄을 "지금 `NewsHead` 규칙 그대로(가로로 밀기 등) · 두 줄로 깨지지 않게"라고 했지만,
지금 규칙은 `flex-wrap: wrap`(넘치면 다음 줄)이다. 결과 기준("두 줄로 깨지지 않게")을 따른다 —
1199 이하에서 한 줄 + 가로로 밀기. 같은 부품이므로 기사 페이지 · 분류 목록의 분류 줄도 같이 바뀐다(홈에만 다른 모양은 결정 가에서 아니라고 함).
밀려서 가려지지 않게 지금 분류 탭은 화면 안으로 옮겨 놓는다. 데스크톱(1200 이상) 모양은 그대로.

## 방법
- 고른 것: `NewsHead` 둘째 줄을 `SectionBar` 로 꺼내 두 곳이 같이 쓴다 · 전광판은 `NewsHero` 그대로, 재료만 `sectionHero`.
- 고르지 않은 것: 홈을 `NewsShell` 로 갈아타기 — 홈의 h1 · 오른쪽 칸(세로 배너 없음)이 달라 범위를 넘는다.

## 부품
- `components/news/newsroom/SectionBar.tsx` — `SectionBar({ section: NewsSection | null, lang: string | null, q?: string, onSearch: (q: string) => void, searchTestId: string })`
- `lib/news/sectionList.ts` — `SECTION_HERO_SIZE = 5` · `sectionHero(list: readonly HomeArticle[], n = SECTION_HERO_SIZE): HomeArticle[]`(`list` = `sectionLatest` 결과)
- `lib/banner/bannerSlot.ts` — `"news-section-hero-below"`

## 놓치기 쉬운 것 (시험으로 묶음)
1. 셋째 장을 보다가 분야 탭을 바꾸면 첫 장부터 — E2E ④
2. 그 분야에 기사가 0건이면 전광판 · 새 배너가 사라짐 — E2E ③
3. 390 폭에서 맨 끝 분류(외신)가 밀려 안 보임 — E2E ⑥
4. 홈에서 분야를 고른 채 분류를 누르면 분야가 따라가지 않음 — 통합 · E2E ①
5. 주소로 바로 연 검색어가 검색창에 채워짐 — E2E ①

## 할 일
- [ ] 유닛(빨강 먼저): `sectionList.test.ts` · `bannerSlot.test.ts` → 고침
- [ ] 통합(빨강 먼저): `tests/integration/newsSectionBar.test.ts` → `SectionBar` 꺼내기 · 홈 · `NewsHead`
- [ ] E2E(빨강 먼저): `e2e/emulator/news14-section-hero.spec.ts` → 분류 목록 전광판 · 배너 · 한 줄 밀기
- [ ] 기존 `news4-pr2` · `news4-pr3` E2E 통과
- [ ] 원장 · CLAUDE.md · 머리 주석 · PR · 미리보기 사전 점검
