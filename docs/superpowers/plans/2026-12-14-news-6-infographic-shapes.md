# NEWS-6 인포그래픽 새 모양 5가지 — 설계 + 계획

> 지시서: `outputs/prompts/PROMPT_ClaudeCode_NEWS-6_인포그래픽새모양5가지_v1.0_2026-12-14.md` (대표 승인 2026-12-14 10:58 · 문구 §6 승인)
> 시안: 메인 저장소 `outputs/prompts/REF_NEWS-6_인포그래픽새모양5가지_시안.dc.html` (값 기준)
> 실행: 이 세션이 직접(native) — 대표가 "지시서 그대로 진행"으로 질문을 건너뜀.

## 목표
편집기 인포그래픽 종류에 순위 리본 · 기둥 · 꺾은선 · 도넛 · 번호 목록을 더한다. 넣기 · 빼기 · 상한 · 검사 · 다시 적용 뒤 남기기는 NEWS-5 그대로.

## 자료 모양 (`lib/news/infographic.ts` · 순수 · 서버로 복사)
- 코드 값: `ribbon` · `column` · `line` · `donut` · `list` (옛 `bar` · `pie` 그대로).
- 값 그림(`bar|pie|ribbon|column|donut`) = `items: {label, value, highlight?}[]` (+ `max?`) — 지금과 같은 모양.
- 꺾은선 = `points: string[]`(2~8) + `series: {label, values: number[], highlight?}[]`(1~3 · values 길이 = points 길이).
- 번호 목록 = `items: {label, text?, highlight?}[]`(2~5) — 숫자 칸 없음. label = 항목 제목 · text = 덧붙이는 글.
- `InfographicBlock` = 세 모양의 합(chart 로 가름). 새 저장 칸 · 규칙 변경 없음(기사 본문 조각 안의 모양).
- 도우미: `figureShownNumbers`(그림에 글자로 보이는 숫자 — 값 그림 = 값 · 꺾은선 = 선마다 마지막 값 · 목록 = 없음) ·
  `figureDataNumbers`(세 언어 맞대기 — 꺾은선은 모든 점) · `figureTexts`(prose · labels) · `mapFigureText`(글자만 바꾸기) ·
  `ribbonRows` · `columnRows`(= 막대 계산) · `donutView`(조각 · 색 차례 · 가운데 값) · `lineGeometry`(점 자리 · 눈금 3개 · 끝 이름) ·
  `itemLimit(chart)` · `AI_INFOGRAPHIC_CHARTS = ["bar","pie"]`.

## 검사 (`functions/src/core/newsCheck.ts`)
- 값 그림 3종: 막대 · 원과 같은 규칙(보이는 숫자가 그 언어 글에 있어야 함).
- 꺾은선: 선 끝 마지막 값만 글에 있어야 함. 세 언어 맞대기(lang_mismatch)에 그림 자료 숫자(꺾은선은 모든 점)를 더한다 — 조이기만 함.
- 번호 목록: 제목 · 덧붙이는 글 = 본문 글(prose) — 금지 낱말 · 틀린 숫자 · 세 언어 맞대기 · 노랑 모두. 그림 숫자 검사 대상 아님(숫자 칸 없음), 대신 다른 그림 숫자의 근거 글로 셈(지면에 보이는 글).

## AI
- 지시문 그대로. `netTemplateBlocks` 는 `bar|pie` 외 종류를 거른다. 번역(`translateArticleCore`)은 새 모양 글자도 깨지지 않게 옮긴다(숫자는 데이터).

## 편집기 (`lib/news/deskInsert.ts` · `InsertPanel.tsx`)
- 종류 줄 7개. 값 그림 ↔ 목록은 항목 줄 하나를 같이 써서 바꿔도 남는다. 꺾은선은 가로 칸 · 선 따로.
- 빼기 = 칸을 비우면 그 줄 · 가로 칸 · 선이 빠진다(NEWS-5 처럼 새 문구 없이).
- 다른 언어 판 맞추기는 origins `{items, points, series}` 로.

## 시험
- 유닛: 위 도우미 전부 · 폼 ↔ 조각 · 종류 바꾸기 보존 · AI 새 종류 거름 · 검사(종류마다 읽음).
- 통합(서버 시험 · 에뮬레이터 E2E): 저장 → 세 언어 · 빨강 · 다시 적용 뒤 보존.
- E2E(1440 · 390): 다섯 모양 넣기 · 고치기 · 빼기 · 지면 같은 자리 · 옛 막대 · 원 그대로 · 시안 나란히 캡처.

## 원장 · 문서
- 원장 다음 번호(올리기 직전 main 끝 확인) · CLAUDE.md 개정 이력 · LANGUAGE.md 낱말 다섯.
