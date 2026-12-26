# NEWS-12 · 초안 인포그래픽 자동 7모양 + 편집기 ✕ — 설계 (2026-12-25 · 대표 승인 09:40 KST)

지시서: `outputs/prompts/PROMPT_ClaudeCode_NEWS-12_초안인포그래픽자동7모양·닫기버튼_v1.0_2026-12-25.md`(메인 저장소 · 커밋 안 됨).
앞선 조사: `docs/planning/2026-12-19-infographic-auto-survey.md`.

## 의도
기사 초안을 쓰는 같은 AI 호출이 7가지 모양(막대 · 원 · 순위 리본 · 기둥 · 꺾은선 · 도넛 · 번호 목록) 가운데 맞는 그림을
0~2개 함께 만든다. 대표는 검수 때 필요 없는 그림을 ✕로 뺀다. 외신 기사도 넣는다(대표 답 2026-12-25).

## 하지 않는 것
새 AI 호출 · 새 저장 칸 · Firestore 규칙 변경 · 새 화면 문구 · "두 값의 차이" 모양 · [그림 제안 받기] · 검사 느슨하게 · 모델 바꾸기 ·
이름-숫자 짝 검사(알려진 한계 — 대표 검수가 맡는다).

## 설계
1. `functions/src/core/tioKnowledge.ts` `OUTPUT_SPEC` — infographic 줄을 7모양 자료 모양(한 모양 한 줄) + 언제 쓰는지 한 줄씩.
2. `lib/news/infographic.ts` `AI_INFOGRAPHIC_CHARTS` = 7가지 전부 · 새 `aiFigureAllowed`(서버 그물): 숫자 그림은 항목(꺾은선은 가로 칸) 2개 이상,
   번호 목록은 요점 3개 이상. `netTemplateBlocks` 가 이것을 쓴다(모양 틀림 · 3개째 · hero 는 지금처럼 뺀다). — 그물은 티오 판단(지시문 금지 규칙엔 서버 그물).
3. 외신 — `pressPrompt.ts` 출력 모양에 같은 그림 줄 + "출처로 글에 적은 숫자만". `pressReply.ts` 뼈대 검사는 첫 lead 와 끝 closer 사이에
   paragraph(1개 이상) · infographic 를 받고, 그림은 같은 그물로 거른다. 외신 [템플릿 다시 적용]은 지금처럼 AI 그림을 버린다.
4. `translateArticleCore.ts` 번역 지시문 — 꺾은선 points · series[].label, 번호 목록 items[].label · items[].text 를 옮길 글자로 적는다(맞추기 코드는 이미 받는다).
5. 편집기 `ArticleEditor.tsx` — 인포그래픽 · 요약 띠 조각 오른쪽 위 ✕(`newsdesk.close`), 동작 = `removeAt(i)`(− 와 같음 · 잠김도 같음).
6. 원장 D-172(네 줄) + D-159 아래 "바뀜" 한 줄 · CLAUDE.md 개정 이력.
7. 쓰기 토큰 — 고치기 전 · 후 진짜 AI(Haiku 4.5) 10건씩(합 20번 이하 · 1달러 안쪽). 실서비스 DB 에 저장하지 않음 · 키는 화면 · 기록에 보이지 않게.

## 접근
조사 보고서의 세 길(초안 안에서 함께 · 완성 기사를 다시 읽는 별도 호출 · 편집기 제안 단추) 가운데 대표가 첫째를 골랐다(지시서 §1).
