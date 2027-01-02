# NEWS-16 구현 계획 — 개인 대회 기사 "48명" 허용 · 세 비율 이름 율 · 률 둘 다 허용

**Goal:** 대표가 정한 두 가지를 검사 · 지시문이 따르게 한다(쪽지 D-191 · D-192).
**Spec:** `outputs/prompts/PROMPT_ClaudeCode_NEWS-16_개인대회기사48명허용·율률둘다허용_v1.0_2027-01-02.md`
**Architecture:** 대회 문서의 `entryUnit === "individual"` 하나로 가른다. 검사에는 `CheckOptions.personEntries`(기본 false)로, 지시문에는 `buildTioPrompt({ personEntries })`로 넘긴다. 초안에 단위를 따로 적지 않고 검사할 때마다 기사의 `tournamentId`로 대회를 읽는다 — 지금 대기함의 옛 초안도 새 규칙을 받는다.

## 접근 비교
- 검사할 때 대회를 읽기(고름) — 옛 초안도 맞고 대회 값이 하나뿐이다. 값 = 저장마다 문서 한 번 읽기.
- 초안에 단위를 적어 두기 — 읽기는 줄지만 옛 초안 · 손으로 만든 초안엔 값이 없어 빨강이 남는다.

## Global Constraints
- 값이 없거나 읽지 못하면 지금 그대로 빨강(지어서 정하지 않는다 — §12).
- 비정본 이름(점유율 · 선택 비율 · 승률 · 득표율 · 1등 비율) 그대로 · NEWS-15 규칙 그대로 · 화면 문구 0 · 원장 파일 0.

## Review Focus
1. "우승률" 안의 "승률"이 걸림 → 걸리지 않아야 하고, 따로 쓴 "승률"은 걸려야 한다.
2. 이미 빨강이 적힌 옛 초안 — 글을 안 바꾸고 저장해도 빨강이 사라진다.
3. "참가자 48명" — 개인 대회에서도 "참가자"는 걸린다.
4. 대회 둘 이상을 고른 기획 기사 — 이어진 대회가 없으므로 지금 그대로.
5. 맞춤법 AI 가 지시를 어기고 율 ↔ 률만 바꾸라고 답함 → 서버가 버린다.

## Tasks
1. `core/newsPersonEntries.ts` — `isPersonTournament(t)` · `PERSON_COUNT_LINE` · `loadPersonEntries(db, article)`. 시험 `newsPersonRates.test.ts`.
2. `newsCheck.ts` — `findForbidden(lang, text, personEntries)` · `findWrongNumbers(text, personEntries)` · `checkDraftText(d, personEntries)` · `RATE_NAMES.ko` 줄 삭제 · 승률 앞 "우" 제외 · `findRateClaims` 률 = 율. `displayTerms.sameRateSpelling`. `newsDraftAssembly` 숫자 칸 라벨.
3. `newsCheckState.ts` — `CheckOptions.personEntries` · 낡은 경고가 있으면 다시 검사.
4. `tioKnowledge.ts` 30번 · 문체 줄 · `buildTioPrompt` · `newsPrompts` · 실행기 넷 · 다시 쓰기 · 다시 적용 · 기획 · 발행 · 고친 판 · `onNewsCheck` 연결.
5. `newsProofCore.ts` — 찾지 말 것 + 그물.
6. 통합(에뮬레이터) · E2E · 쪽지 둘 · CLAUDE.md 본문 · LANGUAGE.md.
