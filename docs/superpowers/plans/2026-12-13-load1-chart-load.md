# LOAD-1 차트 증분 집계 부하 시험 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 에뮬레이터에서 1,000 → 20,000판을 넣으며 발표(`publishTournament`)의 정확성 · 시간 · 메모리를 재고 보고서를 만든다.

**Architecture:** 순수 판 계획(`loadPlan.lib.mjs`) → 자식 프로그램 셋(심기 · 발표 재기 · 옛 방식 검산)을 지휘자(`run-load.mjs`)가 차례로 부른다. 발표 코드는 빌드된 `functions/lib` 를 그대로 쓴다. 보고서는 순수 함수(`report.lib.mjs`)가 만든다.

**Tech Stack:** Node 22+ ESM 스크립트 · firebase-admin(functions 쪽) · Firestore 에뮬레이터 · vitest · Playwright.

**Spec:** `docs/superpowers/specs/2026-12-13-load1-chart-load-design.md`

## Global Constraints
- 실서비스 접속 금지 — 모든 스크립트는 `FIRESTORE_EMULATOR_HOST` 가 없으면 멈춘다 · 프로젝트 id 는 `demo-` 로 시작해야 한다.
- 발표 코드 · 산식 · 화면 · 문구 수정 금지.
- 합격선: 발표 한 번 ≤ 270초 · 최고 메모리 ≤ 360MiB · 불일치 0 · 게스트 판 0건 반영 · 차트 기록 = 캐시 쓴 발표 수 · 기록 행에 voteCount · rate · videoId · imageUrl 없음.
- 함수 에뮬레이터는 띄우지 않는다(`votes` 생성 트리거 advanceRound 가 94만 번 돈다).

## Review Focus
1. 경계에 걸친 판 · 옮긴 판이 두 번 세어지거나 빠짐 → 검산이 엔트리별로 잡는다(Task 3 통합 시험).
2. 다시 세기가 예산 안에 안 끝날 때(recount-pending) 캐시가 옛 값으로 남음 → 지휘자가 도우미를 끝날 때까지 부르고 그 뒤 검산(Task 3).
3. 측정 프로그램 자신의 메모리(심은 데이터 · 검산)가 발표 메모리에 섞임 → 프로그램 분리(Task 2).
4. 에뮬레이터가 느려 시간이 부풀음 → 보고서에 읽은 문서 수를 함께 · 주의 줄(Task 4).
5. 계정 삭제 요청 시각과 가상 시계 어긋남 → 요청이 지워졌는지 검산 단계에서 확인(Task 3).

---

### Task 1: 판 계획 (순수)
**Files:** Create `scripts/load/loadPlan.lib.mjs` · Test `lib/__tests__/load/loadPlan.test.ts`
**Produces:**
- `rng(seed) → () => number` (mulberry32)
- `makeRun({contestantIds, userId, runIndex, isGuest, startMs, stepMs, seed, take?}) → Vote[]` — `Vote = {id, userId, runIndex, isGuest, round, matchId, contestantId, createdAtMs}` · 라운드 24·12·6·3·1 · 앞쪽 엔트리 0.7 기울기 · 결승은 4라운드 승자 3개 중 1개.
- `planStage({seed, tid, contestantIds, stage, runs, startMs, endAMs, relinkAtMs, endBMs}) → {parts:[Vote[],Vote[],Vote[]], relinks:[{anon, google}], counts}` — part0 = createdAt < endA · part1 = [endA, relinkAt) · part2 = [relinkAt, endB) · 섞기 비율: 게스트 10% · 그만둔 판 3% · 옮길 게스트 판 1% · 게스트로 시작해 로그인으로 끝낸 판 0.5% · 나머지 로그인(사람당 1~5판).
- [ ] 실패하는 시험: 46건 · 라운드별 건수 · 승자 연결 · 결승 3중 1 · 같은 씨앗 같은 결과 · 다른 씨앗 다른 결과 · 모든 createdAt < endB · 구간 나누기 · 옮김 판의 앞 조각은 anon+isGuest · 뒤 조각은 google+isGuest:false+createdAt ≥ relinkAt.
- [ ] 구현 → 통과 → 커밋.

### Task 2: 자식 프로그램 셋 + 지휘자
**Files:** Create `scripts/load/emu.mjs`(에뮬레이터 가드 · functions 쪽 admin) · `seed-load.mjs` · `measure-publish.mjs` · `verify-full.mjs` · `run-load.mjs`
- `measure-publish.mjs --tid --now --deadline [--helper] [--budget-ms] [--page]` → 한 줄 JSON `{log, peakRssMb, baseRssMb, peakHeapMb, writes, ms}` · 50ms 표본 · `WriteBatch.prototype._commit` 으로 쓴 문서 수.
- `verify-full.mjs --tid` → `{votes, mismatch:{rows, voteCounts, runsTotal}, guestRunsCounted, archive:{count, badKeys}, requestLeft, jobLeft}`.
- `run-load.mjs --stages 1000,5000,10000,20000 --seed 48 [--page N] [--budget-ms N] --out <dir>` → `result.json` · CSV · 결과 md.
- 사건: 5,000 단계 B 앞 계정 삭제 · 10,000 단계 B 앞 엔트리 내리기 · 끝에 창 안 마지막 발표 → pending 이면 도우미 반복.

### Task 3: 통합 시험 (에뮬레이터)
**Files:** Create `tests/load/chart-load.test.ts` · `vitest.load.config.ts` · package.json `test:load`
- 작은 규모 지휘자(stages 40,80 · page 200 · budget 1ms): 모든 발표 뒤 불일치 0 · 방식 순서(recount → increment … 삭제 뒤 recount … 마지막 final-recount 또는 pending → 도우미 완료) · 게스트 0 · 기록 수 = 캐시 쓴 발표 수.
- 그림자 비교 꺼짐: 49,999건 → shadow ≠ skipped · 50,000건 → skipped.

### Task 4: 보고서 (순수)
**Files:** Create `scripts/load/report.lib.mjs` · Test `lib/__tests__/load/loadReport.test.ts`
- `judgeRow(row) → {pass, reasons[]}` (270초 · 360MiB · 불일치 0) · `renderReport(result) → string` 맨 앞 쉬운 요약 표(단계 · 실행 시간(초) · 최고 메모리(MiB) · 불일치 수 · 합격/불합격 · 한 줄 해설) · `renderCsv(result)`.

### Task 5: E2E + 실측
**Files:** Create `e2e/emulator/load1-chart.spec.ts` · `scripts/load/run-load-e2e.sh`
- 스크립트: 에뮬레이터(auth · firestore · storage) 안에서 지휘자 → Playwright(load1-chart). `LOAD1_STAGES` 없으면 작은 규모.
- spec: 캐시 순서 = 옛 방식 · 화면 줄 수 · 첫 줄 Crown Score · 선택 수 숫자 없음 · 콘솔 오류 0 · 캡처 `outputs/load-1/chart-{폭}.png`.
- 실측 20,000판 → 결과 파일 · 사전 점검 표 · PR.
