# ENTRY-VIDEO-1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (native — 대표가 조사표 · 계획 페이지를 보고 재생 구간 (가)를 정함). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 관리자가 영상 대회 엔트리의 영상만 새 유튜브 영상으로 바꾸고, 기록 · 점수 · 순위는 그대로 두며 옛 영상이 어디에도 남지 않게 한다.

**Architecture:** 순수 판정(core) → 한 트랜잭션 저장(store) → 관리자 콜러블(어댑터) → 기존 내리기 창에 줄 버튼. 열린 화면 새로 읽기는 기존 `mediaTakedownAt` 신호, 카드 다시 굽기는 내리기의 쪽 단위 굽기를 일반화해 재사용.

**Tech Stack:** Next.js 14 · Firebase Functions v2 · Firestore · vitest(유닛 · 에뮬레이터 통합) · Playwright(에뮬레이터 E2E).

**Spec:** `docs/superpowers/specs/2026-12-15-entry-video-1-design.md`

## Global Constraints
- 승인 문구 6개 글자 그대로: 버튼 "영상 바꾸기" · 입력 칸 "새 유튜브 영상 주소" · 사유 칸 "바꾸는 사유 (필수)" · 막힐 때 "이 영상은 사이트 안에서 재생할 수 없어요. 다른 영상을 넣어 주세요." · 저장 "이 영상으로 저장" · 끝난 뒤 "영상을 바꿨어요. 기록과 순위는 그대로예요."
- 그 밖의 새 글자 금지(대표에게 물음). en · es 칸 = 같은 한국어.
- 재생 구간: 주소의 `t=`/`start=` 초, 없으면 0 → `resolveLoopRange`(15초 · 영상 길이로 접기).
- 사유 상한 300자(`MAX_REASON_LENGTH`). 색은 토큰만(raw hex 금지).
- votes · ranking_accum · tournament_runs · crown_cards 의 주인 · 일련번호에 쓰지 않는다.

## Review Focus
1. 주소에 시작 시각이 영상 길이보다 뒤 → 마지막 15초로 접힘(유닛 `entryVideoChange.test.ts` "start beyond duration").
2. 같은 엔트리를 두 번 바꿈 → 두 번째 기록의 옛 번호 = 첫 번째의 새 번호, 카드도 다시 구움(통합 "twice").
3. 차트 캐시에 그 줄이 없음(점수 0 엔트리) → 캐시는 그대로, 나머지는 성공(통합 "no cache row").
4. 재검사가 붙여 둔 `gone: true` · `status` 는 새 영상에 남지 않음(유닛 "drops gone/status").
5. 주소 칸을 고치는 중 이전 미리보기 판정이 늦게 도착 → 지금 주소의 판정만 반영(화면 — 요청 번호 비교, E2E 에서 두 주소 연속 입력).

---

### Task 1: 순수 판정 `planVideoChange`
**Files:** Create `functions/src/core/entryVideoChange.ts` · Test `functions/src/__tests__/entryVideoChange.test.ts`
**Interfaces — Produces:**
- `ENTRY_VIDEO_CHANGE_ERROR_CODES = { NOT_FOUND:"not_found", WRONG_TOURNAMENT:"wrong_tournament", IMAGE_TOURNAMENT:"image_tournament", TAKEN_DOWN:"taken_down", REASON_REQUIRED:"reason_required", BAD_URL:"bad_url", SAME_VIDEO:"same_video", NOT_PLAYABLE:"not_playable" }`
- `parseChangeUrl(url: unknown): { ok: true; videoId: string; startSec: number } | { ok: false }` (startSec 없으면 0)
- `planVideoChange(input:{tournamentId, contestantId, reason, byUid, nowMs, tournament, contestant, videoId, startSec, verdict: LinkVerdict}) → {ok:false, code} | {ok:true, embed:{videoId,start,end,sourceUrl,status}, record:{tournamentId,contestantId,name,oldVideoId,oldSourceUrl,newVideoId,newSourceUrl,start,end,reason,byUid,atMs}}`
- 판정 순서: not_found → wrong_tournament → image_tournament(mediaKind==="image") → taken_down(media.takedown) → reason_required → same_video → not_playable(verdict.status==="blocked" || !verdict.exists).
- [ ] 시험: 각 거절 코드 1개씩 · 성공 모양(`5TwNQx-2SuA` · t=60 · 길이 179 → 60~75 · sourceUrl `buildWatchUrl`) · 길이 179 · t=600 → 164~179 · `gone`/옛 status 없음 · warn(지역 차단)은 통과.
- [ ] 실패 확인 → 구현 → 통과 → 커밋.

### Task 2: 저장 + 다시 굽기 일반화 (에뮬레이터 통합)
**Files:** Create `functions/src/core/entryVideoChangeStore.ts` · Modify `functions/src/core/entryTakedownStore.ts`(쪽 굽기 일반화 `rebakeChampionCardsPage`) · Test `tests/rules/entry-video-change.store.test.ts` · Modify `firestore.rules`
**Interfaces — Produces:**
- `VIDEO_CHANGE_COLLECTION = "entry_video_changes"`
- `changeEntryVideo(db, deps:{nowMs, timestamp, verify:(videoId)=>Promise<LinkVerdict>}, input:{tournamentId, contestantId, url, reason, byUid}) → Promise<{changeId:string; cards:number}>` · 거절은 `EntryVideoChangeError(code)`
- `rebakeVideoChangePage(db, deps: RebakeDeps, changeId, pageSize=50)`; `RebakeDeps.render` 는 `(args) => Promise<Buffer> | Buffer` 로 넓힘(내리기는 그대로 동기 값).
- [ ] 시험: 성공 시 엔트리 embed · 기록 1건 · 대회 신호 · 캐시 그 줄만 새 번호(rank · crownScore · 세 비율 같음) · votes · ranking_accum 문서 그대로 · 거절이면 아무 문서도 안 바뀜 · 캐시 줄 없음 · 두 번 바꾸기 · 카드 n장 다시 굽기(`photoChangedAt` · `&v=`) · 다른 Champion 카드 그대로 · 규칙: 관리자만 읽기, 아무도 쓰기 못 함.
- [ ] `npm run test:rules -- entry-video-change` 실패 → 구현 → 통과 → 내리기 통합 시험도 그대로 통과 → 커밋.

### Task 3: 콜러블 · 트리거 · 가짜 API 자리
**Files:** Create `functions/src/changeEntryVideo.ts` · `functions/src/onEntryVideoChange.ts` · Modify `functions/src/youtubeGateway.ts`(에뮬레이터 전용 `YT_API_BASE`) · `functions/src/index.ts` · `scripts/e2e-emulator.sh`(YT_API_BASE=127.0.0.1:9314)
- 콜러블: requireAdmin 첫 줄 · secrets ADMIN_UID · YOUTUBE_API_KEY · verify = gateway.listVideos([id]) + buildVerdicts. 오류 → HttpsError(details.code).
- 트리거: 사진 = `championPhoto` + `fetchFirstThumb`(onChampionConfirmed 와 같음) · "render failed" 로그 문구 유지.
- [ ] `cd functions && npm test` · `npx tsc --noEmit` 초록 → 커밋.

### Task 4: 관리자 창 [영상 바꾸기]
**Files:** Create `lib/lab/videoChange.ts`(순수: 줄 버튼 보임 판정 · 미리보기 상태 · 저장 가능 판정) · `lib/lab/changeEntryVideo.ts`(콜러블 배선) · `components/admin/lab/VideoChangePanel.tsx` · Modify `components/admin/lab/TakedownDialog.tsx` · `lib/i18n/messages.ts` · Test `lib/__tests__/lab/videoChange.test.ts`
- `canSave({parse, verdict, playerError, sameAsCurrent}) → boolean`; 막힘 = verdict blocked/없음 또는 playerError ∈ {100,101,150}.
- 미리보기: `buildThumbnailUrl` · 제목(validateYouTubeLinks 판정) · 작은 플레이어(`start`~`end`).
- [ ] 유닛 실패 → 구현 → 통과 → `npm run typecheck` · `npm run check:hex` → 커밋.

### Task 5: 하루 한 번 사라진 영상 알림
**Files:** Create `functions/src/core/videoGoneCheck.ts`(순수: 대상 고르기 · oEmbed 상태 → gone 판정 · 알림 문서 id) · `functions/src/scheduleVideoGoneCheck.ts` · Modify `lib/admin/dashboard/alertTitle.ts` · Test `functions/src/__tests__/videoGoneCheck.test.ts`
- 대상: 마감 전 · mediaKind≠image · e2e≠true · 내리지 않은 엔트리. 404 · 401 = 사라짐, 그 밖(5xx · 429 · 네트워크) = 모름(알리지 않음). 알림 id `video_gone_{contestantId}_{videoId}` 로 한 번만.
- 알림 제목 · 설명 글자 = 대표 승인 대기(승인 전에는 이 Task 를 병합하지 않는다).

### Task 6: E2E · 원장 · PR
**Files:** Create `e2e/emulator/entry-video-1.spec.ts` · Modify `outputs/DECISIONS_결정원장_v1.0_2026-09-11.md`(D-163)
- 시험 대회(e2e:true · 영상)에서 관리자 [영상 바꾸기] → 무대(진행 중인 판 다음 화면) · 차트 · 피치 표지 · 크라운 카드 새 썸네일 · 바꾸기 전후 숫자 비교 표(증거 파일) · 막힘 세 경우(재생 불가 · 없는 영상 · 유튜브 아님) 저장 거절 · 화면 캡처.
- [ ] `bash scripts/e2e-emulator.sh e2e/emulator/entry-video-1.spec.ts` 초록 → 커밋 → PR.
