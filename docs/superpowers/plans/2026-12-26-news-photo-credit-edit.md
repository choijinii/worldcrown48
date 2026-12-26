# 사진 출처 검수 때 고치기 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Native — 대표 이전 지시 "그대로 진행" 방식). Steps use checkbox (`- [ ]`).

**Goal:** 출처 없는 사진도 올리고, 뉴스데스크에서 첫 사진 · 본문 사진 출처를 고치며, 첫 사진 출처 빈칸이면 빨강으로 발행을 막는다.
**Architecture:** 판단은 `lib/news/articlePhoto.ts`(→ functions `_news` 복사) 한 곳 · 서버 `setPressPhotoCore` 에 `credit` 동작 · 검사는 `newsCheck`/`newsCheckState` · 화면은 `PressPhotoBox` · `ArticleEditor` + `deskInsert` 순수 함수.
**Tech Stack:** Next.js 14 · Firebase Functions v2 · vitest · Playwright 에뮬레이터.
**Spec:** `docs/superpowers/specs/2026-12-26-news-photo-credit-edit-design.md`

## Global Constraints
- 새 화면 문구 없음 — `newsdesk.photo.creditLabel` · `newsdesk.save` · `newsdesk.warning` 만.
- raw hex 금지 · Tailwind · framer-motion 없음.
- 출처 글 상한 200자(`PHOTO_CREDIT_MAX`).
- 자동 첫 사진 후보(`autoPickable`)는 바꾸지 않는다.
- 실서비스 발행 · `--apply` · 배포 금지.

## Review Focus
1. CC 폴더 사진 칸에 대표가 출처를 적으면 → 지면 표기가 그 글로 바뀌고 빨강 없음; 지우면 CC 표기로 돌아감(빨강 없음).
2. 직접 넣은 사진의 출처를 비우면 → 빨강(지금까지는 넣을 때만 검사했다).
3. 고친 판이 사진만 바뀐 발행 기사에서 빈칸 → [다시 발행] 서버 blocked + 사진 칸 줄.
4. 본문 사진 출처를 한국어 판에서 고치면 → 영어 · 스페인어 판 같은 사진도 같은 글.
5. "Photo=" 파일 이름 · 분야 폴더 바로 아래 사진.

---

### Task 1: 올리기 프로그램(모든 사진 · Photo= · 분야 바로 아래)
**Files:** `scripts/ops/news-default-upload.lib.mjs` · `scripts/ops/news-default-upload.mjs` · Test `lib/__tests__/ops/newsDefaultUpload.test.ts`
- [ ] 시험: `creditFromFileName("이즈나 izna-Photo=WAKERONE01.jpg") === "WAKERONE"` · `photo=` 소문자도.
- [ ] 시험: `planFolder` 출처 없음 → `upload` 에 `{from:"none", credit:""}` · `noCredit` 에도 이름(보고용) · 허락 밖 csv → `{from:"none"}` + `badLicense` 보고.
- [ ] 시험: `listPhotoFolders(tree, "", "", {category:"kpop"})` 분야 폴더 바로 아래 그림 → `{keyword:"kpop", dir:""}`.
- [ ] 시험: `photoDocFrom({credit:""})` → credit "" · licenseName "".
- [ ] 시험: `summarize` 마지막 줄 "합계 올릴 것: N · 출처 빈칸: M".
- [ ] 구현 · 주석(머리 설명 ④ 바뀜) · lib `toArticlePhoto` 사본도 빈칸 규칙.

### Task 2: 공용 판단(`articlePhoto.ts`)
**Interfaces — Produces:** `photoCredited(p: ArticlePhoto | null | undefined): boolean` · `toArticlePhoto` 빈칸 사진 = `{isDefault:false, credit:""}` · `photoCaption` 출처 없는 폴더 사진 → `{note:false, credit:null}`.
- [ ] 시험(`lib/__tests__/news/articlePhoto*.test.ts`) → 구현.

### Task 3: 서버 `credit` 동작 · 검사 · [다시 발행] 막기
**Files:** `functions/src/core/pressPhotoCore.ts` · `newsCheck.ts` · `newsCheckState.ts` · `lib/news/articleRevision.ts` · 콜러블(`setPressPhoto` 입력 통과) · `lib/news/newsClient.ts`
**Interfaces:** `setPressPhoto(slug, "credit", { credit })` → `PhotoView` · `checkFirstPhoto(photo): CheckWarning[]`(rule photo · lang ko · field "photo") · `checkPatchFor` 에 포함 · `recheckPatch` 사진 상태 비교 · `revisionWorkDoc` 고친 판 photo · `republishPlan` 빈칸 = blocked.
- [ ] 시험 → 구현(초안 = setArticlePhoto · 발행 = setRevisionPhoto · 사진 없으면 bad-request · 201자 bad-request · 빈칸 허용).

### Task 4: 화면
**Files:** `components/admin/newsdesk/PressPhotoBox.tsx` · `ArticleEditor.tsx` · `lib/news/deskInsert.ts`
**Interfaces:** `setBodyPhotoCredit(body, lang, index, credit): LocalizedBlocks`(세 판의 같은 번째 사진).
- [ ] 유닛: `setBodyPhotoCredit`. 통합(`tests/integration/photoCreditEdit.test.ts`): 칸에 지금 출처 · [저장] · 빈칸 줄 · 본문 사진 칸 · 출처만 고친 고친 판 다시 번역 안 함(첫 사진 · 본문 사진).

### Task 5: E2E(`e2e/emulator/photo-credit-edit.spec.ts`)
빈칸 폴더 사진 심기 → [사진 고르기] → 빨강 · [발행] 꺼짐 → 출처 적기 → [저장] → 빨강 사라짐 → 본문 사진 고르기 → 출처 적기 → 편집기 [저장] → 세 판 값 → 지우면 빨강 → 발행 직전에서 멈춤.

### Task 6: 원장 · CLAUDE.md · LANGUAGE.md · 메모 · 사전 점검 표 · PR
