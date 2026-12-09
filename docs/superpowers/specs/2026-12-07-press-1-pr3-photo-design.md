# PRESS-1 PR 3 — 외신 기사 사진 · 기사 지면 표기 · 홈 WORLD PRESS 열 (설계)

- 날짜: 2026-12-07 · 창: A줄 press-photo
- 근거: 지시서 `PROMPT_ClaudeCode_PRESS-1_외신개편_TIO기사_v1.0_2026-11-26.md` 3-4 · 3-10 · 3-11, `…PR2·3_외신다듬기·뉴스데스크_v1.0_2026-11-27.md` "PR 3" 절, 대표 결정 2026-12-01~02 · 2026-12-07(이 문서 2절). 결정이 지시서보다 우선한다.

## 1. 왜

외신 기사에 사진이 없다. 대표가 추린 사진 폴더(213장 · 상업 이용이 허락된 것만)에서 사진을 꺼내 기사에 붙이고, 지면에 작가 · 라이선스 · 원본 링크를 적는다. 홈 WORLD PRESS 열은 지금 언제나 비어 있다 — 발행된 외신 기사로 채운다.

뉴스데스크 편집기는 곧 "기사 지면 모양의 문서 편집기"로 바뀐다(뉴스데스크 개편 2). 그래서 **사진을 고르고 · 바꾸고 · 직접 넣고 · 채우는 판단과 저장은 모두 서버(콜러블)와 공용 모듈**에 두고, 이번 편집기 화면은 그것을 부르는 얇은 칸만 만든다. 새 편집기는 같은 콜러블을 그대로 부른다.

## 2. 대표 결정 (다시 묻지 않는다)

1. 플리커 키 · 플리커 사진 주소 칸은 만들지 않는다(2026-12-01~02).
2. 사진은 `outputs/news-default-candidates/{kpop,creator}/{키워드}/` 에서 꺼낸다. 지금 213장 = 대표가 추린 것. 폴더마다 `_sources.csv`.
3. 폴더 사진은 모두 "기본 그림"이다 → 지면에 안내 글 + 사진 표기(작가 · 라이선스 · 원본 링크).
4. 사진은 자르거나 고치지 않는다.
5. 사진마다 작가 · 라이선스 · 원본 주소를 Firestore에 한 장당 한 문서로 적는다.
6. 초안을 열면 서버가 미리 고르고, 사진 없이 발행되면 서버가 채운다. 같은 분야에서 바로 앞에 발행된 기사의 그림은 피한다.
7. 사진 칸은 세 가지를 한다(2026-12-07):
   - **사진 고르기** — 그 분야 폴더 사진을 작은 그림 목록으로 보고 하나 고른다.
   - **사진 바꾸기** — 같은 키워드 폴더의 다른 사진.
   - **사진 직접 넣기** — 대표가 파일을 올린다. 우리 Storage에 복사본. 이미지 원칙(원장 D-77 — 제지 · 경고가 오면 내림)을 따른다. **출처 한 줄을 적어야만 넣어진다.** 지면에는 폴더 사진과 같은 자리에 출처를 표기한다.
8. 올리기 스크립트는 만들기만 한다. 실행은 대표 허락 뒤.
9. HOT · LATEST 열에는 외신이 나오지 않는다(이미 PR 2a에서 끝남 — 건드리지 않는다).
10. 승인된 새 문구(2026-12-07):

| 자리 | 한국어 | English | Español |
|---|---|---|---|
| 단추 | 사진 고르기 | Choose photo | Elegir foto |
| 단추 | 사진 바꾸기 | Change photo | Cambiar foto |
| 단추 | 사진 직접 넣기 | Upload photo | Subir foto |
| 출처 칸 이름 | 사진 출처 (작가 · 사이트) | Photo credit (creator · site) | Crédito de la foto (autor · sitio) |
| 출처가 비었을 때 | 사진 출처를 적어 주세요. | Please add a photo credit. | Añade el crédito de la foto. |

이미 승인된 문구(원래 지시서 §5 · 대표 2026-11-23 · 11-26 — 지시서는 저장소 밖 `outputs/prompts/` 에 있어 여기 글자 그대로 옮긴다):

| 자리 | 한국어 | English | Español |
|---|---|---|---|
| 기본 그림 아래 글 | 이해를 돕기 위한 이미지이며, 기사와 직접 관련이 없을 수 있습니다. | Illustrative image. It may not be directly related to this article. | Imagen ilustrativa. Puede no estar directamente relacionada con este artículo. |
| 출처 줄 머리글 | 출처 | Sources | Fuentes |
| 사진 아래 표기 | 사진: {작가} · {라이선스} | Photo: {작가} · {라이선스} | Foto: {작가} · {라이선스} |

## 3. 목표 · 하지 않을 것 · 실패로 보는 것

**목표**
- 외신 기사(초안 · 발행)에 사진 한 장이 붙고, 지면 · 홈 카드 · 공유 미리보기(og:image)에 보인다.
- 지면 사진 아래 표기, 본문 뒤 "출처" 줄.
- 홈 WORLD PRESS 열 = 발행된 외신 기사 최신 3장 · 분야 탭으로 거름.
- 올리기 스크립트(실행 안 함).
- 원장에 옮길 결정 네 줄 초안.

**하지 않을 것**
- 모든 기사의 새 지면 틀 · 설정창 · 노랑 단추 · 사설 대화창 · 발행 전 검사 코드(`newsCheck` · `onNewsCheck` — B줄이 고치는 중이라 손대지 않는다).
- 외신이 아닌 기사(개막 · 결과 · 주간)의 사진. 사진 콜러블은 이번에 외신 기사(분야 칸이 있는 `cron_press`)만 받는다.
- 이미 승인됐던 [사진 빼기] · "플리커 사진 주소" · "사진 거절 안내" · "사진 칸이 비었을 때" 문구 — 쓰지 않는다(칸 자체가 없어짐).
- 플리커 · 바깥 검색 호출.
- 홈 화면 배치 바꾸기 · 배너 자리 바꾸기.
- 올리기 스크립트 실제 실행 · 실서비스 배포.

**실패로 보는 것**
- 옛 기사(사진 · 출처 없음)의 지면이 지금과 달라짐.
- 출처 없는 직접 넣은 사진이 저장됨.
- 화면(브라우저)이 사진 칸을 직접 고쳐 씀(서버만 쓴다).
- 폴더 문서가 하나도 없는 상태(스크립트 실행 전 실서비스)에서 초안 열기 · 발행이 막히거나 오류가 남.
- 승인 표에 없는 새 문구가 화면에 생김.

## 4. 만드는 방법 — 견준 것

| | 방법 | 좋은 점 | 나쁜 점 |
|---|---|---|---|
| A (고름) | 사진 기록 = Firestore `news_default_photos` · 고르기/바꾸기/직접 넣기/채우기 = 콜러블 + 순수 공용 모듈 · 발행 때 그물 = Firestore 트리거 | 새 편집기가 콜러블만 부르면 됨 · 판단을 시험하기 쉬움 · 화면이 얇음 | 콜러블 2개 · 트리거 1개 · 규칙 · 색인 배포가 필요 |
| B | 화면이 Firestore · Storage를 직접 읽고 `photo` 칸을 직접 씀 | 서버 코드 적음 | 대표 결정("판단과 저장은 서버")과 어긋남 · 새 편집기에서 다시 만들어야 함 |
| C | 사진 기록을 Storage 메타데이터에만 둠 | 창고 하나 | 폴더별 목록 · "바로 앞 기사 그림 피하기" · 다른 사진 고르기가 느리고 복잡 |

A로 간다(대표가 서버 · 공용 모듈을 지정 · 2절 5 · 7).

## 5. 설계

### 5-1. 자료

**Firestore `news_default_photos/{photoId}`** — 폴더 사진 한 장 = 문서 하나. `photoId` = `{분야}_{키워드}_{파일 이름에서 확장자 뺀 것}`(다시 올려도 같은 id → 겹치지 않음).

```
category        "kpop" | "creator" | …        (기사 분야 칸과 같은 소문자 id)
keyword         "concert" …                    (PRESS_PHOTO_KEYWORDS 의 값)
file            "flickr_3a349a10.jpg"
url             지면용 주소(긴 변 1600px 이하 사본 — 5-5)
thumbUrl        목록 · 홈 카드용 주소(긴 변 640px 이하 사본)
originalPath    Storage 원본 자리
author          csv creator ("" 가능)
license         "by" | "by-sa" | "cc0" | "pdm"
licenseVersion  "2.0" …
licenseName     "CC BY 2.0" · "CC BY-SA 4.0" · "CC0" · "Public Domain"
licenseUrl      라이선스 설명 주소
sourcePageUrl   csv landing_url
title · source  csv 그대로(기록용)
uploadedAt      서버 시각
```
규칙: 브라우저 읽기 · 쓰기 모두 불가(콜러블과 스크립트만 — admin SDK).

**기사 문서 `news/{slug}.photo`** (`ArticlePhoto` 를 넓힌다 — 옛 모양도 그대로 통과)

```
url · author · licenseName · licenseUrl · sourcePageUrl · isDefault   (지금 있는 칸)
kind       "folder" | "upload"               (새 칸 · 없으면 isDefault 로 읽는다)
thumbUrl   작은 사본 주소(없으면 url)
photoId    폴더 사진일 때 그 문서 id · keyword 도 함께 (바꾸기가 "같은 폴더"를 알도록)
credit     직접 넣은 사진의 출처 한 줄(kind "upload" 일 때 꼭 있음)
```
- 폴더 사진 = `isDefault: true`. 직접 넣은 사진 = `isDefault: false` · `licenseName` 빈 글자 허용(검사 함수를 kind 에 맞춰 고친다).
- `photo` 는 **서버만 쓰는 칸**으로 규칙에 더한다(`newsServerOnlyKeys`). 화면의 저장은 `photo` 를 건드리지 않는다.
- 발행된 기사의 `photo` 는 폴더가 나중에 바뀌어도 그대로다(주소와 표기를 기사에 복사해 둠).

**Storage**
- `news-default/{분야}/{키워드}/{파일}` 원본 · `news-default/{분야}/{키워드}/_d/{파일}` 지면용 · `…/_t/{파일}` 작은 사본 — 읽기 공개 · 쓰기 불가(스크립트 = admin SDK).
- `news-photos/uploads/{uid}/{파일}` 직접 넣기 임시 자리 — 관리자만 쓰기(엔트리 그림 초안 자리와 같은 규칙 · image/* · 10MB 이하) · 읽기 공개.
- `news-photos/articles/{slug}/{파일}` 직접 넣은 사진의 복사본 — 읽기 공개 · 쓰기 불가(콜러블만).

### 5-2. 공용 모듈 (순수 함수 · 화면과 서버가 같이 읽는다)

`lib/news/articlePhoto.ts` (functions 로는 기존 `copy-news.mjs` 가 복사)
- `licenseDisplay(license, version)` → `{ name, url, needsAuthor }` — by · by-sa · cc0 · pdm.
- `pickDefaultPhoto({ category, keyword, photos, avoidUrl, rand })` → 사진 또는 null. 순서: 키워드 폴더 → 비었으면 같은 분야 `default` → 그것도 비었으면 null(사진 없는 기사 — TIOZ 로고 단계는 없다 · 대표 2026-12-08). 후보가 둘 이상이면 `avoidUrl`(같은 분야에서 바로 앞에 발행된 기사의 그림)을 뺀다.
- `nextPhotoInFolder({ current, photos })` → 지금 사진과 **같은 분야 · 같은 키워드 폴더**의 다음 사진(id 순서 · 끝이면 처음으로). 폴더에 한 장뿐이면 null.
- `toArticlePhoto(defaultPhotoDoc)` · `uploadArticlePhoto({ url, thumbUrl, credit })` → `ArticlePhoto`.
- `validateCredit(text)` → 다듬은 글자 또는 오류(빈 글자 · 200자 넘음).
- `photoCaption(photo)` → 지면이 그릴 것: `{ showIllustrativeNote, creditParts }` (5-4).

### 5-3. 서버

`functions/src/core/pressPhotoCore.ts`(주입식 deps · 판단) + `functions/src/pressPhoto.ts`(콜러블 · 트리거). 모두 `requireAdmin`.

**콜러블 `listPressPhotos({ slug })`** → `{ photos: [{ photoId, keyword, thumbUrl, author, licenseName }], currentPhotoId }`
- 그 기사 분야의 폴더 사진 전부. 순서 = 기사의 `photoKeyword` 폴더 먼저 → 나머지 키워드(목록 순서) → 폴더 안은 id 순서.

**콜러블 `setPressPhoto({ slug, action, photoId?, uploadPath?, credit? })`** → `{ photo | null, canChange }`
- `action: "ensure"` — 사진이 없을 때만 `pickDefaultPhoto` 로 골라 적는다(있으면 그대로 돌려줌). 초안을 열 때 화면이 부른다. **초안에만**(발행된 옛 기사는 저절로 바뀌지 않는다).
- `action: "next"` — `nextPhotoInFolder`. 지금 사진이 폴더 사진이 아니면(직접 넣은 사진 · 없음) 기사의 `photoKeyword` 폴더(비었으면 `default`)의 첫 사진.
- `action: "pick"` — `photoId` 가 그 기사 분야의 사진이면 그것으로.
- `action: "upload"` — `validateCredit` 통과 → `uploadPath` 가 **부른 사람의** 임시 자리인지 · 그림 파일인지 · 10MB 이하인지 확인 → `news-photos/articles/{slug}/` 로 복사(지면용 · 작은 사본 만들기 5-5) → 임시 파일 지움 → `kind: "upload"` 로 적는다. 출처가 비면 `invalid-argument` + `details.code = "photo-credit-required"`, 저장 0.
- 사진을 바꿔 적을 때 **옛 사진이 직접 넣은 사진이면 그 Storage 파일을 지운다**(발행된 기사는 [다시 발행]으로 새 사진이 지면에 나간 뒤에 — 그 전에는 지면이 옛 파일을 쓰고 있다. 고친 판 안에서 직접 넣은 사진을 또 바꾸면, 지면이 쓰지 않는 그 파일은 바로 지운다)(D-77 — 내려 달라는 요청이 오면 다른 사진으로 바꾸는 것이 곧 내리기다. 기사 전체를 내리는 길은 기존 [내리기]).
- 초안 · 발행된 기사 모두에서 next · pick · upload 가능(지시서 §8-3 "발행된 기사에서 사진 바꾸기"). **발행된 기사에서는 기사 문서가 아니라 고친 판에 적는다(5-3a).**
- `canChange` = 지금 사진의 폴더에 다른 사진이 있는가(화면이 [사진 바꾸기]를 끄는 데 쓴다).
- 외신 기사가 아니면 `failed-precondition` (`not-press`).

**트리거 `fillPressPhotoOnPublish`** (Firestore `news/{slug}` 고쳐 쓰기)
- 상태가 `published` 로 **바뀌는 순간** · 외신 기사 · `photo` 없음 → `ensure` 와 같은 판단으로 기사 문서에 바로 채운다(처음 발행이라 고친 판이 아니다). 그 밖에는 아무것도 하지 않는다(다시 불려도 안전).
- 화면을 거치지 않은 발행에도 사진이 들어가게 하는 그물이다. 폴더 문서가 없으면 조용히 끝낸다.

**[다시 쓰기] · [버리기]와 사진** — [다시 쓰기]로 새 초안이 생기면 옛 초안의 `photo` 를 새 초안에 그대로 넘긴다(대표가 고르거나 직접 넣은 사진이 사라지지 않게 · `rewritePressDraftCore`). 이때 직접 넣은 사진 파일은 지우지 않는다(새 초안이 쓰고 있음). [버리기] · [내리기]로 보관된 기사의 사진 파일은 그대로 둔다(다시 발행할 수 있으므로).

**폴더 사진을 내려 달라는 요청이 왔을 때** — `scripts/ops/news-default-takedown.mjs {photoId}`(기본 미리 보기 · `--apply`): 그 사진의 `news_default_photos` 문서와 Storage 파일 셋을 지우고, 그 사진을 쓰는 기사(`photo.photoId` 로 찾음 · 초안 · 발행 · 보관 모두)의 사진을 같은 고르기 규칙으로 다른 사진으로 바꾼다(없으면 `photo` 를 비움). 화면은 만들지 않는다(요청이 오면 A줄이 돌린다 · 새 문구 없음). 판단은 `pressPhotoCore` 를 같이 쓴다.

`functions/src/index.ts` 에 내보내기 4개(5-3a 의 `republishArticle` 포함).

### 5-3a. 고친 판 · [다시 발행] (대표 결정 2026-12-08 · 승인 2026-12-09)

발행된 기사를 고치면 "고친 판"으로 따로 저장하고 지면에는 옛 판을 그대로 둔다. 빨강 0 · 노랑 처리 끝이면 [다시 발행]으로 바뀐 판이 나가고, 지면에 고친 시각 한 줄을 붙인다.

- **자리**: Firestore `news_revisions/{slug}` — 관리자만 읽기 · 쓰기는 서버만(규칙). 기사 문서 안에 두지 않는 까닭 = 발행된 기사 문서는 누구나 읽는다.
  ```
  slug
  photo        ArticlePhoto | null     (null = 사진을 비움 — 내리기 스크립트가 쓴다)
  updatedAt    서버 시각
  (뉴스데스크 개편 2 · NEWS-4 에서 title · subhead · body 를 같은 문서에 얹는다 — 이번에는 쓰지 않는다)
  ```
  칸이 문서에 **있으면** 그 칸이 고쳐진 것이다(없는 칸은 지면 그대로).
- **이번 PR 의 범위**: 고친 판에 실리는 것은 `photo` 뿐이다. 발행된 기사의 글(제목 · 부제 · 본문) 고치기는 지금처럼 바로 저장된다 — 글을 고친 판으로 돌리려면 발행 전 검사 코드(`onNewsCheck` · B줄이 고치는 중)를 건드려야 해서 NEWS-4 로 넘긴다. 저장 자리와 콜러블은 글도 그대로 실을 수 있는 모양으로 만든다(칸 목록 상수 `REVISION_FIELDS = ["photo"]` 한 곳 — 뒤에 칸을 더하면 된다).
- **`setPressPhoto`**: 기사 상태가 `published` 면 `news_revisions/{slug}.photo` 에 적고 기사 문서는 건드리지 않는다. 초안 · 보관이면 기사 문서에 바로 적는다. 돌려주는 값에 `{ photo, canChange, pending }` — `pending` = 고친 판이 있는가. `next` 의 "지금 사진" · `listPressPhotos` 의 `currentPhotoId` 는 고친 판이 있으면 고친 판의 사진이다. `ensure` 는 초안에만(그대로).
- **콜러블 `getArticleRevision({ slug })`** → `{ revision | null }` — 편집기가 열 때 읽는다(화면이 Firestore 를 직접 읽어도 되지만 새 편집기가 한 길로 쓰게 콜러블로).
- **콜러블 `republishArticle({ slug })`** → `{ outcome: "republished" | "nothing" | "blocked", revisedAtMs? }`
  - 발행된 기사가 아니면 `failed-precondition`. 고친 판이 없으면 `nothing`.
  - 기사 문서의 `checkBlocked` · `proofBlocked` 가 둘 다 false 가 아니면 `blocked`(빨강 0 · 노랑 처리 끝 — `firestore.rules` 의 `newsPublishPassed()` 와 같은 조건. 검사 코드는 읽기만 한다).
  - 통과면 한 번의 트랜잭션으로: 고친 판의 칸(`REVISION_FIELDS`)을 기사 문서에 옮기고 · `revisedAt` = 서버 시각 · 고친 판 문서 삭제. 트랜잭션 뒤에, 밀려난 옛 사진이 직접 넣은 사진이면 그 Storage 파일을 지운다.
  - 판단은 순수 함수 `republishPlan(article, revision)`(공용 모듈 `lib/news/articleRevision.ts`)에 둔다.
- **기사 문서 새 칸 `revisedAt`**(서버만 쓰는 칸 — `newsServerOnlyKeys` 에 더함). `ArticleRecord.revisedAtMs`.
- **지면**: `revisedAt` 이 있으면 서명 줄 옆에 "고친 시각 {시각}"(`news.article.revisedAt`) — {시각} = "2026-12-08 14:30 KST"(KST · 세 언어 같은 모양). 없으면 줄이 없다(옛 기사 그대로).
- **지금 편집기**: 발행된 외신 기사에서 사진 칸은 고친 판의 사진을 보여 주고(없으면 지면 사진), [다시 발행] 단추를 하나 둔다 — 고친 판이 있을 때만 켜진다. `blocked` 면 기존 발행 막힘 표시를 그대로 쓴다(새 문구 없음). 편집기 화면 전체는 NEWS-4 PR 4.
- **내리기 스크립트(폴더 사진)**: 권리자 요청으로 내리는 것이므로 발행된 기사도 **고친 판을 거치지 않고 지면을 바로** 바꾼다(D-83 · 24시간 약속). 그 기사에 고친 판이 있고 그 안의 사진이 같은 사진이면 고친 판의 사진도 함께 바꾼다. `revisedAt` 은 적지 않는다.
- **[다시 쓰기] · 발행 트리거**: 초안의 일이라 고친 판과 상관없다.
- 고친 판 버리기 단추는 만들지 않는다(새 문구 · 사진은 다시 바꾸면 된다).

승인된 문구(대표 2026-12-09):

| 자리 | 한국어 | English | Español |
|---|---|---|---|
| 편집기 단추(발행된 기사 · 고친 판이 있을 때) | 다시 발행 | Republish | Volver a publicar |
| 기사 지면 서명 줄 옆 | 고친 시각 {시각} | Updated {시각} | Actualizado {시각} |

### 5-4. 화면

**기사 지면 `components/news/ArticleView.tsx`** (`photo` 가 있을 때만 — 없으면 지금 모양 그대로)
- 사진 자리 = 서명 줄 바로 아래 · 본문 위. 본문의 `hero` 블록이 그림 없이 글 상자로만 그려지는 경우(외신 초안의 기본)에는 그 상자 대신 사진을 그린다. `hero` 에 영상 · 그림이 이미 있으면 그것을 두고 사진을 그 위에 한 번만 그린다 — 구현 때 실제 외신 기사 본문 모양을 읽고 "사진이 한 번만, 글 상자와 겹치지 않게"를 지킨다.
- 사진은 `photo.url`, 비율을 지켜 폭에 맞춤(자르지 않음 — `object-fit: contain` 또는 높이 자동).
- 사진 바로 아래 오른쪽 끝 작은 글씨:
  - 폴더 사진(`isDefault`): 안내 글 "이해를 돕기 위한 이미지이며, 기사와 직접 관련이 없을 수 있습니다." + 사진 표기 줄. 표기 줄 = "사진: {작가} · {라이선스}" — 작가 → 원본 페이지 · 라이선스 → 라이선스 주소(새 탭 · `rel="noopener nofollow"`). 작가가 비어 있으면(CC0 · 퍼블릭 도메인) "사진: {라이선스}" 로, 라이선스 글자가 원본 페이지로 간다.
  - 직접 넣은 사진: "사진: {출처 한 줄}" 만(링크 없음 · 안내 글 없음 — 대표가 그 기사에 맞춰 넣은 사진이므로).
- 본문 뒤 · ✦ AI-Report 앞에 "출처" 줄: `sources[]` 의 "매체 이름 · 기사 제목"(제목이 새 탭 링크 · `rel="noopener nofollow"`). `sources` 가 비면 줄 자체가 없다.
- ✦ AI-Report 는 그대로 맨 아래 한 곳.
- `app/news/[slug]/page.tsx` `generateMetadata` — `photo` 가 있으면 `openGraph.images` 에 넣는다.
- 배너 자리: 지면의 지금 배너 자리를 실측해 PR 설명에 한 줄(위치 · 크기 바뀌지 않게).

**뉴스데스크 `components/admin/newsdesk/ArticleEditor.tsx`** — 외신 기사에만 작은 사진 칸 하나(`PressPhotoBox` 부품으로 떼어 새 편집기가 그대로 옮겨 쓸 수 있게).
```
[썸네일 96px]  사진: Peter Kaminski · CC BY 2.0
               [사진 고르기] [사진 바꾸기] [사진 직접 넣기]
               사진 출처 (작가 · 사이트) [______________]
               (빨강) 사진 출처를 적어 주세요.
```
- 초안을 열면 `setPressPhoto(ensure)` 를 한 번 부른다.
- [사진 고르기] → 작은 그림 목록 창(`listPressPhotos`) — 제목 = "사진 고르기", 닫기는 기존 닫기 문구 · ✕. 그림을 누르면 `pick` 하고 닫힌다. 목록에 폴더 이름 머리글은 두지 않는다(새 문구가 됨) — 기사의 키워드 폴더가 맨 앞.
- [사진 바꾸기] → `next`. `canChange` 가 false 면 꺼짐.
- [사진 직접 넣기] → 출처 칸이 비었으면 "사진 출처를 적어 주세요." 를 보이고 멈춤. 적혀 있으면 파일 고르기 → 임시 자리에 올림 → `upload`.
- 실패(너무 큼 · 그림 아님 · 서버 오류)는 뉴스데스크의 기존 오류 표시로(새 문구 없음).
- 사진 칸은 저장 · 검사 · [발행] 흐름과 따로 논다 — 사진을 바꿔도 "저장 안 됨" 표시나 발행 전 검사를 다시 일으키지 않는다(서버만 쓰는 칸).

**홈 `lib/pitch/worldPress.ts`** — `loadWorldPress(cat)` 안만 고친다.
- `news` 에서 `status == published` · `origin == "cron_press"` · `publishedAt` 내림차순으로 읽어(색인 1개 더함) `cat` 이 있으면 분야 칸으로 거르고(PR 2a 의 `sameCategory` 와 같은 맞대기) 최신 3장. 전체 탭 = 모든 분야.
- 카드 그림 = `photo.thumbUrl ?? photo.url ?? null`. 매체 이름 = `WORLD_PRESS_MEDIA_NAME` 그대로. 카드에는 안내 글 · 표기를 붙이지 않는다.
- 읽기에 실패하면 빈 목록(지금의 "기사 없음" 모양).
- `/news` 목록 · 사이트맵에 외신 기사가 다른 발행 기사와 같은 규칙으로 들어가는지 시험으로 확인(고칠 것이 없으면 시험만).

### 5-5. 그림 사본 (크기만 줄임 — 자르기 · 색 고치기 없음)

원본 중에 17MB 짜리가 있다(가운데 값 0.2MB). 홈 카드와 고르기 목록에 원본을 그대로 쓰면 화면이 느려지므로 **크기만 줄인 사본 둘**을 만든다: 지면용(긴 변 1600px 이하) · 작은 사본(긴 변 640px 이하). 이미 그보다 작으면 원본을 그대로 쓴다. 도구 = functions 에 이미 있는 `canvas`(프로필 사진 `avatarCore.ts` 와 같은 방식 — 새 의존성을 더하지 않는다. 스크립트도 그 모듈을 빌려 쓴다). 사본 둘은 언제나 JPEG, 원본은 형식 그대로(png · webp 도) 함께 보관한다. `photoId` 는 원본 파일 이름으로 만든다.

### 5-6. 올리기 스크립트 `scripts/ops/news-default-upload.mjs` (+ 판단은 `.lib.mjs` 로 떼어 시험)

- 입력: 후보 폴더 자리(기본 `outputs/news-default-candidates`) · `--dry-run`(기본) · `--apply`(실제 올림 — 대표 허락 뒤에만).
- 폴더마다 `_sources.csv` 를 읽는다. 실측(2026-12-07): 첫 글자 BOM · 모든 칸 큰따옴표 · 머리 줄 `file,title,creator,license,license_version,source,landing_url,query`. 보기: `"flickr_3a349a10.jpg","KCON 2012","Peter Kaminski","by","2.0","flickr","https://www.flickr.com/photos/…","kpop concert stage"`. `license` 값 = `by`(769줄) · `by-sa`(459) · `cc0`(42) · `pdm`(12) 코드. `source` = flickr · wikimedia · woc_tech · rawpixel · nasa · sketchfab. 파일은 jpg 201 · png 11 · webp 1. 제목 · 작가 안에 쉼표 · 따옴표가 있을 수 있으니 제대로 된 csv 읽기로. 후보 폴더는 워크트리가 아니라 원래 저장소 폴더 `/Users/jinii/Projects/worldcrown48/outputs/news-default-candidates` 에 있다(git 밖). 시험은 작은 가짜 폴더를 만들어 쓴다.
- 라이선스 이름 · 주소: `by` + `2.0` → "CC BY 2.0" · `https://creativecommons.org/licenses/by/2.0/` / `by-sa` + `4.0` → "CC BY-SA 4.0" · `…/licenses/by-sa/4.0/` / `cc0` → "CC0" · `https://creativecommons.org/publicdomain/zero/1.0/` / `pdm` → "Public Domain" · `https://creativecommons.org/publicdomain/mark/1.0/`. 작가 표기가 필요한 것 = by · by-sa.
- 줄마다:
  - csv 에 있고 파일도 있음 → 올릴 것.
  - csv 에 있는데 파일 없음(대표가 버린 그림) → 건너뜀.
  - 파일은 있는데 csv 줄 없음 → 올리지 않고 목록으로 보고.
  - 라이선스가 by · by-sa · cc0 · pdm 이 아님 → 올리지 않고 보고.
  - 폴더 이름이 그 분야의 키워드 목록에 없음 → 올리지 않고 보고.
- 올릴 때: 원본 + 사본 둘 → Storage, 문서 → `news_default_photos/{photoId}`(같은 id 면 덮어씀 = 다시 돌려도 겹치지 않음).
- 지금 폴더에는 없지만 Firestore 에는 있는 사진(대표가 나중에 더 추림)은 지우지 않고 목록으로만 보고한다.
- 끝에 표: 분야 · 키워드별 올린 수 · 건너뛴 수 · 보고 목록 · 빈 폴더(`creator/cover` 등).
- 후보 폴더가 git 에 들어가지 않는지 `.gitignore` 확인(없으면 한 줄 더함).

### 5-7. 규칙 · 색인

- `firestore.rules`: `news_default_photos` 읽기 · 쓰기 불가 · `news_revisions` 관리자 읽기 · 쓰기 불가 · `newsServerOnlyKeys` 에 `photo` · `revisedAt` 더함.
- `storage.rules`: 5-1 의 세 자리.
- `firestore.indexes.json`: `news` (status ↑ · origin ↑ · publishedAt ↓).
- 병합 뒤 배포 = 규칙 · 색인 · 새 함수 5개(`listPressPhotos` · `setPressPhoto` · `getArticleRevision` · `republishArticle` · `fillPressPhotoOnPublish`) + 고친 `rewritePressDraft`(대표 허락 뒤 A줄).

### 5-8. 원장

PR 에 원장에 옮길 결정 네 줄 초안을 넣는다(번호는 그때 원장 끝을 확인): ① 외신 기사 사진은 추린 폴더에서 · 플리커 칸 없음 ② 사진 칸 세 가지 · 서버가 판단 · 직접 넣은 사진은 출처 필수 · D-77 ③ 지면 표기. `CLAUDE.md` · `LANGUAGE.md` 전파.

## 6. 시험 (세 층 · 지시서 §11)

- **유닛**: 라이선스 이름 · 주소 · 작가 필요 여부 / 고르는 순서(키워드 → default → null · 바로 앞 그림 피하기 · 후보 한 장이면 피하지 않음) / 다음 사진(끝 → 처음 · 한 장이면 null · 폴더 사진이 아닐 때) / 출처 검사 / `ArticlePhoto` 검사(옛 모양 · 두 kind) / 지면 표기 만들기(폴더 · 작가 없는 CC0 · 직접 넣기) / 홈 열 거름 · 3장 · 그림 고르기 / csv 읽기 · 올릴 것 · 건너뛸 것 · 보고할 것 / 내리기 스크립트 판단(지움 · 쓰던 기사 바꿈) / 다시 쓰기가 사진을 넘김 / `republishPlan`(고친 판 없음 · 막힘 · 옮길 칸) · 고친 시각 글자 만들기 / 문구 3언어 키.
- **통합**(주입식 deps · 규칙 시험): ensure 는 사진이 있으면 그대로 · 초안에만 / next · pick · upload 가 `photo` 를 적음 / 출처 없는 upload 저장 0 / 남의 임시 자리 · 그림 아님 · 다른 분야 photoId 거절 / 직접 넣은 옛 사진 파일 지움 / 발행 트리거가 사진 없는 외신에만 한 번 / 발행된 기사의 next · pick · upload 는 고친 판에만 적고 기사 문서는 그대로 / `republishArticle` — 옮김 · `revisedAt` · 고친 판 삭제 · 옛 직접 넣은 파일 지움 · 빨강이나 노랑이 남으면 `blocked` 로 아무것도 안 바뀜 / `news_revisions` 규칙 / 폴더 문서 0개일 때 오류 없이 null / Firestore 규칙(화면이 `photo` 못 씀 · `news_default_photos` 못 읽음) · Storage 규칙(세 자리).
- **E2E**(Playwright · 에뮬레이터 · 관리자 로그인 · 폴더 사진은 시험이 심음): ① 외신 초안을 열면 썸네일과 표기가 보임 ② [사진 바꾸기] → 다른 사진 ③ [사진 고르기] → 목록에서 골라 바뀜 ④ 출처 없이 [사진 직접 넣기] → "사진 출처를 적어 주세요." · 출처 적고 올리면 들어감 ⑤ 발행 → 지면에 사진 + 안내 글 + 표기 + "출처" 줄이 KO · EN · ES ⑥ 직접 넣은 사진 기사 지면은 "사진: {출처}" 만 ⑦ 홈 WORLD PRESS 열에 카드 · K-POP / CREATOR 탭 거름(1440 · 768 · 390) ⑧ 옛 기사 지면에 사진 · 표기 · 출처 줄 없음 ⑨ 발행된 기사에서 사진 바꾸기 → 지면은 옛 사진 그대로 · [다시 발행] 켜짐 → 누르면 지면에 새 사진 + "고친 시각 …"(KO · EN · ES) ⑩ 고친 판이 없는 발행 기사에서는 [다시 발행] 꺼짐.
- 금지 낱말 0 · `npm run check:hex` · 3언어 키 누락 0 · `tsc`.

## 7. 티오가 정한 것 (대표가 읽으며 확인할 것)

1. 직접 넣은 사진에는 안내 글("이해를 돕기 위한 이미지…")을 붙이지 않고 "사진: {출처 한 줄}" 만 적는다.
2. 작가가 비어 있는 CC0 · 퍼블릭 도메인 사진은 "사진: {라이선스}" 로 적는다.
3. 크기만 줄인 사본 둘(지면용 1600px · 작은 사본 640px)을 만든다. 자르지 않는다.
4. 사진을 다른 것으로 바꾸면, 옛 사진이 직접 넣은 사진일 때 그 파일을 Storage 에서 지운다.
5. 발행된 옛 외신 기사(사진 없음)는 저절로 사진이 붙지 않는다 — 대표가 편집기에서 단추를 눌렀을 때만.
6. 사진 고르기 목록에 폴더 이름 머리글을 두지 않는다(새 문구를 만들지 않으려고). 기사의 키워드 폴더가 맨 앞에 온다.
7. 출처 한 줄은 200자까지.
8. (대표가 고침 2026-12-08) TIOZ 로고 단계는 없다. 채우기 순서 = 키워드 폴더 → 분야 기본 폴더 → 사진 없는 기사.
9. 이번 사진 콜러블은 외신 기사만 받는다.
10. [다시 쓰기]를 하면 옛 초안의 사진이 새 초안으로 그대로 넘어간다.
11. 폴더 사진 한 장을 내려 달라는 요청이 오면, 화면이 아니라 작은 운영 스크립트로 내린다(그 사진을 지우고, 쓰던 기사는 다른 사진으로 바꿈).
12. 줄인 사본은 JPEG 로 만들고 원본은 형식 그대로 보관한다. 새 도구를 들이지 않고 이미 쓰는 그림 도구를 쓴다.

## 8. 만드는 사람에게 남긴 것

- 외신 기사 본문의 `hero` 블록과 사진 자리의 정확한 맞물림(5-4 첫 줄의 원칙 안에서).
- 사본 파일 이름 · 캐시 머리글 · 공개 주소 만드는 방식(엔트리 그림 `importEntryImage` · `finalizeEntryImages` 의 방식을 따른다).
- 고르기 목록 창의 모양(기존 관리자 창 부품 · 색 토큰만).
- 트리거와 `onNewsCheck` 가 같은 문서를 쓰는 순서 문제 — `photo` 한 칸만 `update` 로 쓴다.
