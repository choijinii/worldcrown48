# CARD-NO-1 · 크라운 카드 일련번호 — 설계

- 날짜: 2026-12-04 (KST) · 지시서: `outputs/prompts/PROMPT_ClaudeCode_CARD-NO-1_크라운카드일련번호_v1.0_2026-12-04.md`
- 결정: 대표 2026-12-03 ~ 12-04 (지시서 §2) + **"100번째 완주 카드 = 첫 T 카드"(대표 2026-12-04)**
- 크기: 프로젝트(함수 · 규칙 · 채우기 스크립트 · 라커룸 화면)

## 1. 왜 · 무엇

크라운 카드는 월크48 홍보의 처음이자 끝이다. "몇 번째로 발행된 카드인지 · 어느 등급일 때 발행했는지"를 자랑거리로 만든다.
로그인 계정의 크라운 카드마다 서버가 **연도별 일련번호와 등급 글자**를 매겨 저장하고, 지난 카드도 만든 순서대로 채운 뒤, 라커룸 카드 줄 · 크게 보는 창에 보인다.

- 표기: `No. 26-0000001` · 등급이 있으면 `No. 26N-0000002` (T 터쿼이즈 · C 크림슨 · A 앰버 · N 네이비 — 가장 높은 것 하나)
- 연도 = 카드 시각의 한국 시각 연도 끝 두 자리 · 연도마다 1번부터 · 숫자 7자리(넘으면 자리 수가 늘어남)
- 번호는 등급과 상관없이 한 줄 · 로그인 계정 카드에만 · 한 번 매긴 번호와 글자는 바뀌지 않는다

### 하지 않는 것
카드 그림 바꾸기 · 카드에 배지 그림 · 게스트 카드 번호 · 한정 크라운 카드 번호 · 지역 · 등급별 따로 세기 · 새 화면 글자("No."와 번호뿐).

### 실패로 치는 것
같은 연도에 같은 숫자가 두 장 · 번호가 빠진 채 건너뜀(동시 생성 때) · 한 카드의 번호가 바뀜 · 브라우저가 번호를 씀 · 익명 계정 카드에 번호.

## 2. 지금 코드 (실측)

- 카드 만들기 = `functions/src/onChampionConfirmed.ts` — `roundProgress/{판 id}` 가 `complete` false → true 일 때 그림을 굽고 `crown_cards/{판 id}` 를 `set` 한다. 카드가 이미 있으면 건너뛴다.
- 게스트 판 옮기기 = `functions/src/linkSessionVote.ts` — 구글 uid 의 `roundProgress` 를 false → true 로 다시 써서 **같은 트리거**가 구글 uid 카드를 새로 만든다. 그래서 "옮겨지는 순간"도 위 한 곳에서 처리된다.
- 완주 세기 = `functions/src/onRunCompleted.ts` + `core/runCountStore.ts` 의 `countRunInTx` — 같은 순간 따로 도는 트리거. 표지 `users/{uid}/completedRunLog/{판 id}` 로 두 번 세지 않는다. 100 · 1,000 을 처음 넘는 판에서 `users/{uid}.badges.{turquoise|crimson}.earnedAt` 을 찍는다.
- 네이비 = `users/{uid}.badges.navy.grantedAt` · 익명 판정 = `core/runCountCore.ts` 의 `isAnonymousAccount`.
- 엔트리 내리기의 카드 다시 굽기는 `update` 라 다른 필드가 남는다(번호 유지). 대회 삭제는 카드를 지운다(번호에 빈 자리가 생김 — 다시 쓰지 않는다).
- 규칙: `crown_cards` 는 브라우저 쓰기 금지 · 그 밖의 모르는 컬렉션은 전부 금지.

## 3. 방법 (세 가지 가운데 A)

| 방법 | 내용 | 판단 |
|---|---|---|
| **A. 카드 문서를 쓰는 그 트랜잭션에서 번호도 매긴다** | 카드 `set` 과 카운터 +1 이 한 묶음 | **선택** — 번호 없는 로그인 카드가 생길 틈이 없고, 트리거가 두 번 와도 "카드가 이미 있으면 끝"으로 한 번만 매긴다 |
| B. 카드가 생긴 뒤 따로 도는 새 트리거가 매긴다 | `crown_cards` onCreate | 카드가 번호 없이 잠깐 보인다 · 트리거 하나가 늘고 실패하면 번호 없는 카드가 남는다 |
| C. 라커룸을 열 때 번호를 매긴다 | 콜러블 | 발행 순서가 아니라 "본 순서"가 된다 — 뜻이 틀어짐 |

## 4. 설계

### 4.1 필드 (`crown_cards/{판 id}`)
| 필드 | 뜻 | 예 |
|---|---|---|
| `serialYear` | 연도 끝 두 자리(숫자) | `26` |
| `serialNo` | 그해 몇 번째(숫자) | `2` |
| `serialGrade` | 등급 글자 · 없으면 빈 글 | `"N"` · `""` |
| `serialLabel` | 화면에 보일 글 | `"No. 26N-0000002"` |
| `serialAt` | 번호를 매긴 시각 | 서버 시각 |

익명 계정 카드에는 이 필드가 아예 없다.

### 4.2 카운터
`card_serials/{연도 네 자리}` 문서의 `last`(마지막으로 준 번호). 예: `card_serials/2026 { last: 57 }`. 서버만 읽고 쓴다. 한정 크라운 카드는 나중에 다른 자리에서 따로 센다.

### 4.3 순수 함수 — `functions/src/core/cardSerial.ts`
- `serialYearKST(date)` → `{ full: 2026, yy: 26 }` (UTC+9 로 옮겨 연도)
- `formatSerialLabel(yy, grade, no)` → `No. 26N-0000002` (`padStart(7,"0")` — 8자리부터는 그대로 늘어남)
- `pickSerialGrade(badges, at)` → 받은 시각(`earnedAt` · `grantedAt`)이 `at` 이하인 배지 가운데 가장 높은 것의 글자. 순서 터쿼이즈 < 크림슨 < 앰버 < 네이비.
  - 앰버는 `badges.amber` 에 받은 시각이 적혀 있을 때만 `A`(지금은 아무도 없음 · 서버가 앰버를 찍는 일은 이 작업 범위 밖 — 설계자의 판단).

### 4.4 저장부 — `functions/src/core/cardSerialStore.ts`
`writeCardWithSerial(db, cardRef, record, { uid, numbered, now }, fv)` — 한 트랜잭션:
1. 카드 읽기 → 있으면 끝(두 번 신호 · 번호 하나)
2. `numbered` 가 아니면 번호 없이 카드만 저장
3. `card_serials/{연도}` · `users/{uid}` 읽기 → `no = last + 1` · 등급 고르기(이 순간 계정 문서에 받은 시각이 적혀 있는 가장 높은 배지 — 새 카드는 시각을 비교하지 않는다. 함수와 DB 의 시계가 조금 달라도 100번째 판 카드가 `T` 를 놓치지 않게)
4. 카드 저장(번호 필드 포함) + 카운터 `last = no`

Firestore 트랜잭션은 부딪히면 다시 돈다 → 20장이 동시에 와도 겹침 0 · 빠짐 0.
채우기 스크립트용 `assignSerialToExisting(db, cardRef, …)` 도 같은 파일 — 카드를 읽어 번호가 이미 있으면 끝, 없으면 같은 카운터로 매기고 `update`.

### 4.5 매기는 때 — `onChampionConfirmed.ts`
그림을 구운 뒤 카드 저장 직전:
1. `adminAuth.getUser(uid)` → 익명이면 `numbered = false`. **조회가 실패해도** `numbered = false` 로 카드는 저장한다(카드가 번호 때문에 안 생기는 일은 없게) — 그런 카드는 채우기 스크립트가 나중에 채운다.
2. 로그인 계정이면 **번호를 매기기 전에 `countRunInTx` 를 먼저 부른다.** 완주 세기 트리거와 순서가 뒤바뀌어도 100번째 판의 카드가 반드시 `T` 를 받게 하려는 것이다(대표 결정 "100번째 완주 카드 = 첫 T 카드"). 표지가 있어 두 번 세지 않는다. 1,000번째 판의 `C` 도 같다.
3. `writeCardWithSerial` 호출. 연도는 이 순간의 한국 시각.

### 4.6 규칙 — `firestore.rules`
새 허용은 없다. `crown_cards` 쓰기 금지와 "그 밖은 전부 금지"가 이미 막는다. 주석 한 줄(`card_serials` 는 서버 전용)과 시험을 더한다: 브라우저가 카드의 번호 필드를 못 쓴다 · `card_serials` 를 읽지도 쓰지도 못한다.

### 4.7 지난 카드 채우기 — `functions/scripts/backfill-card-serials.mjs`
본보기 `backfill-completed-runs.mjs` 와 같은 모양(기본 dry-run · `--apply` · `FIREBASE_ADMIN_SDK_KEY`).
- 번호 없는 카드를 `createdAt` 순서(같으면 문서 id 순)로 훑는다.
- 그 uid 가 익명 계정이거나 지워진 계정이면 건너뛴다(수를 센다).
- 연도 = 카드 `createdAt` 의 한국 시각. 등급 = `createdAt` 순간 기준(받은 시각 ≤ 카드 시각). 베타 카드는 네이비를 받기 전이라 글자가 없다.
- 한 장씩 `assignSerialToExisting` — 실행 중 새 카드가 생겨도 같은 카운터라 겹치지 않는다.
- dry-run 출력: 연도별 채울 장수 · 첫 번호와 끝 번호(지금 카운터 + 1 부터) · 등급 글자별 장수 · 건너뛴 익명 계정 카드 수. `--apply` 뒤 다시 dry-run 하면 0.
- 알아 둘 것: 지난 완주 채우기(12-01 ~ 03)가 찍은 `earnedAt` 은 그 채우기를 돌린 시각이다 → 그 전에 만든 카드는 글자가 없다.

### 4.8 화면 (라커룸)
- `lib/locker/lockerCards.ts` · `lockerCardsClient.ts` 가 `serialLabel` 을 함께 읽는다.
- `components/locker/LockerCards.tsx`: 카드 줄의 카드 아래 줄 오른쪽에 금색으로(시안 `Locker Room Pre-launch.dc.html` 의 No. 자리) · 크게 보는 창의 정보 줄에 한 번. 번호가 없으면 그 자리를 비운다(자리 차지 없음).
- 색은 토큰만. 새 화면 글자 없음 — `serialLabel` 그대로 보인다. 배너 자리 변화 없음(라커룸 2곳 그대로).

## 5. 시험 (지시서 §11)

- **유닛** `functions/src/__tests__/cardSerial.test.ts`: 표기(두 자리 연도 · 7자리 · 10,000,000 → 8자리 · T/C/A/N/없음) · 등급 고르기(시각 비교 · 가장 높은 것 · 같은 시각은 포함) · 연말 경계(12/31 23:59:59 KST = 그해 · 1/1 00:00 KST = 새해).
- **통합(에뮬레이터)**: 동시 20장 → 1 ~ 20 겹침 0 빠짐 0 · 두 번 신호에 번호 하나 · 익명 계정 카드 번호 없음 · 옮겨진 카드 번호 받음 · 100번째 판 카드 `T` · 새해 첫 카드 0000001 · 규칙 시험 · 채우기 dry-run 숫자 = apply 숫자 · 재실행 0.
- **E2E(Playwright · 에뮬레이터)**: 로그인 팬 판 완주 → 라커룸 카드 줄 번호 · 크게 보는 창 번호 · 네이비 계정 `N` · 1440 · 390 캡처.

## 6. 내보내는 순서
PR(사전 점검 표) → 대표 병합 → 함수 · 규칙 배포(깨끗한 폴더) → 채우기 dry-run → 대표 확인 → `--apply` → 다시 dry-run 0 → PR D(원장 · LANGUAGE.md).

## 7. 다음 할 일 (이 작업 범위 밖 · 마티오 대조 2026-12-04)
- **앰버 배지를 켜는 작업 때 앰버 받은 시각(`users/{uid}.badges.amber.earnedAt`)도 함께 기록해야 `A` 글자가 붙는다.** 지금 구조는 받은 시각이 적혀 있을 때만 글자를 붙이므로, 시각을 적지 않고 앰버만 켜면 그 계정의 카드는 `C`(또는 그 아래)로 남는다.

## 8. 만드는 사람에게 맡긴 것
파일 안 함수 이름 · 시험 파일 나누기 · CSS 세부 값(시안에 맞춤).
