# NEWS-3 PR 3a · 결과 초안 시점 · 중간 기사(장기 1위 · 1위 독주) · 원칙 박기 — 실행 계획

> 지시서: `outputs/prompts/PROMPT_ClaudeCode_NEWS-3_초안시점·독주장기1위·원칙·발행전검사·사설기획대화_v1.0_2026-11-30.md` · 원장 D-123(N) · D-124(O) · D-125(P).
> 처음 값(대표 승인 11-30): 장기 1위 14번 연속 · 1위 독주 100점 이상 4번 연속 · 판 10 · 대회당 한 번.

## 설계 (Claude Code 판단 · 계획 단계 보고)
- 마감 결과 · 중간 기사 = 새 일정 함수 `scheduleNewsAfterChart`(09:15 · 21:15 KST). 차트 발표 함수 끝에 붙이지 않음(다시 세기 540초 예산 · 실패 격리).
- 순수 판단 `core/newsAfterChartCore.ts`(resultDue · longLeadStreak · runawayStreak · decideInterim · 설정 `config/newsInterim`) · 몸통 `newsDraftRunners.runAfterChart`.
- 마감 결과 origin = `event_deadline`(옛 첫 완주 `event_champion` 초안이 남아 있어도 막히지 않게) · template result. 중간 기사 template `streak` · `runaway` · origin `event_streak` · `event_runaway`.
- `onChampionForNews` 파일 · 내보내기 삭제(배포 때 함수 삭제 명령 따로) · `onChampionConfirmed`(크라운 카드) 그대로.
- 원칙: 사실표 36 · 37 · 2층 지침 3 · 승패 줄 · 3층 개막 · 결과 · 주간 · 칼럼 고침 + 장기 1위 · 1위 독주 장 · OUTPUT_SPEC 에서 stats · matchups 뺌 · 파이프라인이 두 블록을 뺌 · 생성 뒤 검사 `win_loss`(빨강 · 목록 `winLossWords.ts`).

## 할 일 (TDD)
1. 유닛 newsAfterChartCore(13/14 · 99/100 · 판 9 · 마감 조건) · tioKnowledge(37줄 · 지침 3 · 장 · OUTPUT_SPEC) · newsCheck(win_loss 걸림 / 안 걸림)
2. 통합 newsDraftRunners(runAfterChart 결과 1건 · 두 번 1건 · 옛 event_champion 있어도 · 시험 · 숨김 0 · 장기 1위 · 독주 경계 · stats 뺌) · newsAiSwitch(onChampionForNews 없음 · 일정 함수 시각)
3. E2E e2e/emulator/news3a-after-chart.spec.ts + CI 단계
4. 원장 · CLAUDE.md v2.18 · LANGUAGE.md · ND1 lite-spec
