# NEWS-15 한국어 기사 엔트리 한글 이름 · 크라운 카드 언급 잠금 — 계획

**Goal:** 한국어판 기사에는 확인된 한글 이름만 쓰고, 두 조건이 찰 때까지 기사에서 크라운 카드를 말하지 않는다.
**Spec:** `outputs/prompts/PROMPT_ClaudeCode_NEWS-15_한국어기사엔트리한글이름·크라운카드언급잠금_v1.0_2027-01-01.md`(대표 확정)
**실행:** 이 창에서 차례로(지시서 "그대로 진행") · 시험 먼저.

## 확인한 사실(2027-01-02 실서비스 읽기)
- 문제의 초안 20270101-cfda57 은 재료에 "뷔 (공식 영어 이름: V)"가 있었다 — AI 가 제목 · 그림 · 다시 쓴 본문에서 영어를 골랐다 → 지시문만으로는 부족, 서버 그물이 필요하다.
- "48명"은 검사가 잡았고(빨강 6줄) 2027-01-01 19:18 KST 에 [경고 풀기]로 풀렸다 → 검사가 놓친 것이 아니다.
- 로그인 계정 최근 30일 30명 / 공개 대회 6개. Auth 계정 목록(무료)의 마지막 로그인 시각으로 센다 → Auto-STOP 해당 없음.

## 지킬 것
- 사실표 글자 · 무대 · 차트 · 카드 이름 · 원장 파일 불변. 음차 없음. 문체 층 3,000자 안. 잠금을 못 읽으면 잠김. 웹 검색은 D-170 월 한도 안.

## 일
1. `core/koNames.ts` — `hangulPart` · `englishInKo(text, pairs)` · `toKoreanNames(text, pairs, protect)` · `replaceName` (낱말 경계: TV · M/V 안의 V ×)
2. `core/officialNames/koNameCore.ts` — `resolveKoNames(entries, deps)`: 이미 한글 → 저장된 것 → 사전(한글 짝이 하나로 모일 때) → 웹 검색(AI 가 고른 짝이 한 결과 글에 "한글(영어)" 꼴로 나란히 있을 때만) → 없음. `koNameStore.ts` = `news_ko_names/{엔트리 id}`(못 찾음도 30일 기억)
3. 재료 · 문체 · 초안 · 다시 쓰기 · 다시 적용 · 사설 · 기획 · 외신(사전) 적용
4. 노랑 — `findKoNameIssues(d)` 를 `mergeProof` 에 더함 · `ProofFinding.name {en, ko}` · 고치기는 낱말 경계로
5. `core/newsCrownLock.ts`(판정 · 금지 줄 · 검사) · `newsCrownLockStore.ts`(세기) · `scheduleNewsAutoQueue` 맨 앞에서 하루 한 번
6. 빨강 `crown_card` — `checkPatchFor(opts.crownLocked)` · 잠금이 풀리면 다시 검사
7. 설정창 한 줄 · 편집기 경고 문구 3언어 · 규칙
8. 통합(에뮬레이터) · E2E 1440 · 390 · 쪽지 둘 · PR

## Review Focus (시험으로 못 박음)
- 같은 영어 이름의 다른 사람(사전에 한글 짝이 둘) → 고르지 않음
- "뷔(공식 영어 이름: V)" 를 고칠 때 "뷔(뷔)" 가 되지 않음
- 한 칸에 V 가 여러 번 + TV → V 만 모두 바뀜
- 잠금 문서가 없거나 깨짐 → 잠김
- 이름 찾기가 통째로 실패 → 초안은 그대로 만들어짐
