# NEWS-11 사진 고르기 하나로 · 새 폴더 올리기와 출처 · ＋로 본문 사진 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** [사진 바꾸기]를 없애고, 새 폴더(두 단계 이름 · 파일 이름/출처.txt 출처) 사진을 고를 수 있게 하고, 편집기 ＋로 본문 사진(한 기사 3장)을 넣는다.

**Architecture:** 본문 사진 = 세 언어 판에 같은 값인 `{type:"photo", photo: ArticlePhoto}` 블록. 사진 값은 서버 콜러블 `makeBodyPhoto` 가 만들어 주고(문서는 안 씀) 편집기가 넣어 보통 [저장] · 고친 판 길을 탄다. 서버 검사(빨강 `photo` · 풀 수 없음)가 출처 빈칸 · 남의 주소 · 내린 사진을 막는다. PR 2 는 올리기 프로그램(출처 순서 · 폴더 안 폴더 · id `/`→`~`)과 내리기.

**Tech Stack:** Next.js 14 · TS · CSS Modules + 토큰 · Firebase Functions v2 · Firestore · vitest · Playwright(에뮬레이터).

**Spec:** `docs/superpowers/specs/2026-12-18-news11-photo-pick-design.md`

## Global Constraints

- 새 화면 문구는 `newsdesk.insert.photo` = { ko: "사진", en: "Photo", es: "Foto" } 하나. 빨강 줄 = 기존 `newsdesk.warning`("확인 필요: {term}") · term = 기존 `newsdesk.photo.creditLabel` 의 ko 글 "사진 출처 (작가 · 사이트)".
- `BODY_PHOTO_MAX_PER_ARTICLE = 3`(판마다 셈).
- 빨강 rule 이름 `"photo"` — [경고 풀기]로 풀리지 않는다.
- 사진 id = `{분야}_{폴더 길의 "/"를 "~"로}_{확장자 뺀 파일 이름}` — 21개 폴더 id 는 지금과 같다.
- 실서비스에서 발행 · [다시 발행] · [다시 쓰기] · [초안 만들기] · [경고 풀기] 누르지 않음 · `--apply` · 배포는 대표 허락 뒤.
- raw hex 금지 · Tailwind · framer-motion 없음. `functions/src/_news/` 는 `node functions/scripts/copy-news.mjs` 로 복사(손으로 고치지 않음).

## Review Focus

1. 세로 첫 사진(옆 자리) + 본문 사진: 본문 사진은 옆으로 끼어들지 않고 사진 아래 지면 폭 가운데 → Task 5 E2E 에 "첫 사진 right + 본문 사진" 1440 증거.
2. 본문 사진이 있는 초안을 [다시 쓰기] → 새 초안의 직접 넣은 본문 사진도 새 기사 자리로 복사돼 빨강이 안 뜬다 → Task 3 `newsRewriteCore` 시험.
3. 같은 사진을 두 번 넣음(같은 폴더 사진 2장) → 두 블록 모두 남고 − 는 고른 하나만 뺀다 → Task 3 `deskInsert` 시험.
4. 출처에 `,` · `"` · 줄바꿈이 섞인 출처.txt · 파일 이름 `사진 =  A:B 03.jpg` → 출처 "A/B" → Task 7 `creditFor` 시험.
5. 폴더 이름이 `_files` 로 끝나는 웹 저장 폴더 · `.html` 만 있는 폴더 → 사진 폴더로 잡히지 않고 건너뜀 개수에만 → Task 7 시험.

---

## PR 1 — 화면 + 서버 작은 고침 (가지 `feat/news-11-photo-pick`)

### Task 1: 공용 사진 판단 — 바꾸기 빼기 · 출처 글 · 폴더 이름 · 자동은 CC 만

**Files:**
- Modify: `lib/news/articlePhoto.ts` · `lib/news/articleDoc.ts:155-168`
- Test: `lib/__tests__/news.articlePhoto.test.ts`

**Interfaces:**
- Produces: `DefaultPhotoDoc.credit?: string` · `photoFolderLabel(keyword: string): string` · `photoCaption` 이 폴더 사진 `credit` 을 `{kind:"upload", text}` 모양으로 돌려줌(`note:false`) · `nextPhotoInFolder` · `canChangePhoto` 삭제 · `isValidArticlePhoto` 폴더 사진은 `licenseName` 또는 `credit`.

- [ ] Step 1: 시험 — `photoFolderLabel("라이징스타2027/유사랑_이즈나") === "라이징스타2027 / 유사랑_이즈나"` · `photoFolderLabel("아이브:장원영(IVE:JANG WONYOUNG)") === "아이브/장원영(IVE/JANG WONYOUNG)"` · `photoFolderLabel("chart") === "chart"` · `pickDefaultPhoto` 가 같은 키워드 폴더에 credit 기록만 있으면 default 의 CC 기록을 고름 · 모두 credit 이면 null · `photoCaption({kind:"folder", credit:"빅히트 뮤직/넷플릭스", isDefault:false, licenseName:"", …})` → `{note:false, credit:{kind:"upload", text:"빅히트 뮤직/넷플릭스"}}` · `isValidArticlePhoto` 폴더 + credit + licenseName "" → true · 폴더 + 둘 다 빈칸 → false · `nextPhotoInFolder` 시험은 지운다.
- [ ] Step 2: `npx vitest run lib/__tests__/news.articlePhoto.test.ts` → 새 시험 FAIL.
- [ ] Step 3: 구현. `photoFoldersForPicker` 순서 규칙은 그대로.
- [ ] Step 4: 같은 명령 PASS · `npx tsc --noEmit -p .` 은 Task 2 까지 깨질 수 있음(canChange 쓰는 곳) — Task 2 끝에 함께 맞춘다.
- [ ] Step 5: 커밋.

### Task 2: 서버 — `next` 빼기 · `makeBodyPhoto`

**Files:**
- Modify: `functions/src/core/pressPhotoCore.ts` · `functions/src/pressPhoto.ts` · `functions/src/index.ts:208` · `lib/news/newsClient.ts:224` · `components/admin/newsdesk/PressPhotoBox.tsx`(단추 · `change` 삭제) · `lib/i18n/messages.ts`(`newsdesk.photo.change` 삭제 · `newsdesk.insert.photo` 추가)
- Test: `functions/src/__tests__/pressPhotoCore.test.ts`

**Interfaces:**
- Produces (서버): `PhotoAction = "ensure" | "pick" | "upload" | "place"` · `PhotoView = { photo; pending }` · `makeBodyPhotoCore(uid: string, req: { slug: unknown; action: unknown; photoId?: unknown; uploadPath?: unknown; credit?: unknown }, deps: PressPhotoDeps): Promise<{ photo: ArticlePhoto }>` · 콜러블 `makeBodyPhoto`(관리자 · 1GiB · 60초 — setPressPhoto 와 같은 OPTS).
- Produces (화면): `makeBodyPhoto(slug: string, action: "pick" | "upload", opts: { photoId?: string; uploadPath?: string; credit?: string }): Promise<ArticlePhoto>` in `lib/news/newsClient.ts`.
- `toArticlePhoto(d)` 가 `d.credit` 이 있으면 `{ kind:"folder", credit, isDefault:false, licenseName:"", licenseUrl:"", author:"" … }`.

- [ ] Step 1: 시험 — `setPressPhotoCore(..., {action:"next"})` → `PressPhotoError("bad-request")` · ensure/pick/upload/place 기존 시험은 `canChange` 없이 통과 · `makeBodyPhotoCore` pick → 그 기록의 ArticlePhoto(폭 · 높이 붙음) · 기사 문서 · 고친 판에 쓰지 않음(`setArticlePhoto` · `setRevisionPhoto` 불리지 않음) · upload 출처 빈칸 → `photo-credit-required`(파일 안 읽음) · upload 남의 uid 자리 → `bad-upload` · upload 성공 → `importUpload(uid, slug, path)` 결과 + credit · 없는 photoId → `bad-request` · credit 폴더 기록 pick → credit 실림.
- [ ] Step 2: `cd functions && npm test -- pressPhotoCore` → FAIL.
- [ ] Step 3: 구현 · `node scripts/copy-news.mjs`.
- [ ] Step 4: 함수 시험 PASS · `cd functions && npx tsc --noEmit` · 루트 `npx tsc --noEmit -p .` PASS.
- [ ] Step 5: 커밋.

### Task 3: 본문 사진 블록 · ＋ 고르기 · 남기기 · 다시 쓰기 복사

**Files:**
- Modify: `lib/news/articleDoc.ts`(`PhotoBlock` · `ArticleBlock` · `KNOWN_TYPES` · `validateBlock`) · `lib/news/infographic.ts`(상수 `BODY_PHOTO_MAX_PER_ARTICLE = 3`) · `lib/news/deskInsert.ts`(`insertKinds` → `{ paragraph, infographic, band, photo }` · `deskBodyProblem` 판마다 사진 ≤ 3) · `lib/news/deskKeep.ts:16,39`(`isKept` 에 "photo") · `functions/src/core/newsRewriteCore.ts`(직접 넣은 본문 사진 파일 복사)
- Test: `lib/__tests__/news.deskInsert.test.ts` · `lib/__tests__/news.deskKeep.test.ts` · `lib/__tests__/news.articleDoc*.test.ts`(있는 파일) · `functions/src/__tests__/newsRewriteCore.test.ts`

**Interfaces:**
- Produces: `export interface PhotoBlock { type: "photo"; photo: ArticlePhoto }` · `photoBlockFor(photo: ArticlePhoto): PhotoBlock` in `deskInsert.ts` · `insertBlockAcrossLangs` · `removeBlockAcrossLangs` 는 그대로 사진 블록도 받는다.
- 모양 검사: `type:"photo"` 이고 `photo.url` 이 http(s) 면 통과(출처 빈칸은 Task 4 빨강이 잡는다).
- 다시 쓰기: 옛 초안 body 의 `kind:"upload"` 본문 사진마다 `deps.copyUploadFiles(storagePath, newSlug)` 로 복사해 새 초안 블록의 url · thumbUrl · storagePath 를 바꾼다(세 판 같은 사진은 한 번만 복사).

- [ ] Step 1: 시험 — 사진 2장이면 `insertKinds(...).photo === true` · 3장이면 false · 4장 body 는 `deskBodyProblem` 이 문제 · 사진 블록을 문단 1 아래에 넣으면 ko/en/es 같은 자리 · 같은 사진 두 장 넣고 두 번째만 − (Review Focus 3) · `keepDeskFigures` 가 옛 판 사진 블록을 새 글에 남김 · `validateBlocks([{type:"photo", photo:{url:"x"}}])` 실패 · 다시 쓰기에서 upload 본문 사진이 새 slug 자리로 바뀜(Review Focus 2).
- [ ] Step 2: 해당 vitest 들 FAIL 확인.
- [ ] Step 3: 구현 · copy-news.
- [ ] Step 4: `npx vitest run` · `cd functions && npm test` PASS.
- [ ] Step 5: 커밋.

### Task 4: 발행 전 검사 빨강 `photo` — 풀 수 없음 · 내린 사진

**Files:**
- Modify: `lib/news/articleDoc.ts:322-327`(rule 에 `"photo"`) · `functions/src/core/newsCheck.ts`(`checkBodyPhotos`) · `functions/src/core/newsCheckState.ts`(`checkPatchFor` · `recheckPatch` 두 번째 인자 · `planClearWarnings`) · `functions/src/onNewsCheck.ts` · `functions/src/core/newsRevisionCore.ts:88-115` · `functions/src/newsRevision.ts`(deps)
- Test: `functions/src/__tests__/newsCheck.test.ts` · `newsCheckState.test.ts` · `newsRevisionCore.test.ts`

**Interfaces:**
- Produces: `checkBodyPhotos(d: { slug: string; body: LocalizedBlocks }, missingPhotoIds: ReadonlySet<string>): CheckWarning[]` · `PHOTO_WARNING_MATCH = "사진 출처 (작가 · 사이트)"` · `checkPatchFor(d: Doc, missing?: ReadonlySet<string>)` · `recheckPatch(d: Doc, missing?: ReadonlySet<string>)` · `bodyFolderPhotoIds(body: LocalizedBlocks): string[]` · 트리거 deps `missingPhotoIds(ids: string[]): Promise<Set<string>>`(Firestore `getAll` · 빈 목록이면 읽지 않음).
- 빨강 조건(판마다 · `field: "body.{i}"`): 출처 빈칸(폴더 CC = licenseName · 폴더 credit = credit · upload = credit) · url 의 Storage 경로(`/o/` 뒤를 decode)가 `news-default/` 로도 `news-photos/articles/{slug}/` 로도 시작하지 않음 · `photo.photoId` 가 missing 에 있음.
- `checkPatchFor` 의 `checkBlocked` = 풀리지 않은 경고 또는 rule "photo" 경고가 하나라도. `planClearWarnings` 는 "photo" 경고를 `cleared` 에 넣지 않고 그런 경고가 남으면 `checkBlocked: true`.

- [ ] Step 1: 시험 — 출처 빈칸 3종 · 다른 slug 의 `news-photos/articles/abc/` · 바깥 주소 `https://example.com/a.jpg` · missing id → 각각 빨강 1(판마다 · ko/en/es 3개) · 정상 3종 → 0 · `planClearWarnings` 뒤에도 `checkBlocked:true` · photo 경고만 있으면 풀기 결과 `cleared` 0 · `revisionCheckStep` 이 deps 로 받은 missing 을 써서 빨강.
- [ ] Step 2: FAIL 확인.
- [ ] Step 3: 구현(`checkDraftText` 는 순수 그대로 · `checkPatchFor` 가 두 결과를 합침) · copy-news.
- [ ] Step 4: 함수 시험 · tsc PASS.
- [ ] Step 5: 커밋.

### Task 5: 화면 — 사진 칸 · 고르기 창 이름 · ＋ 사진 · 지면

**Files:**
- Modify: `components/admin/newsdesk/PressPhotoPicker.tsx`(옵션 글 = `photoFolderLabel(f.keyword)` · `onPick` 를 부르는 쪽이 정함 — 그대로 재사용) · `components/admin/newsdesk/InsertPanel.tsx`(종류 "사진" · 입력 칸 = [사진 고르기] → `PressPhotoPicker` · [사진 직접 넣기] + 출처 칸 · [닫기]) · `components/admin/newsdesk/ArticleEditor.tsx`(본문 사진 블록 미리 보기 · − · 넣기 연결) · `components/news/ArticleView.tsx:38`(`case "photo"` → `ArticlePhotoFigure placement="center"`) · `components/admin/newsdesk/newsdesk.module.css` · `components/news/news.module.css`(본문 사진 폭 · 가운데 — 토큰만) · `e2e/emulator/news11-photo-pick.spec.ts`(새) · `.github/workflows/image1-e2e.yml`(단계 하나) · 원장 D-165 · D-166 · D-167 · `CLAUDE.md` v2.41 · `LANGUAGE.md` §28
- Test: `e2e/emulator/news11-photo-pick.spec.ts`

**Interfaces:**
- Consumes: Task 2 `makeBodyPhoto` · Task 3 `photoBlockFor` · `insertKinds().photo` · Task 1 `photoFolderLabel` · `listPressPhotos`(기존).
- data-testid: 넣기 종류 단추 `insert-kind-photo` · 본문 사진 지면 `body-photo` · 그 출처 줄 `body-photo-credit` · 편집기 본문 사진 `editor-body-photo`.

- [ ] Step 1: E2E(1440 · 390 · 에뮬레이터 시드: 21개 폴더 + `kpop/라이징스타2027/유사랑_이즈나` credit 기록) — [사진 바꾸기] 없음 · 고르기 창 폴더 칸에 "라이징스타2027 / 유사랑_이즈나" 를 골라 첫 사진으로 · 문단 1 ＋ → 사진 → 고르기 → 그 자리 · ＋ → 사진 → 직접 넣기(출처 "팬페이지 A") · − → "지웠습니다" → [되돌리기] → 제자리 · [저장] → 지면 `/news/{slug}?lang=ko|en|es` 같은 순서에 `body-photo` 2장 · `body-photo-credit` "사진: …" · 배너 자리가 차트 단추 아래 그대로 · 첫 사진 right + 본문 사진은 사진 아래(Review Focus 1) · 출처 빈 사진 블록을 시드로 넣은 초안 → 빨강 · [경고 풀기] 뒤에도 발행 막힘 · 발행된 기사에 본문 사진 넣고 [저장] → 고친 판 → [다시 발행](에뮬레이터) → 지면 반영 · ＋ 고르기 줄에 사진이 3장이면 "사진" 꺼짐. 스크린샷 `outputs/news-11-evidence/*.png`.
- [ ] Step 2: `PATH="/opt/homebrew/opt/openjdk@21/bin:$PATH" NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news11-photo-pick.spec.ts` → FAIL.
- [ ] Step 3: 구현 · 문서(원장 세 줄 네 줄 형식 · 번호 메모 "D-164 다음") · `npm run check:docs` · `npm run check:hex`.
- [ ] Step 4: E2E PASS · 회귀: news8-undo-close · news8-history-rewrite · news9-portrait-photo · press3-photo · photo-all-articles · news7-revision-text PASS · `npx vitest run` · 함수 시험 · 규칙 시험 PASS.
- [ ] Step 5: 커밋 · PR 1 올림(배포 대상: 함수 makeBodyPhoto(새) · setPressPhoto · fillPressPhotoOnPublish · onNewsCheck · onNewsRevisionCheck · clearNewsCheckWarnings · rewriteNewsDraft · reapplyNewsTemplate — 정확한 목록은 PR 본문에 `git diff` 로 셈).

---

## PR 2 — 올리는 프로그램 (가지 `feat/news-11-upload`, PR 1 병합 뒤 main 에서)

### Task 6: 출처 정하기 · 폴더 걷기 · id

**Files:**
- Modify: `scripts/ops/news-default-upload.lib.mjs` · `scripts/ops/news-default-upload.mjs`
- Test: `lib/__tests__/ops/newsDefaultUpload.test.ts`

**Interfaces:**
- Produces: `creditFor({ file: string, sourcesTxt: string | null, csvRow: object | null }): { credit: string, from: "file" | "txt" | "csv" } | null` · `listPhotoFolders(tree): { category, keyword, files }[]`(순수 · 걷기는 mjs 가 fs 로 트리를 만들어 넘김) · `photoIdOf(category, keyword, file)` 가 `/`→`~` · `IMAGE_EXT` 에 avif · `planFolder` 가 `badKeyword` 없이 creditFor 결과로 upload/noCredit 를 나눔 · `photoDocFrom` 이 txt/file 출처면 `credit` 칸 · CC 칸 빈 글 · `summarize` 열 = 폴더 | 올릴 것 | 파일 이름 | 출처.txt | csv | 출처 없음 | 건너뜀.
- 끝 번호 떼기 정규식 `/[\s_-]*\d+$/` · `:`→`/` · `사진\s*=\s*` 뒤 글 · 출처.txt 는 BOM · 빈 줄 건너뛴 첫 줄.
- 건너뜀: `.DS_Store` · `*.html` · `*_files` 폴더 · `.` 으로 시작 · `_d` · `_t`.

- [ ] Step 1: 시험 — `creditFor` 넷 순서(파일 > txt > csv > null) · `"BTS-ARIRANG사진 = 빅히트 뮤직:넷플릭스.jpg"` → "빅히트 뮤직/넷플릭스" · `"사진=YoutubeRESCENE 리센느01.png"` → "YoutubeRESCENE 리센느" · Review Focus 4 · 21개 폴더 id 가 지금과 같음(`kpop_chart_a`) · `photoIdOf("kpop","라이징스타2027/유사랑_이즈나","x.jpg") === "kpop_라이징스타2027~유사랑_이즈나_x"` · Review Focus 5 · ts 공용 모듈과 맞대기 시험(있는 것) 유지.
- [ ] Step 2: `npx vitest run lib/__tests__/ops/newsDefaultUpload.test.ts` FAIL.
- [ ] Step 3: 구현.
- [ ] Step 4: PASS · `node scripts/ops/news-default-upload.mjs` 미리 보기(대표 폴더 · 아무것도 안 올림) 표 저장 `outputs/news-11-evidence/upload-preview.txt`.
- [ ] Step 5: 커밋.

### Task 7: 내리기 — 새 id · 본문 사진

**Files:**
- Modify: `scripts/ops/news-default-upload.lib.mjs`(`planTakedown`) · `scripts/ops/news-default-takedown.mjs`
- Test: `lib/__tests__/ops/newsDefaultUpload.test.ts` · `tests/integration/news-default-takedown.test.ts`(새 · 에뮬레이터: --apply 로 새 폴더 사진 올림 → 기사 첫 사진 + 본문 사진으로 씀 → takedown → 기록 · 파일 지워짐 · 첫 사진 바뀜 · 본문 사진 블록 세 판에서 빠짐(같은 폴더 다른 사진 없을 때) / 바뀜(있을 때) · 고친 판도)

**Interfaces:**
- `planTakedown({ photoId, photos, articles, revisions })` 결과에 `articles[i].body?: LocalizedBlocks`(바뀐 때만) · 자리는 기록의 `originalPath` 디렉터리 · 기록 없으면 id 의 가운데 조각에서 `~`→`/`.

- [ ] Step 1: 시험(유닛 · 통합).
- [ ] Step 2: FAIL.
- [ ] Step 3: 구현.
- [ ] Step 4: PASS(`npm run test:integration` 또는 그 파일 실행 방식 — 기존 tests/integration 실행 명령을 따름).
- [ ] Step 5: 커밋 · PR 2 올림 — 본문에 미리 보기 표 · "`--apply` 는 대표 허락 뒤".
