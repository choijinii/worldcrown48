# ENTRY-VIDEO-1 — 사라진 영상: 같은 엔트리의 영상만 바꾸기 (설계 · 2026-12-15)

지시서: `outputs/prompts/PROMPT_ClaudeCode_ENTRY-VIDEO-1_사라진영상_같은엔트리영상바꾸기_v1.0_2026-12-15.md`
조사표(실서비스 읽기 전용 · 2026-12-15 21:30 KST): 옛 영상 `QfxdhrQCYtA` 는 `contestants/eB8Evr4EFxXElMmXWykr.media.embed`
와 `ranking_cache/ELDhvFlYtUtt4KQwlKhr.rankings[].videoId` 두 곳에만 있다. 새 영상 `5TwNQx-2SuA` 는 worldcrown48.com 안에서 재생된다.

## 왜
엔트리(크루)는 같으므로 선택 기록 · 점수 · 순위를 지울 이유가 없다. 1위 엔트리가 재생되지 않으면 대회가 공정하지 않다.

## 목표 / 하지 않을 것
- 목표: 관리자 [영상 바꾸기] → 무대(진행 중인 판 포함) · 차트 · 피치 · 아레나 홈 · Record Room · 크라운 카드에 새 영상 · 새 썸네일.
- 하지 않음: 선택 기록 · Crown Score · 순위 · 지난 차트 기록 · 이름 · 칸 번호 변경. 내린 엔트리 되살리기. 이미지 대회. 자동 메일.
- 실패로 보는 것: 반쪽 상태(엔트리는 바뀌었는데 캐시나 기록이 옛것), 재생이 막힌 영상이 저장되는 것.

## 방법 (대표 결정 · 2026-12-15)
- 재생 구간 = (가): 관리자가 주소에 시작 시각(`&t=60s`)을 붙여 정하고, 없으면 0초부터 15초(D-12). 저장 전 미리보기에서 그 구간을 틀어 본다.
  (나) 킬링 파트 자동 추천은 저장 전에 구간을 볼 수 없어 쓰지 않았다.
- 화면 문구 = 지시서 3-1 승인 문구 여섯 개 그대로. 그 밖에는 이미 화면에 쓰는 승인 글자를 다시 쓴다(취소 · 사유 비었을 때 · 유튜브 주소 아님).
  그 밖에 새 글자가 필요하면 대표에게 묻는다. 관리자 화면은 한국어 전용이라 사전의 en · es 칸에도 같은 한국어 글자를 넣는다.

## 설계
1. 순수 판정 `functions/src/core/entryVideoChange.ts` — 거절: 없음 · 다른 대회 · 이미지 대회 · 내린 엔트리 · 사유 없음(300자 넘음) · 주소 형식 · 같은 영상 · 재생 불가(유튜브 판정 blocked 또는 없음). 성공이면 새 media(embed: videoId · start · end · sourceUrl · status)와 기록 모양.
2. 저장 `functions/src/core/entryVideoChangeStore.ts` — **한 트랜잭션**: 엔트리 media.embed 교체 · 기록 `entry_video_changes/{자동 id}` · 대회 `mediaTakedownAt`(열린 무대 · 표지가 엔트리를 다시 읽는 기존 신호 재사용) · 차트 캐시 그 줄 videoId. 카드 장수는 트랜잭션 전에 세어 기록 `rebake.total` 에.
3. 콜러블 `changeEntryVideo` — `requireAdmin` 첫 줄 · YouTube Data API videos.list 1유닛으로 존재 · 임베드 가능 확인(편집기 검수기와 같은 판정 `buildVerdicts`). 에뮬레이터 시험만 `YT_API_BASE` 가짜 서버.
4. 카드 다시 굽기 — 내리기의 쪽 단위 다시 굽기를 일반화해 재사용. 트리거 `onEntryVideoChange` 는 새 썸네일로 굽는다(onChampionConfirmed 와 같은 사진 고르기).
5. 화면 — `TakedownDialog` 영상 대회 줄마다 [영상 바꾸기](내린 줄에는 없음). 주소 칸 · 사유 칸 · 미리보기(썸네일 · 제목 · 그 구간을 실제로 트는 작은 플레이어). 서버 판정 blocked 또는 플레이어 오류(100 · 101 · 150)면 막힐 때 안내 + 저장 잠금.
6. 규칙 — `entry_video_changes` 관리자만 읽기 · 쓰기 없음.
7. 하루 한 번 알림 `scheduleVideoGoneCheck` — 진행 중인 영상 대회 엔트리를 oEmbed(무료 · 할당량 없음)로 확인, 404 · 401 이면 `admin_alerts` 에 한 번만(엔트리+영상 번호로 중복 막기). 자동으로 바꾸거나 내리지 않는다. 알림 제목 · 설명 글자는 대표 승인 뒤.
8. 원장 D-163(올리기 직전 번호 대조) — 대표 네 줄 결정.

## 빌더에게 남긴 것(티오 판단)
- 진행 중인 매치에서 그 엔트리 칸이 지금 화면에 있으면 그 자리에서 새 영상으로 갈아 끼워진다(기존 내리기 신호와 같은 동작). 대진 · 선택은 그대로.
- 저장 버튼은 플레이어가 "재생 중"까지 가길 기다리지 않는다 — 서버 판정 통과 + 플레이어 오류 없음이면 연다(시험에서 유튜브를 부르지 않기 위해).
