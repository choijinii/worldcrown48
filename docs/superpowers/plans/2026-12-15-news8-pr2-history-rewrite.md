# NEWS-8 PR 2 계획 — 저장 기록 · [다시 쓰기] 모든 초안

1. `lib/news/textHistory.ts`(20번 · 글이 바뀌었나 · 시각 · 기록 한 건 모양) + 유닛 → 함수 쪽 복사 목록에 더함.
2. RED → GREEN `functions/src/core/newsTextHistoryCore.ts`(바뀌기 직전 글 · 20번 넘으면 지움 · 기사 지우면 기록 지움) · 트리거 `newsTextHistory.ts`(기록 시각 = 문서 쓰기 시각).
3. RED → GREEN `functions/src/core/newsRewriteCore.ts`(판단 · 지시문 · 새 초안 + 옛 초안 보관 · 그림 · 띠 · 사진 남김) · 콜러블 `newsRewrite.ts`(한 트랜잭션).
4. 규칙 `news/{slug}/textHistory` 관리자 읽기 · 쓰기 없음 + 규칙 시험.
5. 화면: [기록 열기] · `HistoryPanel` · [이 저장으로 되돌리기] · [다시 쓰기] 칸 모든 초안 · 문구 §5 3 · 4번.
6. E2E `news8-history-rewrite`(1440 · 390) + 회귀(press2 · photo-all-articles · NEWS-4 PR 4b · NEWS-5 · NEWS-6 · NEWS-8 PR 1) · CI 단계.
7. 원장 D-162 · CLAUDE.md v2.38 · LANGUAGE.md §26 저장 기록.
