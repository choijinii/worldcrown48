# LOCKER-FIX-2 — 표시 이름 띄어쓰기 · 프로필 사진 큰 파일 (짧은 설계)

- 지시서: `outputs/prompts/PROMPT_ClaudeCode_LOCKER-FIX-2_이름띄어쓰기·사진크기_v1.0_2026-12-07.md`
- 대표 눈검사(2026-12-07 20:02)에서 나온 결함 두 가지. 설계 마티오 대조 합격 · 사진 오류 안내 세 줄 대표 승인(2026-12-09).

## 왜
1. 표시 이름에 띄어쓰기를 넣으면 저장이 안 된다 — `Jinii Choi` 가 막힌다. 구글 이름 `Hyunjin Choi` 도 같은 꼴로는 다시 저장할 수 없다.
2. 프로필 사진 한도가 2MB 라 휴대폰 사진(3~10MB) 대부분이 올라가지 않고, 실패해도 아무 안내가 없다.

## 목표 · 하지 않는 것
- 목표: 낱말 사이 띄어쓰기 한 칸 허용 · 큰 사진(20MB 까지)을 브라우저에서 줄여 올림 · 사진 실패 때 안내가 보임.
- 하지 않는 것: 서버 저장 한도(2MB) 올리기 · 원본을 Storage 에 올리기 · 이름 안내 글자 바꾸기 · 다른 라커룸 칸 · 라커룸 설문 칸(취소됨).
- 배너 자리(원장 D-21): 바뀌는 자리 없음 — 라커룸 배너 2곳 그대로.

## 방법 — 고른 것과 안 고른 것

### 1) 이름
이름 검사가 있는 곳(실측) = 화면 `lib/locker/profile.ts` · 저장 직전 `lib/locker/userProfileClient.ts` · 서버 규칙 `firestore.rules`(users). 서버 함수에는 이름 검사가 없다.

- 고른 것: `normalizeDisplayName`(앞뒤 공백 지움 · 이어진 공백 → 한 칸)을 `lib/locker/profile.ts` 에 하나 만들고, 화면 검사 `validateDisplayName` 과 저장 `saveDisplayName` 이 둘 다 쓴다. 글자 = 한글 · 로마자 · 숫자 낱말을 빈칸 한 칸으로 이은 것. 길이 2~24자는 정리한 뒤 공백을 포함해 센다.
- 규칙: `^[\p{Hangul}\p{Latin}0-9]+( [\p{Hangul}\p{Latin}0-9]+)*$` + `size()` 2~24. 규칙은 정리하지 않는다 — 앞뒤 공백 · 두 칸 공백은 거절(화면이 정리해서 보낸다).
- 화면과 규칙이 같은 표로 시험: `lib/locker/displayNameCases.ts`(통과 · 거절 예시)를 유닛 시험과 규칙 시험이 함께 읽는다.
- 안 고른 것: 규칙만 느슨하게(아무 공백이나 허용) — 화면과 서버 기준이 갈라진다.
- 카운터 · 안내 글자 · 오류 글자는 그대로.

### 2) 사진
- 고른 것: 브라우저가 올리기 전에 줄인다(`lib/locker/avatarResize.ts`). `<img>` 로 읽어(브라우저가 EXIF 방향을 반영) canvas 에 긴 변 512 로 그리고 JPEG(0.85)로 저장 → 지금 자리 `users/{uid}/avatar-upload` 에 올린다 → `setAvatar` 함수가 지금처럼 256 정사각으로 자른다. 서버 한도 · 규칙 · 함수는 그대로.
  - 다시 저장한 JPEG 에는 EXIF 가 없고 픽셀이 이미 똑바로다 — 서버 함수가 방향을 몰라도 눕지 않는다.
  - 받는 원본 = jpg · png · webp · 20MB 까지(`AVATAR_SOURCE_MAX_BYTES`). 줄인 파일이 2MB 를 넘으면(있을 수 없는 크기지만) 실패 안내.
- 안 고른 것: 서버 한도 올리기(지시서 금지) · 화면에서 바로 256 정사각으로 자르기(서버 함수와 일이 겹친다).

### 3) 사진 실패 안내 — 새 글자 세 줄(대표 승인 2026-12-09)
| 때 | 열쇠 | ko | en | es |
|---|---|---|---|---|
| 20MB 초과 | `locker.photo.tooBig` | 20MB 이하 사진만 올릴 수 있어요. | Photos must be 20MB or smaller. | Las fotos deben pesar 20MB o menos. |
| 형식이 다르거나 못 읽는 파일 | `locker.photo.badType` | jpg · png · webp 사진만 올릴 수 있어요. | Only jpg, png, or webp photos can be uploaded. | Solo se pueden subir fotos jpg, png o webp. |
| 그 밖의 실패 | `locker.photo.failed` | 사진을 올리지 못했어요. 잠시 뒤 다시 해 주세요. | We couldn't upload your photo. Please try again in a moment. | No pudimos subir tu foto. Inténtalo de nuevo en un momento. |

자리 = [사진 올리기] 버튼 줄 바로 아래 · 이름 오류와 같은 빨간 글씨(`role="alert"`). 새 파일을 고르거나 성공하면 사라진다.

## 시험(세 층)
- 유닛: 이름 정리 · 검사(공유 표) · 긴 변 512 계산 · 원본 20MB 검사 · 실패 이유 → 글자 열쇠.
- 통합(에뮬레이터 규칙): 공유 표의 통과 · 거절 이름 · Storage 2MB 한도 그대로.
- E2E(Playwright · 에뮬레이터): `e2e/emulator/locker-fix-2.spec.ts` — 이름 저장 · 새로 고침 · 메뉴바 알약 / 큰 사진(2.8MB · 9MB · 20MB 가까이) · 21MB 안내 · 세로 EXIF 사진 · 1440 · 390 캡처.

## 배포
Firestore 규칙만. 함수 · Storage 규칙은 바뀌지 않는다.
