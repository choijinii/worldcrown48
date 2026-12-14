# LANDING-PERF-1 — 랜딩 가볍게 + 매치 5개 자리 · 작업 계획

> 설계 = 지시서 두 개(메인 저장소 `outputs/prompts/PROMPT_ClaudeCode_LANDING-PERF-1_*` · 둘이 다르면 추가 지시 1 이 이김) + 코티오 검사(2026-12-13: 측정 ①~⑤ · §3 · §4 그대로 진행 · 겉모습 그대로).

**목표:** 겉모습을 바꾸지 않고 1번 · 2번 장면이 하는 일을 줄이고, 대표 매치 수가 4 → 5 로 바뀌어도 시간 · 자리 · 번호가 맞게 한다(이번 PR 데이터는 4개 그대로).

**구조:**
- 1번 — 지금 매치 하나만 `display` 되고 나머지는 `display:none`(애니메이션도 안 돈다). 키프레임은 32초 기준 % → **한 매치 8초 기준 %** (값 ×4). 매치 겹의 8초 애니메이션이 끝나면(`animationend`) 다음 매치로 — 마우스 올림 멈춤(CSS `animation-play-state`)과 시계가 저절로 맞는다. 서버가 그린 첫 화면에서 1번 매치가 이미 `on` 이라 자바스크립트 전에 떠오른다(B-3). 빛은 두 장을 번갈아(B-5 · 꺼지는 0.2초가 다음 매치와 겹치므로) — 새 매치가 오면 그 장만 다시 그려 애니메이션을 처음부터. 장면이 화면 밖 · 탭 숨김이면 `data-paused` 로 멈춘다(B-6). 다음 매치 그림은 미리 `img.decode()`.
- 2번 — 스크린 수 = 매치 수 × 2(B-2) · `screenPose(i, o, n)`. 빠르기가 0.0005 칸/초 아래로 내려앉으면 0 으로 못 박고 프레임 반복을 멈춘다 · 움직일 일이 생기면 다시 건다(B-1). 화면 밖 · 탭 숨김이면 멈춤.
- 5개 자리 — `order: 1..5` · `cycleS(n) = n × 8` · `thumbLeft(i, n) = 1312 − (n·150 + (n−1)·10) + i·160`(B-4) · 작은 그림 키프레임 t4 · 휴대폰 작은 그림은 한 줄에 줄여 맞춤(4개면 80×45 그대로).
- 가림막 없는 그림 받을 자리 — `art.baked?: true` 인 매치만 가림막을 끈다(지금 4벌은 그대로).
- 시험용 가짜 5번째 매치 — 환경 변수 `LANDING_TEST_FIFTH=1` 일 때만 서버가 1번 매치를 복사해 5번째로 붙인다(실서비스엔 이 변수가 없다).

## 할 일 (각각 시험 먼저 → 고침 → 통과 → 커밋)

1. `lib/landing/risingGeometry.ts` — `cycleS(n)` · `thumbLeft(i, n)` · `THUMB_STAGGER` · 유닛(n=4 → 682·842·1002·1162 · n=5 → 522 부터 · 오른쪽 끝 1312).
2. `lib/landing/cinemaGeometry.ts` — `screenCount(matches)` · `screenPose(i, o, n)` · `settleSpeed(cur, target, dt)`(0.0005 아래 0) · `flowNeedsFrames(...)` · 유닛(8장 · 10장 이웃 맞닿음 · 10장에서 매치마다 두 번 · 멈춤).
3. `lib/landing/matches.ts` — `order` 1..5 · `baked?` · `landingMatchesFor(env)` · 머리말 "5개(고정)".
4. `components/landing/RisingMatch.*` — 위 구조. 통합(서버 렌더): 4개 · 5개(가짜) 모두 1번만 `data-state="on"`, 나머지 `off` · 보이지 않는 [참가하기]는 `off` 안에 있다 · 작은 그림 번호 `01 / 05`.
5. `components/landing/CinemaScreens.tsx` — 위 구조. 통합: 5개면 스크린 10장 · `data-order` 가 매치마다 두 번.
6. E2E 더하기(`e2e/landing-1.spec.ts`) — 프레임 반복 멈춤 · 화면 밖 멈춤/이어 감 · 5개 가짜 빌드 작은 그림 한 줄 · 3언어 겹침 없음.
7. 측정(`scripts/landing-perf*.mjs`) · 겉모습 비교 · 원장 D-156 · D-157 · PR 본문(추가 지시 1 §E 순서).
