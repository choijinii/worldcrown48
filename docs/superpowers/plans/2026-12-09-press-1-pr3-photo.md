# PRESS-1 PR 3 — 외신 기사 사진 · 고친 판 · 홈 WORLD PRESS 열 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 외신 기사에 폴더 사진 · 직접 넣은 사진을 붙이고(서버가 판단 · 저장), 발행된 기사의 사진 바꾸기는 "고친 판" → [다시 발행]으로 내보내며, 지면 표기 · 출처 줄 · 홈 WORLD PRESS 열을 채운다.

**Architecture:** 판단은 import 없는 순수 모듈 둘(`lib/news/articlePhoto.ts` · `lib/news/articleRevision.ts` — `copy-news.mjs` 가 functions 로 복사)에 두고, 서버는 주입식 core(`pressPhotoCore.ts`) + 얇은 콜러블 · 트리거(`pressPhoto.ts`) + Storage · Firestore 손(`pressPhotoStore.ts`)으로 나눈다. 화면은 콜러블만 부른다.

**Tech Stack:** Next.js 14 · TypeScript · Firebase(Firestore · Storage · Functions v2) · vitest · Playwright(에뮬레이터) · `canvas`(기존 `resizeToJpegs` — 긴 변 1600 · 600 JPEG)

**Spec:** `docs/superpowers/specs/2026-12-07-press-1-pr3-photo-design.md`

## Global Constraints

- 화면 문구는 설계 문서 2절 · 5-3a 의 승인 표 **글자 그대로**. 표에 없는 문구를 만들지 않는다. 키는 `lib/i18n/messages.ts` 3언어 모두.
- 금지 낱말(LANGUAGE.md) 0 · raw hex 0(`npm run check:hex`) · `var(--color-…)` 만.
- `newsCheck` · `onNewsCheck` · `newsProof` 코드는 고치지 않는다(읽기만).
- 옛 기사(`photo` · `sources` · `revisedAt` 없음)의 지면은 그대로.
- 브라우저는 `photo` · `revisedAt` · `news_revisions` · `news_default_photos` 를 쓰지 못한다.
- 사본 크기: 설계의 "작은 사본 640px"은 기존 `resizeToJpegs` 의 **600px** 을 그대로 쓴다(새 줄이기 코드를 만들지 않는다).
- Tailwind · framer-motion 없음. CSS Modules.
- 커밋 꼬리: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

## Review Focus

1. 폴더 문서가 0개(스크립트 실행 전 실서비스) — 초안 열기 · 발행 · 홈이 오류 없이 "사진 없음"으로 간다 → Task 3 시험.
2. 발행된 기사에서 사진을 두 번 연달아 바꾼 뒤 [다시 발행] — 중간에 버려진 직접 넣은 파일은 지워지고 지면이 쓰던 파일은 [다시 발행] 뒤에만 지워진다 → Task 3 시험.
3. csv 의 작가 · 제목에 쉼표 · 따옴표 · 줄바꿈 → Task 6 시험.
4. 같은 사진이 지면과 고친 판 양쪽에 있을 때 [다시 발행] — 파일을 지우지 않는다(같은 `storagePath`) → Task 3 시험.
5. `photo` 가 옛 모양(kind 없음 · isDefault 만)인 기사 → 표기가 깨지지 않는다 → Task 1 시험.

---

### Task 1: 공용 모듈 `articlePhoto` + 사진 칸 넓히기

**Files:** Modify `lib/news/articleDoc.ts`(ArticlePhoto · isValidArticlePhoto) · `lib/news/articleRecord.ts` · `functions/scripts/copy-news.mjs` / Create `lib/news/articlePhoto.ts` / Test `lib/__tests__/news.articlePhoto.test.ts`

**Produces:**
```ts
// articleDoc.ts — ArticlePhoto 에 선택 칸 더함
kind?: "folder" | "upload"; thumbUrl?: string; photoId?: string; keyword?: string; credit?: string; storagePath?: string;
// isValidArticlePhoto: kind === "upload" 면 licenseName "" 허용 + credit 비어 있지 않아야 함. 그 밖은 지금 그대로.
// ArticleDoc 에 revisedAt?: unknown

// articleRecord.ts — ArticleRecord 에 photo?: ArticlePhoto (isValidArticlePhoto 통과할 때만), revisedAtMs: number | null

// articlePhoto.ts (import 는 "./articleDoc" 만)
export interface DefaultPhotoDoc { photoId: string; category: string; keyword: string; file: string; url: string; thumbUrl: string; originalPath: string; author: string; license: string; licenseVersion: string; licenseName: string; licenseUrl: string; sourcePageUrl: string; title: string; source: string }
export const PHOTO_CREDIT_MAX = 200;
export function licenseDisplay(license: string, version: string): { name: string; url: string; needsAuthor: boolean } | null; // by · by-sa · cc0 · pdm 밖 → null
export function defaultPhotoId(category: string, keyword: string, file: string): string; // `${category}_${keyword}_${확장자 뺀 file}`
export function pickDefaultPhoto(a: { category: string; keyword: string; photos: readonly DefaultPhotoDoc[]; avoidUrl?: string | null; rand?: () => number }): DefaultPhotoDoc | null;
export function nextPhotoInFolder(a: { current: ArticlePhoto | null | undefined; category: string; keyword: string; photos: readonly DefaultPhotoDoc[] }): DefaultPhotoDoc | null;
export function canChangePhoto(a: 위와 같음): boolean; // nextPhotoInFolder !== null
export function orderPhotosForPicker(category: string, keyword: string, photos: readonly DefaultPhotoDoc[]): DefaultPhotoDoc[];
export function toArticlePhoto(d: DefaultPhotoDoc): ArticlePhoto; // kind "folder" · isDefault true
export function uploadedArticlePhoto(a: { url: string; thumbUrl: string; credit: string; storagePath: string }): ArticlePhoto; // kind "upload" · isDefault false · author "" · licenseName ""
export function validateCredit(v: unknown): string | null; // trim · 1~200자 아니면 null
export function isUploadedPhoto(p: ArticlePhoto | null | undefined): boolean;
export type PhotoCaption = { note: boolean; credit: null | { kind: "folder"; author: string; authorUrl: string; licenseName: string; licenseUrl: string } | { kind: "upload"; text: string } };
export function photoCaption(p: ArticlePhoto): PhotoCaption;
```
규칙(설계 5-2 · 5-4): 고르기 = 키워드 폴더 → 비면 `default` → null · 후보 ≥ 2 일 때만 `avoidUrl` 뺌 · `rand` 기본 `Math.random`. 다음 사진 = 지금 사진이 폴더 사진(photoId 가 목록에 있음)이면 그 사진의 keyword 폴더에서 photoId 오름차순 다음(끝 → 처음 · 한 장이면 null), 아니면 기사 keyword 폴더(비면 default)의 첫 사진(없으면 null). 고르기 목록 순서 = 기사 keyword 폴더 → `pressKeywordsFor(category)` 순서 → 폴더 안 photoId 순. 표기: `isDefault` → note true. 폴더 사진의 작가가 비면 `author: ""` · `licenseUrl` 자리에 원본 페이지가 가게 `authorUrl: ""` 로 두고 화면이 처리(라이선스 글자 → sourcePageUrl). 옛 모양(kind 없음)은 isDefault 로 folder 취급.

- [ ] 시험 먼저: licenseDisplay 4종 + 밖(`by-nc` → null) · `("by","2.0")` → `{name:"CC BY 2.0", url:"https://creativecommons.org/licenses/by/2.0/", needsAuthor:true}` · cc0 → `"CC0"` · `https://creativecommons.org/publicdomain/zero/1.0/` · pdm → `"Public Domain"` · `https://creativecommons.org/publicdomain/mark/1.0/` / pick 순서 4경우 + avoid(2장 중 1장 피함 · 1장뿐이면 그대로) + 다른 분야 사진 안 고름 / next(끝→처음 · 한 장 null · upload 사진일 때 첫 사진 · 빈 목록 null) / order / validateCredit(`"  a "`→`"a"` · `""`·201자·숫자 → null) / isValidArticlePhoto(옛 모양 통과 · upload 는 credit 없으면 실패) / photoCaption 4경우(폴더 · 작가 없는 cc0 · upload · 옛 모양) / toArticleRecord 가 photo · revisedAtMs 읽음.
- [ ] 실패 확인 `npx vitest run lib/__tests__/news.articlePhoto.test.ts`
- [ ] 구현 · `copy-news.mjs` 목록에 `articlePhoto.ts` · `articleRevision.ts` 더함(Task 2 파일)
- [ ] 통과 확인 + `npx vitest run lib/__tests__/news` · 커밋

### Task 2: 공용 모듈 `articleRevision`

**Files:** Create `lib/news/articleRevision.ts` / Test `lib/__tests__/news.articleRevision.test.ts`

**Produces:**
```ts
export const REVISION_FIELDS = ["photo"] as const;
export type RepublishPlan =
  | { outcome: "not-published" } | { outcome: "nothing" } | { outcome: "blocked" }
  | { outcome: "republish"; patch: Record<string, unknown>; replacedPhoto: ArticlePhoto | null };
export function hasRevision(revision: Record<string, unknown> | null | undefined): boolean; // REVISION_FIELDS 중 하나라도 own 칸
export function republishPlan(article: Record<string, unknown> | null, revision: Record<string, unknown> | null): RepublishPlan;
export function formatRevisedAt(ms: number): string; // KST "2026-12-08 14:30 KST"
```
규칙: status !== "published" → not-published · hasRevision false → nothing · `checkBlocked !== false || proofBlocked !== false` → blocked · 그 밖 → patch = 고친 판에 있는 REVISION_FIELDS 칸(`photo: null` 이면 patch.photo = null — 부르는 쪽이 FieldValue.delete 로 바꾼다) · replacedPhoto = 기사의 옛 photo 가 upload 이고 새 photo 의 storagePath 와 다를 때만 그 옛 photo.

- [ ] 시험(5경우 + 같은 storagePath 면 replacedPhoto null + formatRevisedAt(`Date.UTC(2026,11,8,5,30)`) === `"2026-12-08 14:30 KST"`) → 실패 → 구현 → 통과 → 커밋

### Task 3: 서버 판단 `pressPhotoCore` (주입식)

**Files:** Create `functions/src/core/pressPhotoCore.ts` / Modify `functions/src/core/pressDeskCore.ts`(다시 쓰기가 사진 넘김) / Test `functions/src/__tests__/pressPhotoCore.test.ts` · `functions/src/__tests__/pressDeskCore.test.ts`

**Produces:**
```ts
export class PressPhotoError extends Error { constructor(readonly code: "not-found" | "not-press" | "bad-request" | "photo-credit-required" | "bad-upload" | "not-published") }
export interface PressPhotoDeps {
  getArticle(slug: string): Promise<Record<string, unknown> | null>;
  getRevision(slug: string): Promise<Record<string, unknown> | null>;
  listPhotos(category: string): Promise<DefaultPhotoDoc[]>;
  /** 같은 분야에서 가장 최근에 발행된 외신 기사의 photo.url (자기 자신 제외) */
  lastPublishedPhotoUrl(category: string, exceptSlug: string): Promise<string | null>;
  setArticlePhoto(slug: string, photo: ArticlePhoto | null): Promise<void>;
  setRevisionPhoto(slug: string, photo: ArticlePhoto | null): Promise<void>;
  /** 임시 파일을 읽어 news-photos/articles/{slug}/ 에 사본 둘을 두고 임시 파일을 지운다. 그림이 아니거나 10MB 초과 → PressPhotoError("bad-upload") */
  importUpload(uid: string, slug: string, uploadPath: string): Promise<{ url: string; thumbUrl: string; storagePath: string }>;
  deleteUploadFiles(storagePath: string): Promise<void>;
  /** 트랜잭션: plan 을 다시 계산해 적용. 돌려주는 값 = 적용된 plan + revisedAtMs */
  applyRepublish(slug: string): Promise<{ plan: RepublishPlan; revisedAtMs?: number }>;
  rand?: () => number;
}
export type PhotoAction = "ensure" | "next" | "pick" | "upload";
export interface PhotoView { photo: ArticlePhoto | null; canChange: boolean; pending: boolean }
export async function setPressPhotoCore(uid: string, req: { slug: unknown; action: unknown; photoId?: unknown; uploadPath?: unknown; credit?: unknown }, deps: PressPhotoDeps): Promise<PhotoView>;
export async function listPressPhotosCore(slug: unknown, deps): Promise<{ photos: { photoId: string; keyword: string; thumbUrl: string; author: string; licenseName: string }[]; currentPhotoId: string | null }>;
export async function getRevisionCore(slug: unknown, deps): Promise<PhotoView>; // 편집기가 열 때 — 지금 보일 사진(고친 판 우선)
export async function republishCore(slug: unknown, deps): Promise<{ outcome: "republished" | "nothing" | "blocked"; revisedAtMs?: number }>; // not-published → PressPhotoError
export async function fillOnPublishCore(slug: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, deps): Promise<boolean>; // 채웠으면 true
export function uploadTempPrefix(uid: string): string; // `news-photos/uploads/${uid}/`
// pressDeskCore: RewriteDeps 에 copyPhoto(fromSlug: string, toSlug: string): Promise<void> — created 일 때 archive 앞에 부른다
```
규칙: slug 는 `/` 없는 비어 있지 않은 글자 · 기사는 `origin === "cron_press"` + 유효한 category 아니면 not-press · "지금 사진" = 발행된 기사면 고친 판에 photo 칸이 있으면 그것, 없으면 기사 것 · 쓰는 곳 = published → setRevisionPhoto, 그 밖 → setArticlePhoto · ensure 는 status "draft" 이고 사진 없을 때만 고른다(그 밖은 그대로 돌려줌 · 못 고르면 photo null) · pick 은 그 분야 목록에 없는 photoId → bad-request · upload: credit 검사 **먼저**(실패 → photo-credit-required · importUpload 부르지 않음) → uploadPath 가 `uploadTempPrefix(uid)` 로 시작하지 않거나 `..` 포함 → bad-upload · 바꾼 뒤 지우기: 밀려난 "지금 사진"이 upload 이고, (초안이면 언제나 / 발행이면 그것이 **고친 판에만** 있던 사진일 때) deleteUploadFiles · republishCore: applyRepublish 뒤 plan.replacedPhoto 가 있으면 deleteUploadFiles · fillOnPublishCore: before.status !== "published" && after.status === "published" && 외신 && after.photo 없음일 때만.

- [ ] 시험(가짜 deps · 호출 기록): Review Focus 1 · 2 · 4 + 위 규칙마다 한 경우 + 다시 쓰기 created → copyPhoto(old,new) 불림 · skipped/limit → 안 불림
- [ ] 실패 확인 `cd functions && npm test -- pressPhotoCore pressDeskCore`
- [ ] 구현 → 통과 → 커밋

### Task 4: 서버 잇기 — 콜러블 · 트리거 · 저장 손

**Files:** Create `functions/src/pressPhoto.ts` · `functions/src/core/pressPhotoStore.ts` / Modify `functions/src/pressDesk.ts`(copyPhoto) · `functions/src/index.ts`

**Produces:** 콜러블 `listPressPhotos` · `setPressPhoto` · `getArticleRevision` · `republishArticle`(모두 `requireAdmin` · `{secrets:["ADMIN_UID"], cors: ALLOWED_ORIGINS}` · setPressPhoto 는 `memory:"1GiB", timeoutSeconds:60`) · 트리거 `fillPressPhotoOnPublish`(`onDocumentUpdated("news/{slug}")`). 오류 = `HttpsError` + `details.code`(not-found → "not-found" · photo-credit-required/bad-request/bad-upload → "invalid-argument" · not-press/not-published → "failed-precondition").
- `pressPhotoStore.makePressPhotoDeps()`: `news_default_photos` where category · `news_revisions/{slug}` · lastPublishedPhotoUrl = `news` where status==published · origin==cron_press · orderBy publishedAt desc limit 5 → 같은 분야 첫 건(Task 5 색인) · importUpload = bucket.file(uploadPath) 메타 contentType `image/*` · size ≤ 10MB 확인 → download → `resizeToJpegs` → `news-photos/articles/{slug}/{Date.now()}.jpg` · `_600.jpg`(`thumbPathOf`) 저장(`publicStorageUrl` · 엔트리 그림과 같은 캐시 머리글 · 에뮬레이터 ORIGIN) → 임시 삭제 · `ImportError` → bad-upload · deleteUploadFiles = 두 파일 `ignoreNotFound` · applyRepublish = 트랜잭션(기사 + 고친 판 읽기 → `republishPlan` → republish 면 patch(null → `FieldValue.delete()`) + `revisedAt: FieldValue.serverTimestamp()` update · 고친 판 delete) 뒤 기사 다시 읽어 revisedAtMs.
- [ ] 구현 → `cd functions && npm run build`(tsc 통과) → 전체 `npm test` → 커밋

### Task 5: 규칙 · 색인

**Files:** Modify `firestore.rules` · `storage.rules` · `firestore.indexes.json` / Test `tests/rules/press-photo.rules.test.ts` · `tests/rules/storage-rules.test.ts`

- `newsServerOnlyKeys()` 에 `'photo'`, `'revisedAt'` · `match /news_default_photos/{id} { allow read, write: if false; }` · `match /news_revisions/{slug} { allow read: if isNewsAdmin(); allow write: if false; }`
- storage: `news-default/{allPaths=**}` read true · write false / `news-photos/uploads/{uid}/{file}` = entry-images drafts 와 같은 조건(isOwnerWriter · ≤10MB · image/*) · read true / `news-photos/articles/{slug}/{file}` read true · write false
- 색인: `news` status ASC · origin ASC · publishedAt DESC
- [ ] 시험 먼저(관리자가 `photo` · `revisedAt` update → 거절 · 제목만 update → 허용(기존 photo 있는 문서) · 관리자 create 에 photo → 거절 · news_revisions 관리자 읽기 허용 · 비관리자 거절 · 쓰기 거절 · news_default_photos 읽기 거절 · Storage 세 자리) → `npm run test:rules` 실패 → 구현 → 통과 → 커밋

### Task 6: 올리기 · 내리기 스크립트

**Files:** Create `scripts/ops/news-default-upload.lib.mjs` · `scripts/ops/news-default-upload.mjs` · `scripts/ops/news-default-takedown.mjs` / Test `lib/__tests__/ops.newsDefaultUpload.test.ts`(기존 `news-0a-test-drafts.lib.mjs` 시험 자리 · 방식을 따른다) / Modify `.gitignore`(`outputs/news-default-candidates/` 가 무시되는지 `git check-ignore` 로 확인 · 아니면 한 줄)

**Produces (lib):**
```js
export function parseCsv(text)            // BOM 제거 · 큰따옴표 · "" · 칸 안 쉼표 · 줄바꿈 → [{file,title,creator,license,license_version,source,landing_url,query}]
export function planFolder({ category, keyword, rows, files, allowedKeywords }) // → { upload: [{file,row}], skippedNoFile: n, noCsvRow: [file], badLicense: [file], badKeyword: boolean }
export function photoDocFrom({ category, keyword, row, url, thumbUrl, originalPath }) // → DefaultPhotoDoc 모양(licenseName · licenseUrl 포함)
export function summarize(plans)          // 표 글자
```
- 라이선스 · 키워드 목록 · photoId 규칙은 Task 1 과 **같은 값**(mjs 는 ts 를 못 읽으므로 lib 에 같은 상수를 두고, 시험에서 `PRESS_PHOTO_KEYWORDS` · `licenseDisplay` · `defaultPhotoId` 와 같은지 맞대 본다).
- 본 스크립트: `--dir`(기본 `/Users/…` 아님 — 인자 필수 또는 `outputs/news-default-candidates`) · 기본 dry-run · `--apply` · 그림 파일 = jpg · jpeg · png · webp · `.DS_Store` · `_sources.csv` 제외. apply: 원본 → `news-default/{c}/{k}/{file}` · 사본 `…/_d/{id}.jpg` · `…/_t/{id}.jpg`(functions 의 `canvas` 를 `createRequire` 로 빌려 `fitLongEdge` 와 같은 1600 · 600 · 품질 0.85) · 문서 set(merge 아님). Firestore 에만 있는 사진은 목록으로 보고. 인증 = 기존 ops 스크립트 방식.
- 내리기: `{photoId}` · 기본 dry-run · apply: 문서 + 파일 셋 삭제 → `news` where `photo.photoId ==` 와 `news_revisions` where `photo.photoId ==` 를 찾아 같은 고르기 규칙(그 사진을 뺀 목록)으로 바꾸거나 비움 · `revisedAt` 안 적음.
- [ ] 시험(Review Focus 3 + plan 5갈래 + 상수 맞대기 + photoDocFrom) → 실패 → 구현 → 통과 → 실제 후보 폴더로 **dry-run 만** 돌려 표 확인(213장 근처 · 보고 목록) → 커밋

### Task 7: 문구 · 기사 지면

**Files:** Modify `lib/i18n/messages.ts` · `components/news/ArticleView.tsx` · `components/news/news.module.css` · `app/news/[slug]/page.tsx` / Test `lib/__tests__/i18n.pressPhoto.test.ts`

키(3언어 · 설계 표 글자 그대로): `news.article.photoNote` · `news.article.sources`("출처/Sources/Fuentes") · `news.article.photoCredit`("사진: {credit}" / "Photo: {credit}" / "Foto: {credit}" — 화면은 "사진:" 머리와 링크 조각을 따로 그리므로 머리만 쓰는 `news.article.photoLabel` = "사진:" / "Photo:" / "Foto:" 로 둔다) · `news.article.revisedAt`("고친 시각 {time}" / "Updated {time}" / "Actualizado {time}") · `newsdesk.photo.choose` · `newsdesk.photo.change` · `newsdesk.photo.upload` · `newsdesk.photo.creditLabel` · `newsdesk.photo.creditRequired` · `newsdesk.republish`.
- 지면: 서명 줄 아래 · 본문 위 `<figure data-testid="article-photo">` `<img src=photo.url alt={view.title}>`(폭 100% · 높이 자동) + `<figcaption>` 오른쪽 정렬 작은 글씨: note(`data-testid="photo-note"`) · 표기(`data-testid="photo-credit"`): "사진: " + 작가 링크(sourcePageUrl) + " · " + 라이선스 링크(licenseUrl) / 작가 없으면 "사진: " + 라이선스 링크(sourcePageUrl || licenseUrl) / upload 면 "사진: {text}". 링크 `target="_blank" rel="noopener nofollow"`.
- 서명 줄: `revisedAtMs` 있으면 `<span data-testid="revised-at">`.
- 본문 뒤 · `<AiReport>` 앞: `sources.length > 0` 이면 `<section data-testid="article-sources">` 머리글 + 줄마다 "{outlet} · " + 제목 링크.
- metadata: `photo` 있으면 `openGraph.images: [photo.url]`.
- [ ] 키 시험(3언어 값 글자 그대로 맞대기) → 실패 → 구현 → 통과 · `npm run check:hex` · `npx tsc --noEmit` → 커밋 (지면 그리기는 Task 10 E2E 가 본다)

### Task 8: 뉴스데스크 사진 칸 · [다시 발행]

**Files:** Modify `lib/news/newsClient.ts` · `components/admin/newsdesk/ArticleEditor.tsx` · `newsdesk.module.css` / Create `components/admin/newsdesk/PressPhotoBox.tsx`

- newsClient: `listPressPhotos(slug)` · `setPressPhoto(slug, action, extra?)` · `getArticleRevision(slug)` · `republishArticle(slug)` · `uploadPressPhotoTemp(file: File): Promise<string>`(Storage `news-photos/uploads/{uid}/{Date.now()}-{안전한 이름}` 에 올리고 경로를 돌려줌 — 엔트리 그림 올리기의 기존 클라이언트 코드 방식).
- `PressPhotoBox({ slug, status, busy, onError })`: 외신 기사에서만 ArticleEditor 가 그린다. 열릴 때 draft → `setPressPhoto(ensure)` · 그 밖 → `getArticleRevision`. testid: `press-photo-box` · `press-photo-thumb` · `press-photo-credit` · `press-photo-choose` · `press-photo-change`(canChange false 면 disabled) · `press-photo-upload` · `press-photo-credit-input` · `press-photo-credit-error` · `press-photo-file`(숨긴 input) · 고르기 창 `press-photo-picker` · 그림 단추 `press-photo-pick-{photoId}` · [다시 발행] `republish-article`(status published 일 때만 그림 · pending false 면 disabled).
- 고르기 창: 기존 뉴스데스크/관리자 창 부품 · 닫기 문구가 있으면 그것, 없으면 ✕ 아이콘 단추에 기존 닫기 aria 문구를 쓴다(새 문구 금지 — `messages.ts` 에서 close 계열 키를 찾아 쓴다).
- republish `blocked` · 오류 → 기존 편집기 오류 표시 길(`onError`)로 코드만.
- [ ] 구현 → `npx tsc --noEmit` · `npm run lint` → 커밋 (동작은 Task 10 E2E)

### Task 9: 홈 WORLD PRESS 열

**Files:** Modify `lib/pitch/worldPress.ts` / Test `lib/__tests__/pitch.worldPress.test.ts`

**Produces:** `export function selectWorldPress(rows: readonly { id: string; data: Record<string, unknown> }[], cat: string | null): HomeArticle[]` (순수 — cat 은 `sameCategory` · 최신 3장 · thumb = `photo.thumbUrl ?? photo.url ?? null` · isPress true) + `loadWorldPress(cat)` = `news` where status==published · origin==cron_press · orderBy publishedAt desc · limit 30 → select · 실패 → `[]`.
- [ ] 시험(탭 거름 대소문자 · 전체 · 3장 자름 · 사진 없는 기사 thumb null · 옛 모양 photo) → 실패 → 구현 → 통과 → 커밋

### Task 10: E2E (에뮬레이터)

**Files:** Create `e2e/emulator/press3-photo.spec.ts`

설계 6절 E2E ①~⑩. 폴더 사진 문서는 시험이 `news_default_photos` 에 심고 그림 주소는 Storage 에뮬레이터에 올린 fixture(`e2e/fixtures/entry-images/01.jpg` 등). 외신 초안 · 발행 기사는 `press2a` · `press2-desk-screen` 의 seed 모양(checkBlocked false · proofBlocked false 포함). 캡처 = `test-results-emulator/press3-photo/` (지면 KO · EN · ES · 편집기 · 고르기 창 · 홈 1440 · 768 · 390).
- [ ] 작성 → `bash scripts/e2e-emulator.sh e2e/emulator/press3-photo.spec.ts`(기존 스크립트의 인자 방식을 읽고 맞춘다) → 실패는 systematic-debugging → 통과 · 이웃 `press2*` · `pitch2-home` 스펙도 다시 통과 → 커밋

### Task 11: 문서 · 마무리

- 원장 초안(네 줄 × 3 — 설계 5-8 + 고친 판) · `CLAUDE.md` 개정 줄 · `LANGUAGE.md` 낱말(고친 판 · 다시 발행 · 기본 그림) — 번호는 `origin/main` 원장 끝을 확인.
- 설계 문서의 640 → 600 한 줄 고침.
- `npm test` · `cd functions && npm test` · `npm run test:rules` · `npx tsc --noEmit` · `npm run typecheck:e2e` · `npm run lint` · `npm run check:hex` · `npm run check:docs` 전부 → verification-before-completion → 브랜치 이름 `feat/press-1-pr3-photo` 로 push → PR(설명 4블록 · 배너 자리 실측 한 줄 · 사전 점검 표 · 캡처).
