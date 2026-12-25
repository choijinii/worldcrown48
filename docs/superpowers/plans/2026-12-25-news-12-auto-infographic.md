# NEWS-12 초안 인포그래픽 자동 7모양 + 편집기 ✕ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (대표가 "그대로 진행" — 이 세션에서 직접). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 초안 AI 가 같은 호출 안에서 7모양 인포그래픽을 0~2개 넣고(외신 포함), 편집기에서 그림 · 요약 띠를 ✕로 뺀다.

**Architecture:** 지시문 글(`OUTPUT_SPEC` · `PRESS_OUTPUT_SPEC`)에 7모양 줄을 넣고, 서버 그물(`aiFigureAllowed` in `lib/news/infographic.ts`, 서버로 복사됨)이 AI 그림을 거른다.
번역 지시문에 꺾은선 · 번호 목록 글자를 더한다. 편집기 ✕는 기존 `removeAt(i)`를 부른다.

**Tech Stack:** Next.js 14 · TypeScript · vitest · Playwright(에뮬레이터) · Firebase Functions.

**Spec:** `docs/superpowers/specs/2026-12-25-news-12-auto-infographic-design.md`

## Global Constraints
- 새 AI 호출 · 새 저장 칸 · Firestore 규칙 · 새 화면 문구 없음. ✕ 화면 읽기 이름 = `newsdesk.close`.
- 한 기사 그림 2개(`INFOGRAPHIC_MAX_PER_ARTICLE`) · 숫자 카드 · VS 칸 없음 · 발행 전 검사 그대로.
- 색은 토큰만(`var(--color-…)` · `npm run check:hex`). 금지 낱말(표 · 투표 · 참가자 …) 문서 · 문구에 쓰지 않음.
- 시험 초안은 실서비스 DB 에 저장하지 않는다 · AI 키는 화면 · 기록에 보이지 않게.

## Review Focus
1. AI 가 꺾은선 `values` 길이를 `points` 와 다르게 보냄 → 그 그림만 빠지고 초안은 남는다(Task 1 시험).
2. AI 번호 목록에 `value` 를 넣음 → `isInfographicBlock` 가 거절해 빠진다(Task 1 시험).
3. 외신 답에서 그림이 lead 앞 · closer 뒤에 옴 → 뼈대 거절(지금과 같은 오류) (Task 2 시험).
4. ✕는 고르기 줄이 열린 조각에서 꺼진다(− 와 같은 잠김) (Task 4 E2E).
5. 외신 [템플릿 다시 적용]은 AI 그림을 여전히 버린다(Task 2 시험 — 기존 `newsReapplyCore` 시험 확인).

---

### Task 1: 7모양 지시문 + 서버 그물

**Files:** Modify `lib/news/infographic.ts`(AI_INFOGRAPHIC_CHARTS · 새 `aiFigureAllowed`), `functions/src/core/newsDraftAssembly.ts:89-105`, `functions/src/core/tioKnowledge.ts:216-226`.
Test: `functions/src/__tests__/newsDraftAssembly.core.test.ts`(NEWS-6 describe 를 바꿈), `functions/src/__tests__/tioKnowledge.test.ts`, `lib/__tests__/news/infographic.test.ts`.

**Interfaces — Produces:** `aiFigureAllowed(b: InfographicBlock): boolean` — 숫자 그림 항목 ≥2 · 꺾은선 가로 칸 ≥2 · 번호 목록 항목 ≥3. `AI_INFOGRAPHIC_CHARTS = INFOGRAPHIC_CHARTS`(7가지). `OUTPUT_SPEC` 에 모양마다 줄 `- bar …` ~ `- list …`.

- [ ] 시험: NEWS-6 시험을 "7모양 모두 남는다(앞 2개 상한은 그대로 — 7개를 한 번에 보내면 앞 둘)"로 · 항목 1개 막대 · 요점 2개 목록 · values 길이 틀린 꺾은선 · value 있는 목록은 빠짐 · hero 는 여전히 빠짐.
- [ ] 시험: `OUTPUT_SPEC` 에 7 chart 이름 · `"points"` · `"series"` · `"text"` · "같은 숫자를 두 그림에 되풀이하지 않는다" · "번호 목록 = 숫자 없이 요점" 이 있다.
- [ ] RED 확인 → 구현 → GREEN(`cd functions && npm test -- newsDraftAssembly tioKnowledge` · 루트 `npx vitest run lib/__tests__/news/infographic.test.ts`).
- [ ] 커밋.

### Task 2: 외신 기사 그림

**Files:** `functions/src/core/pressPrompt.ts:68-82`(PRESS_OUTPUT_SPEC), `functions/src/core/pressReply.ts:102-140`(checkSkeleton · 그물). Test: `pressPrompt.test.ts` · `pressReply.test.ts`.

**Interfaces — Consumes:** `aiFigureAllowed` · `isInfographicBlock` · `INFOGRAPHIC_MAX_PER_ARTICLE`(`../_news/infographic`). 그림 줄 글자는 tioKnowledge 에서 `FIGURE_SPEC_LINES`(export string[])로 함께 쓴다.

- [ ] 시험: lead → paragraph → infographic(line) → paragraph → closer 를 받는다 · 모양 틀린 그림 · 3개째는 빠지고 기사는 남는다 · 그림만 있고 paragraph 0 이면 거절 · 그림이 lead 앞이면 거절.
- [ ] 시험: 외신 지시문에 7모양 줄과 "출처로 글에 적은 숫자만" 이 있다.
- [ ] RED → 구현(뼈대 검사 전에 그물로 그림을 거른 뒤 가운데 = paragraph ≥1 · infographic 만) → GREEN → 커밋.

### Task 3: 번역 지시문

**Files:** `functions/src/core/translateArticleCore.ts:217`. Test: `translateArticleCore.test.ts` + 새 `functions/src/__tests__/news12AutoFigures.flow.test.ts`(통합).

- [ ] 유닛: 지시문에 `points` · `series[].label` · `items[].text` 가 옮길 글자로 · 맞추기가 points · series label · list text 를 옮기고 values · chart · highlight 는 원문.
- [ ] 통합(흐름): 가짜 AI 초안 답(7모양 각각) → `parseNewsDraftReply` → `checkDraftText`(글에 없는 숫자 = wrong_number 빨강) → `publishNewsCore`(메모리 저장) + `translateArticleCore`(지시문에 적힌 칸만 옮기는 가짜 번역기) → 영어 · 스페인어 판에 한글 0 · 숫자 원문 · 발행됨. [템플릿 다시 적용](`reapplyTemplateCore`) 뒤 대표 그림 남고 AI 새 그림 버림.
- [ ] RED(지시문 고치기 전 꺾은선 · 목록 한글 남음) → 구현 → GREEN → 커밋.

### Task 4: 편집기 ✕

**Files:** `components/admin/newsdesk/ArticleEditor.tsx:537-570`, `components/admin/newsdesk/newsdesk.module.css`(`.figClose`, `.figWrap{position:relative}`). Test: 새 `e2e/emulator/news12-figure-close.spec.ts`, 통합 렌더 시험 `tests/integration/news12FigureClose.test.ts`.

- [ ] 통합 렌더: 인포그래픽 · 요약 띠 조각마다 `data-testid="figure-close"` 하나 · aria-label = "닫기" · 글 조각엔 없음.
- [ ] E2E(1440 · 390): AI 그림(꺾은선 · 목록) 초안 시드 → ✕ → 세 언어 판에서 빠짐 → [되돌리기] → 같은 자리 · 같은 내용 → 저장 → 지면 미리 보기에 그림. 캡처 `outputs/news-12-evidence/`.
- [ ] 구현: ✕ 버튼(`onClick={() => removeAt(i)}` · `disabled={locked || reapplying}`) · 토큰 색만.
- [ ] GREEN · `npm run check:hex` · `npx tsc --noEmit` → 커밋.

### Task 5: 원장 · CLAUDE.md · 토큰 측정 · PR

- [ ] 원장 D-172(네 줄 · 지시서 §1) + D-159 아래 바뀜 한 줄 · CLAUDE.md v2.x 개정 이력 한 줄.
- [ ] 측정 스크립트 `functions/scripts/news12-token-measure.mjs`: 로컬 근거 데이터 10건 × (main 의 OUTPUT_SPEC · 새 OUTPUT_SPEC) Haiku 4.5 → 쓰기 토큰 · 고른 모양 · 그림 숫자가 글에 있는지 · 빨강. DB 쓰기 없음 · 키는 `firebase functions:secrets:access` 를 변수로만.
- [ ] 전체 검사: 루트 `npm run test:unit` · `npm run test:integration` · `cd functions && npm test && npx tsc --noEmit` · E2E · 금지 낱말.
- [ ] push · PR(배포 범위 · 알려진 한계 한 줄 · 토큰 표). 배포는 대표 허락 뒤.
