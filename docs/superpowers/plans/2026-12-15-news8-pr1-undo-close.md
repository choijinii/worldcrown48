# NEWS-8 PR 1 계획 — 되돌리기 · 닫기 · 나가기 경고

1. RED 유닛 `lib/__tests__/news.deskUndo.test.ts` → GREEN `lib/news/deskUndo.ts`(removeWithUndo · restoreRemoved · pushUndo · removeLocked · isEditTarget).
2. RED E2E `e2e/emulator/news8-undo-close.spec.ts`(대표가 겪은 길 ① 먼저 · 옛 코드에서 실패 확인).
3. 문구 키 `newsdesk.undo.deleted` · `newsdesk.undo.do` · `newsdesk.close`(지시서 §5 1 · 2번 글자 그대로).
4. `InsertPanel` — InsertMenu · FigureForm · BandForm 오른쪽 끝 [닫기].
5. `ArticleEditor` — 되돌리기 목록 · 줄 · ⌘/Ctrl+Z · Esc · 바깥 누름 · 열린 조각 − 꺼짐 · beforeunload · 저장 · 기사 바꿈 · 다시 채움 때 비움.
6. GREEN E2E 1440 · 390 + 편집기 기존 E2E(NEWS-4 PR 4b · NEWS-5 · NEWS-6 · 외신 화면) 회귀.
7. 원장 D-161 · CLAUDE.md v2.37 · LANGUAGE.md §26 · 문서 · hex 검사.
