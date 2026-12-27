# DEADLINE-EXT-1 — 대회 마감 늘리기 (2026-12-26 · 대표 승인)

- 대회: "2027년이 가장 기대되는 K-pop 라이징 스타는 누구일까?" (`wnOUAYRlSph66q9ihguH`)
- 바꾼 것: 대회 문서의 `tournamentDeadline` 한 칸만 — 2026-12-28 12:21 KST → **2027-01-31 23:59 KST**
- 안 바꾼 것: 상태(그때 숨김 · 공개 [다시 보이기]는 대표) · 제목 · 엔트리 · 다른 대회
- 따라 바뀌는 서버 작업 없음(대회 문서 수정 트리거 없음 · 차트 · 마감 기사 · 영상 기록 정리는 매번 이 칸을 읽음)
- 확인: 다시 읽기 2027-01-31 23:59 KST · 차트 "토너먼트 마감 2027·01·31" (`차트_마감줄_2027-01-31.png`)

## 파일
- `백업_wnOUAYRlSph66q9ihguH_마감_2026-12-26.json` — 옛 값 · 새 값 · 되돌리는 명령
- `extend-deadline.cjs` — 대회 하나의 마감 칸만 바꾸는 스크립트. `--write` 없으면 읽기만. 쓰기 전 숨김 상태 · 옛 값 일치(`--expect-old`) 확인, 트랜잭션 안에서 다시 대조

## 쓰는 법 (열쇠는 저장소에 넣지 않는다)
```
FUNCTIONS_DIR=<저장소>/functions KEY_FILE=<운영자 열쇠 json 경로> node outputs/DEADLINE-EXT-1/extend-deadline.cjs <대회id> <새 마감 ISO> --expect-old <옛 ISO> --write
```
⚠ 이 스크립트는 숨김 상태가 아니면 쓰지 않는다. 공개 중인(active) 대회는 `--allow-public` 을 붙였을 때만 쓴다(DEADLINE-EXT-2 · 2026-12-27). 초안 · 끝난 대회는 표시가 있어도 멈춘다. 시험 = `lib/__tests__/ops/extendDeadlineGuard.test.ts`.
