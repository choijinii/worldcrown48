# LOCKER-1 PR A — 라커룸 틀 · 프로필 · 계정 설정 (설계)

- 지시서: `outputs/prompts/PROMPT_ClaudeCode_LOCKER-1_…_v1.0_2026-11-30.md` (§4-1~3 · §4-10~11 · §3 알약 · 배너 2곳)
- 시안: `docs/design/claude-design/LOCKER-1_2026-11-29/Locker Room Pre-launch.dc.html` (2a·2b·2g·2h·2i·2j·2p·2z)
- 대표 결정(2026-11-30): 표시 이름 안내 = "라커룸에서 쓰는 내 이름이에요. / This is your name in the Locker Room. / Es tu nombre en el Locker Room." · 크라운 카드에 팬 이름 넣기는 범위 밖.

## 왜
2차 베타(12/04~)에서 팬이 자기 라커룸을 꾸미고(이름 · 사진 · 관심 카테고리) 개인정보를 한곳에서 보게 한다. PR B(배지 · 완주) · PR C(카드 · 뉴스)가 같은 틀 위에 얹힌다.

## 데이터
| 자리 | 내용 | 누가 씀 |
|---|---|---|
| `users/{uid}` (새) | `uid · displayName(2~24, 한글·영문·숫자) · favoriteCategories(id[] · 최대 20) · newsEmail(bool) · newsEmailAt · profileCompletedAt · updatedAt` | 본인(규칙으로 칸 · 모양 제한) |
| 〃 서버 전용 칸 | `avatarPath · avatarUpdatedAt`(PR A) · `badges · completedRuns`(PR B) | 함수만 — 클라이언트 쓰기 거부(news 규칙과 같은 방식) |
| `users/{uid}/newsEmailLog/{id}` (새) | 소식 메일 켜고 끈 기록 `{on, at, lang}` — 만들기만(고치기 · 지우기 거부) | 본인 |
| Storage `users/{uid}/avatar-upload` | 올린 원본(jpg · png · webp · 2MB 이하) — 본인만 | 본인 |
| Storage `users/{uid}/avatar.jpg` | 가운데 정사각형으로 잘라 256×256 JPEG — 읽기 본인 · 쓰기 함수만 | 함수 |

- `profileCompletedAt`: 이름과 관심 카테고리(1개 이상)가 함께 있을 때 **처음 한 번만** `request.time` 으로 쓸 수 있고, 그 뒤로는 바꿀 수 없다(규칙 + 화면 판단 함수 · 시험).
- 표시 이름 정본 = `users/{uid}.displayName`. 없으면 구글 계정 이름. 메뉴바 알약도 이것을 따른다.
- 계정 삭제(`onUserDelete`)에 더함: `users/{uid}` 아래 기록(newsEmailLog)과 Storage `users/{uid}/` 전체.

## 서버 함수
- 새 콜러블 `setAvatar({action: "set" | "remove"})`: set = 업로드 원본 → 가운데 정사각형 → 256×256 JPEG(기존 `entryImageCore` 의 canvas 방식) → `avatar.jpg` 저장 · 원본 지움 · `avatarPath` 기록. remove = 둘 다 지우고 칸 비움. 로그인(익명 아님) 본인만.
- 병합 뒤 배포: `setAvatar`(새) · `onUserDelete`(고침) · firestore 규칙 · storage 규칙.

## 화면 (시안 그대로 · 흰 바탕 · 최대 1320 · 3칸 372)
- 데스크톱 격자: 1칸 = 내 프로필(또는 [설정 수정] 뒤 계정 설정 — 같은 크기로 바꿔 끼움) · 2칸 = PR B 자리(이번엔 비움) · 3칸 = 관심 카테고리 뉴스 자리(이번엔 300×250 `locker-side` 배너만 — 기사는 PR C) · 맨 아래 `locker-below` 띠. 휴대폰은 §3 순서로 쌓는다.
- 내 프로필: 큰 알약(사진/첫 글자 + 이름) · 사진 올리기/바꾸기/지우기 · 표시 이름 칸(n/24 · 규칙 줄 · 짧을 때 오류) + [저장] · 관심 카테고리 알약(live 카테고리) + [저장] · "개인 설정을 마쳤어요".
- 다시 로그인 안내 ②(0번 완주 · 배지 없음): **PR A 에서는 숨긴다**(대표 2026-11-30 — 모든 팬에게 잠깐이라도 보이면 베타 테스터가 오해). 부품과 문구 · [다른 계정으로 로그인](구글 계정 고르는 창 `prompt: select_account`, 이 버튼에서만)은 만들어 두고, PR B 에서 완주 수를 셀 때 "0번 완주 · 배지 없음" 조건과 함께 켠다.
- 계정 설정: 이메일 · 개인정보(쿠키 4줄 + 마지막 저장 + [바꾸기] = 실제 ConsentModal `openModal()` · 소식 메일 스위치 · 내 정보 보기 [보기] → 창 5줄 · 링크 2개) · [로그아웃](확인 창) · [계정 삭제](기존 DeleteAccountModal).
- 로그인 전 라커룸(2i·2j): 기존 LockerGuest 를 부록 B 문구 · 시안 모양으로.
- 메뉴바 알약(2p): 바탕 `#E6EAF0` · 이름 `#241754` · 사진 없으면 원 `#D4DCE3` + 첫 글자. 새 색은 `app/globals.css` 토큰.
- 배너: `locker-side`(새 이름 · 300×250) · `locker-below`(970×90 · 728×90 · 320×100). 로그인한 팬의 기본 공지는 지금 "/account 로 가는 링크"라 라커룸 안에서는 자기 자신을 가리킨다 → 라커룸 두 자리는 **같은 기존 문구를 누르지 않는 글자**로 보인다(새 문구 없음). 프로필 칸 안에는 배너 없음.

## 문구
부록 A(표시 이름 안내는 대표 11-30 수정본) · 부록 B 그대로. 쿠키 이름 · 정책 링크 · 삭제 창 · 구글 로그인은 사이트에 이미 있는 3언어. 새 문구가 필요하면 멈추고 승인 요청.

## 하지 않는 것
배지 · 완주 · 젬 · 카드 목록 · 뉴스 기사(PR B · C) · 크라운 카드 디자인 · 금지어 검사 · 언어 선택 · 연결 해제 · 지시서 §4-10 "넣지 않는 것" 줄들.

## 시험
- 유닛: 표시 이름 검사(경계 1·2·24·25자 · 공백 · 기호 · 이모지) · 개인 설정 마친 시각 한 번만 · 배너 자리 목록/기본 공지 · 문구 3언어 + 금지 낱말 · 알약 첫 글자.
- 통합: firestore 규칙(남의 문서 거부 · 서버 전용 칸 거부 · profileCompletedAt 한 번 · newsEmailLog 만들기만) · storage 규칙(남의 사진 · 형식 · 2MB) · `setAvatar` 핵심(정사각 256 · 원본 지움) · onUserDelete 가 새 자리까지 지움.
- E2E(에뮬레이터 · `e2e/emulator/locker-1.spec.ts`): 처음 온 팬 1440 · 390 스크린샷 · 이름 저장(짧은 이름 오류) · 사진 올리기/지우기 · 카테고리 저장 → 마친 시각 · [설정 수정] · [바꾸기]가 실제 쿠키 창을 엶 · 소식 메일 기록 남음 · [보기] 5줄 · 로그아웃 확인 창 · 배너 2곳 기본 공지 · 프로필 칸 배너 0 · 로그인 전 라커룸.
