# NEWS-4 PR 4a 서버 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 자동 초안이 템플릿대로 나오고, 하루 10건 · 대기 줄 · [템플릿 다시 적용] · 그림 조각 · TIO 답을 서버에 놓는다.

**Architecture:** 판단은 `functions/src/core/*` 순수 모듈(주입식), Firestore 손은 얇은 store · 콜러블 · 크론. 기사 조각 모양은 `lib/news/articleDoc.ts` 한 곳(빌드 때 `functions/src/_news` 로 복사).

**Tech Stack:** TypeScript · Firebase Functions v2 · vitest · Firestore rules tests · Playwright 에뮬레이터.

**Spec:** `docs/superpowers/specs/2026-12-11-news-4-pr4a-server-design.md`

## Global Constraints
- 화면 문구를 새로 넣지 않는다 · 화면 부품은 그림 조각을 지키는 최소 고침만.
- 금지 낱말(LANGUAGE.md) · raw hex 금지.
- 기사 발행 · [다시 발행]을 누르는 시험을 새로 쓰지 않는다.
- ④ 사진 자동 채우기는 대표 답 전까지 손대지 않는다.
- 옛 `generateNewsDraft` 는 그대로 둔다(4b).

## Review Focus
- 그림 조각이 든 초안을 지금 편집기로 저장할 때 조각이 사라지지 않는가.
- 번역이 그림 숫자를 바꿔 돌려줘도 원문 숫자가 남는가.
- 대기 줄에 같은 일이 두 번 들어가지 않는가 · 크론이 두 번 돌아도 초안이 한 번만 생기는가.
- 자리가 없을 때 AI 를 부르지 않는가(비용).
- 다시 적용 3번 뒤 4번째가 AI 를 부르기 전에 거절되는가.

## Tasks

### Task 1 — 그림 조각을 기사 조각 묶음에
- Modify `lib/news/articleDoc.ts`(ArticleBlock · validateBlock) · `functions/scripts/copy-news.mjs`(infographic.ts 복사) · Test `lib/__tests__/news/articleDoc*.test.ts`
- 시험: validateBlocks 가 옳은 그림 조각 통과 · 틀린 것(항목 0 · 원 1항목) 거절.

### Task 2 — 번역이 그림 글자만 옮기고 숫자를 지킨다
- Modify `functions/src/core/translateArticleCore.ts` · Test `functions/src/__tests__/translateArticle*.test.ts`
- 시험: 답이 value 를 바꿔도 원문 value · chart · highlight · max 유지, title · desc · note · label 은 번역.

### Task 3 — 발행 전 검사: 그림 숫자 = 글 숫자
- Modify `functions/src/core/newsCheck.ts` · Test `functions/src/__tests__/newsCheck*.test.ts`
- `findFigureNumbers(lang, d): CheckWarning[]` — rule `wrong_number` · field `body.N` · match = 숫자 글자. 글 = 제목 · 부제 · 그림 아닌 조각.

### Task 4 — 템플릿 출력 모양 · 답 검사 · draftSeed
- Modify `core/tioKnowledge.ts`(OUTPUT_SPEC · 흐름 줄) · `core/newsDraftAssembly.ts`(`netTemplateBlocks`) · `core/newsDraftPipeline.ts`(seed · 공용 `writeLocalized`) · `core/newsDraftRunners.ts`(seed 넘김) · ArticleDoc 칸 `draftSeed` · `templateApplyCount` · `rewriteReply`.
- 시험: 그림 3개 → 2개 · 틀린 그림 빠짐 · hero 빠짐 · lead 없으면 거절 · 초안에 draftSeed.

### Task 5 — 하루 10건 판단(순수) + 저장
- Create `core/newsAutoQuota.ts` · `newsAutoStore.ts` · Test `__tests__/newsAutoQuota.test.ts`
- `AUTO_DRAFT_MAX_DEFAULT=10` · `autoKindRank` · `queueId` · `sortByValue` · `slotOpen` · `autoMaxFrom`.
- Produces: `type AutoGate = (item: AutoQueueItem) => Promise<boolean>`.

### Task 6 — 자동 길에 문(gate) 달기 + 차트 뒤 묶음 가치 순서
- Modify runners(`gate?: AutoGate` · 결과 `deferred`) · `pressDraftCore`(opts.gate) · `newsPlanning.ts`(queued) · 트리거 · 크론 어댑터.
- 시험: gate false → AI 0번 · 결과 deferred · 차트 뒤 결과가 중간 기사보다 먼저.

### Task 7 — 대기 줄 크론 `scheduleNewsAutoQueue`
- Create `core/newsAutoDrain.ts` · `scheduleNewsAutoQueue.ts` · index export. 시험: 가치 순서 · 자리 없으면 멈춤 · 만든 것 · 조건 사라진 것은 줄에서 지움.

### Task 8 — 설정(autoDraftMax) · getNewsSettings auto
- Modify `core/newsSettingsCore.ts` · `newsSettings.ts`. 시험: 1~50 정수만 · 기록 changes.

### Task 9 — [템플릿 다시 적용]
- Create `core/newsReapplyCore.ts` · `reapplyNewsTemplate.ts` · index. 시험: not-found · not-draft · 4번째 reapply-limit(AI 0) · 글 교체 + 횟수 + 검사 칸.

### Task 10 — TIO 답
- Modify `core/pressPrompt.ts` · `core/pressReply.ts` · `core/pressDraftCore.ts` · articleDoc PressFields. 시험: 다시 쓰기 답의 rewriteReply 저장(300자) · 없으면 칸 없음 · 처음 초안에는 요구 안 함.

### Task 11 — 규칙 + 규칙 시험
- Modify `firestore.rules` · `tests/rules/news.rules.test.ts`.

### Task 12 — 지금 편집기가 그림 조각을 지킨다 + 에뮬레이터 통합 · E2E
- Modify `components/admin/newsdesk/ArticleEditor.tsx`(필요한 만큼) · Create `e2e/emulator/news4-pr4a-server.spec.ts`.

### Task 13 — 전체 검증 · PR
- `npm test` · functions test · tsc · lint · check:hex · 금지 낱말 · 에뮬레이터 E2E · PR 본문(§10 · §11 증거 표 · 규칙 배포로 함께 켜지는 것 한 줄).
