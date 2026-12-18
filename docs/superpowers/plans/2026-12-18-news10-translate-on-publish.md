# NEWS-10 번역은 발행 직전에 한 번 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (대표 "그대로 진행" → Native). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 초안은 한국어만 · [발행] · [다시 발행] 때 서버가 한국어 최종본을 한 번 번역하고 세 판 빨강 검사 뒤 발행 · 노랑은 막지 않는다.

**Architecture:** 번역 기록 칸 `translatedKo` 로 "한국어가 바뀌었나"를 판단하는 순수 함수(`lib/news/translateOnPublish.ts`) + 새 콜러블 `publishNewsArticle`(코어 `functions/src/core/newsPublishCore.ts`) + `republishCore` 같은 길. 초안 만드는 길에서 번역을 빼고, 저장 뒤 검사는 한국어 판만.

**Tech Stack:** Next.js 14 · TS · Firebase Functions v2 · Firestore 규칙 · vitest · Playwright(에뮬레이터 · 가짜 AI 9313).

**Spec:** `docs/superpowers/specs/2026-12-18-news10-translate-on-publish-design.md`

## Global Constraints
- 화면 문구(한국어만 · 대표 승인 2026-12-18): "발행할 때 한국어 최종본으로 번역됩니다" · "번역 중…" · "번역본에서 고칠 곳이 나와 발행을 멈췄습니다".
- 빨강 규칙 · 번역 모델 · 번역 지시문은 바꾸지 않는다. raw hex 금지 · Tailwind 없음.
- 실서비스 기사 발행 · [다시 발행] · [다시 쓰기] 누르지 않는다 · 배포는 대표 허락 뒤.

## Review Focus
- 한국어를 고치지 않고 [발행] → 번역 호출 0번(통합 시험이 호출 수를 센다 — Task 2).
- 번역 한 언어 실패 → 아무것도 쓰지 않고 발행 안 됨(Task 2).
- 번역하는 사이 대표가 저장해 글이 바뀜 → 발행하지 않고 `changed`(Task 2).
- 옛 세 언어 초안(기록 없음) → 한 번 번역(Task 1 · 2).
- 내린 기사(archived) 다시 발행도 콜러블 길(Task 2 · 규칙 Task 5).

---

### Task 1: 한국어 비교 · 한국어만 도우미 (lib)
**Files:** Create `lib/news/translateOnPublish.ts` · Test `lib/__tests__/news/translateOnPublish.test.ts`
**Produces:**
- `koText(d): {title: string; subhead: string; body: ArticleBlock[]}`
- `translationBase(article, revision?): KoText | null` — revision.translatedKo → article.translatedKo → (article.status==="published" ? koText(article) : null)
- `needsTranslation(work, base): boolean` — base null 이거나 `koText(work)` 와 다르면 true(키 순서 무시)
- `koOnly({title, subhead, body}) → {title:{ko,en:"",es:""}, subhead:{…}, body:{ko,en:[],es:[]}}`
- `koOnlyView(d)` — 검사용 사본(영어 · 스페인어 비움)
- 시험: 같음 → false · 글자 하나 다름 → true · 키 순서만 다름 → false · 기록 없는 초안 → true · 발행된 기사 기록 없음 → 지면 한국어가 기준 · 고친 판 기록이 이김.

### Task 2: 서버 — 초안 한국어만 · 저장 뒤 한국어만 · 발행 콜러블 · 다시 발행
**Files:** Modify `functions/src/core/newsDraftPipeline.ts` · `newsReapplyCore.ts` · `newsRewriteCore.ts` · `pressPrompt.ts`(출력 ko 하나 · `PRESS_MAX_TOKENS` 8_000) · `pressReply.ts`(ko 만 요구) · `newsProofCore.ts`(`proofLangsToRun` ko 만) · `onNewsCheck.ts` · `newsRevisionCore.ts`(그림 번역 빼고 빨강 = `koOnlyView`) · `newsCheckState.ts`(`recheckPatch` 에 `koOnly` 선택) · `lib/news/articleRevision.ts`(`republishPlan` 노랑 빼기 · `translatedKo` 를 REVISION_CHECK_FIELDS 에) · `functions/src/core/pressPhotoCore.ts`(`republishCore` 번역 → 검사) · `functions/src/pressPhoto.ts` · Create `functions/src/core/newsPublishCore.ts` · `functions/src/newsPublish.ts` · `functions/src/index.ts` · Delete `newsFigureTranslateCore.ts` · `newsFigureTranslate.ts`(+ 시험)
**Produces:** `publishNewsCore(slug, deps) → {outcome: "published"|"blocked"|"translate-failed"|"changed"|"not-draft"}` · deps = `{ getArticle, translate(input) → result|null, missingPhotoIds, commit(slug, readText, patch, publish:boolean) → boolean }` · 콜러블 `publishNewsArticle({slug})`.
**Tests:** 코어 — 한국어 같음 → translate 0번 · 다름 → 1번 · 빨강 → blocked 로 번역 · 검사 칸 적고 status 그대로 · 실패 → 아무것도 안 씀 · commit false → changed · AI 꺼짐 → 번역 없이. republishCore 같은 넷. 파이프라인 · 다시 적용 · 다시 쓰기 · 외신 답 → en · es 빈 칸. proof → ko 만. revisionCheckStep → 번역 단계 없음.

### Task 3: 편집기
**Files:** Modify `lib/news/deskState.ts`(`publishGate` 노랑 빼기) · `lib/news/newsClient.ts`(`publishArticle` → 콜러블 `publishNewsArticle`) · `components/admin/newsdesk/ArticleEditor.tsx`(초안 EN · ES 안내 한 줄 · "번역 중…" · 멈춤 한 줄) · `PressPhotoBox.tsx`([다시 발행] 노랑 빼기 · "번역 중…") · Create `lib/news/deskTranslateCopy.ts`(세 문구)
**Tests:** `publishGate` 노랑 남아도 ready · 통합(tests/integration) 초안 EN 탭 = 안내 한 줄 · 발행된 기사 EN 탭 = 글.

### Task 4: 규칙
**Files:** `firestore.rules`(브라우저 초안 → 발행 닫음 · `translatedKo` 서버 전용) · `tests/rules/*news*`
**Tests:** 관리자 브라우저 draft→published 거절 · 발행된 기사 저장은 그대로 · translatedKo 쓰기 거절.

### Task 5: E2E · 문서
**Files:** Create `e2e/emulator/news10-translate-on-publish.spec.ts`(가짜 AI 켬) · 기존 발행 E2E 고침 · 원장 D-168(+ D-109 · D-126 바뀜 표시) · CLAUDE.md v2.42 · LANGUAGE.md 낱말
**Tests(E2E):** 새 초안 en · es 빔 → EN 탭 안내 → [발행] "번역 중…" → 발행 · /news/{slug}?lang=en · es 번역본 · 한국어 안 고치고 내린 뒤 다시 발행 → 번역 호출 0(가짜 AI 호출 수) · 노랑 남아도 단추 켜짐 · 번역본 빨강 → 멈춤 문구 · [다시 발행] 같은 길.

### Task 6: 비용 실측 표
실제 Haiku 로 같은 초안 한 건 — 전: 초안 + 번역 2 + 노랑 3판 · 뒤: 초안 + 노랑 1판 — 토큰 · 달러 표(`outputs/news-10-evidence/cost.md`).
