# NEWS-3 PR 3b · 발행 전 검사(빨강 · 노랑) · 사설 · 기획 대화 · 설정창 서버 — 실행 계획

> 원장 D-126(Q) · D-127(R) · D-128(S). PR 3a(#202) 위에 쌓음 — #202 먼저 병합.

## 설계 (Claude Code 판단)
- Q 빨강: `newsCheck.findLangMismatch` — 꼭 같아야 하는 수(소수 · % · 세 자리 이상 · 만/억/천 단위 제외) · 한국어 판 영문 이름이 en · es 에도.
- Q 노랑: `core/newsProofCore`(바뀐 판만 · 지시 · 답 읽기 · 합치기 · 처리) · `onNewsCheck` 가 `runProofCheck`(Haiku 5.5 · 하루 200 · 실패 = unavailable) · 콜러블 `resolveNewsProof` · 규칙 `proofBlocked` 발행 조건.
- R: `core/newsPlanningCore` · 콜러블 start · send · draft · `news_planning`(관리자 읽기) · 상한 20 메시지 · 하루 5건 · 템플릿 editorial · feature · origin manual_planned.
- S: `newsPolicy` 줄 group · enabled · `LOCKED_RULES` · `config/newsTopics` · `news_settings_log` · 콜러블 get · saveNewsSettings · 자동 초안 몸통의 기사거리 문.
- 옛 기사: `news-check-backfill.mjs proof-list | proof-touch`.

## 시험
유닛(newsSettingsCore · newsProofCore · newsPlanningCore) · 통합(runner 기사거리 문) · 규칙(news-publish-gate 노랑 · news-planning) · E2E news3b-server(NEWS_DRAFT_AI=on) + 회귀 news0a · 1 · 2 · 3a.
