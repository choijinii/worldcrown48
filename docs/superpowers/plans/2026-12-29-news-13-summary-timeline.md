# NEWS-13 요약 카드 · 타임라인 · ＋ 줄 인포그래픽 빼기 — 작업 계획

> 실행: 이 세션에서 직접(Native). 단계마다 시험 먼저(RED → GREEN).

**목표:** 편집기 ＋ 줄에서 인포그래픽 직접 넣기를 빼고, AI 그림 그릇에 요약 카드(summary) · 타임라인(timeline)을 더해 9가지로 늘린다. 거름은 글에 없는 숫자를 모양에 따라 뺀다.
**설계:** `docs/superpowers/specs/2026-12-29-news-13-summary-timeline-design.md` (코워크 대조 합격 + 보탬 두 가지)

## 지켜야 할 것
- 화면 문구는 지시서 §6 세 줄(요약 카드 · 타임라인 / 단위 / 날짜)만 새로. 그 밖은 기존 승인 문구.
- 새 AI 호출 · 새 저장 칸 · Firestore 규칙 · 새 패키지 · raw hex 없음.
- 결정은 쪽지 파일(`outputs/decisions/D-182…` · `D-183…`) — 원장 파일은 고치지 않는다(대표 12-29).
- `lib/news/*` 는 서버로 복사된다 — import 없이 순수하게.

## 과제
1. `lib/news/infographic.ts` — 형식(SummaryInfographic · TimelineInfographic) · 검사(항목 수 · 강조 하나 · 날짜 범위 · 날짜 모양 같음) · itemLimit · 날짜 정렬 · 언어별 날짜 글자(Intl) · 편집기 날짜 읽기 · figureShownNumbers/DataNumbers/DateNumbers/Texts/mapFigureText · `pruneFigureToText`(모양별 빼기 + 최소 개수). 시험: `lib/__tests__/news/infographicNews13.test.ts`.
2. `functions/src/core/newsCheck.ts` — 타임라인 날짜는 한국어 판만 맞댐 · 근거 글 숫자 도우미 export. `newsDraftAssembly.ts` `netAiFigures(blocks, ctx)` — 거름에 숫자 빼기 · 정렬. `pressReply.ts` 같은 길. 시험: functions `__tests__`.
3. 지시문 `tioKnowledge.ts` FIGURE_SPEC_LINES 9가지(형식 · 언제 · 쓰면 안 될 때) · 번역 `translateArticleCore.ts`(새 글자 옮기기 · 값은 원문 · "카드 숫자는 숫자 글자로") · `translateOnPublish.ts` figureWords · `newsStyleCheck.ts`.
4. 편집기 `deskInsert.ts`(insertKinds 에서 인포그래픽 빠짐 · 폼 두 그릇 · 세 언어 맞추기) · `InsertPanel.tsx` · 문구 3줄 `messages.ts`.
5. 지면 `Infographic.tsx`(lang 받음) · CSS(1440 · 390).
6. 통합(에뮬레이터) · E2E(1440 · 390) · 진짜 AI 10번 측정 · 쪽지 · CLAUDE.md · LANGUAGE.md · 검사 묶음 · PR.

## 살펴볼 것(시험으로 묶음)
- 순위 리본 가운데 항목이 빠지면 등수가 밀린다 → 첫 빠진 항목부터 뒤는 함께 뺀다(티오 판단 · 보고).
- 타임라인 연도 없는 날짜끼리 정렬(월 · 일) · 2월 30일 같은 날짜 거절.
- 영어 · 스페인어 판 타임라인은 날짜로 빨강이 나지 않는다.
- 요약 카드 강조 둘이면 형식 실패.
- 편집기에서 종류를 바꿔도 넣은 줄이 남는다(NEWS-6 §4).
