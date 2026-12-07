# LANDING-1 설계 — 랜딩 페이지(반달 교대) · 2차 베타 신청 · 사전 등록 창구

- 날짜: 2026-12-06 · 가지: `feat/landing-1` · 대표 승인: 2026-12-06(설계 보고 승인 + 고침 2건)
- 지시서: `outputs/prompts/PROMPT_ClaudeCode_LANDING-1_랜딩페이지·반달교대·2차베타신청창구_v1.0_2026-12-06.md`
  (저장소에 없음 — 대표 폴더 `/Users/jinii/Projects/worldcrown48/outputs/prompts/` 에서 읽기만)
- 시안 원본: 대표 폴더 `outputs/landing-captures/_system/final/{Main,L1-post,Cinema,Cinema-post}.dc.html`
- 그림 재료: 대표 폴더 `outputs/landing-captures/_system/assets/` (20장 · 약 1MB · `geo.json`)

## 1. 왜

2차 베타 신청이 0명이었던 까닭은 사이트에 신청 입구가 없어서다. 런칭 뒤 첫 화면을 피치가 아니라
랜딩 페이지로 바꾼다. 랜딩의 역할 셋: ① 인기 매치를 맨 앞에 두어 바로 참가 ② 이벤트 창구(지금은
2차 베타 신청) ③ 친절한 안내. 런칭 전에는 `/launch` 가 같은 랜딩으로 사전 등록 + 2차 베타 신청을
함께 받는다.

## 2. 목표 · 하지 않는 것 · 실패로 치는 것

**목표**
- `/` 와 `/launch` 가 같은 랜딩을 그린다. 런칭 시각 전 = 박스 2개, 뒤 = 2차 베타 박스 1개.
- 피치는 `/pitch`(대표 확정 2026-12-06).
- 반달 교대: 한국 날짜 1~15일 = 1번 "떠오르는 매치", 16일~말일 = 2번 "영화관 스크린". 서버가 정한다.
- `/apply` → 신청 박스로 바로.
- 2차 베타 신청이 서버 함수로 저장된다.
- 화면 문구는 지시서 §5 표 그대로(대표 승인본).

**하지 않는 것(지시서 §6 + 대표 고침)**
- **[모든 대회 보기] 단추는 만들지 않는다**(대표 2026-12-06 — 시안 · 승인 문구에 없음. 지시서 §4-1 의 그 문장은 실수). 피치로 가는 길은 런칭 뒤 메뉴바 하나.
- 배너 자리 없음(결정 B). 엔트리 이름을 화면에 쓰지 않는다.
- 네이비 배지 지급 · 명단 로그인 통과(`config/betaAllowlist`) · `/beta` 화면 · 피치 안쪽 · 매치 무대는 고치지 않는다.
- `lib/launch/launchAt.ts` 값은 고치지 않는다(이미 `2026-12-10T00:00:00+09:00` — 지시서의 "아직 11/26" 은 낡은 정보).

**실패로 치는 것**
- 첫 그림이 깜빡이며 시안이 바뀜(클라이언트에서 시안을 정하면 안 된다).
- 랜딩을 여는 것만으로 익명 계정이 생김(원장 D-41 · `anonCreationSites.test.ts`).
- 2번 스크린이 서로 겹침(이웃 스크린 틈 0 ± 1px).
- 런칭 뒤 `/` 의 메뉴바가 1번의 제목 · VS, 2번의 머리글을 가림(대표 요청 — 1440 · 390 캡처로 확인).
- `MARKETING_PENDING` 이 남은 채 병합.

## 3. 방법 (고른 것과 버린 것)

- **고른 것 — 서버 컴포넌트 하나 + 순수 함수들.** `components/landing/LandingPage.tsx`(서버)가 요청마다
  시각 · 쿼리 · 쿠키를 읽어 `phase`(런칭 전/뒤) · `variant`(1/2) · `pickMode`(arena/scroll) · `beta2Open` 을 정하고
  아래 클라이언트 부품에 값으로 내려 준다. 판단은 전부 `lib/landing/*.ts` 순수 함수(유닛 테스트).
- 버린 것 ① middleware 가 `/` 를 `/landing/1|2` 로 rewrite — 주소가 늘고 캐시 · 사이트맵이 복잡해진다.
- 버린 것 ② 클라이언트에서 날짜로 정하기 — 첫 그림이 깜빡인다(지시서 금지).

**PR 나눔(지시서 §7)**
- **PR A**: 주소(`/` · `/launch` 랜딩, `/pitch`, `/apply`) · 반달 교대 함수 · 박스 · `registerBeta2` · 1번 시안 · 분석 · E2E.
- **PR B**: 2번 시안 · 휴대폰 끌기. PR A 에서는 `LANDING_READY_VARIANTS = [1]` 상수로 2번 요청(날짜 · `?landing=2`)을
  1번으로 돌린다. PR B 가 `[1, 2]` 로 바꾼다.

## 4. 주소

| 길 | 런칭 전 | 런칭 뒤 |
|---|---|---|
| `/` | 커튼이 `/launch` 로(통과 쿠키면 랜딩 런칭 전판) | 랜딩 런칭 뒤판 |
| `/launch` | 랜딩 런칭 전판(메뉴바 숨김 — 지금 그대로) | 랜딩 런칭 뒤판(canonical = `/`) |
| `/pitch` | 커튼(자동 — 허용 목록에 없음) | 피치(`components/pitch/PitchPage`) |
| `/apply` | 307 → `/launch#beta` | 307 → `/#beta` |

- "런칭 전/뒤" = `Date.now() < curtainLaunchAtMs(env)`(기존 함수 그대로 · `LAUNCH_CURTAIN` 스위치와 무관).
- `/apply`: middleware 맨 앞에서 처리(커튼보다 먼저 — 따라서 커튼 허용 목록 함수는 안 바꿔도 지나가지만,
  `isCurtainExempt` 에도 넣어 통합 시험으로 고정). 쿼리 그대로, `X-Robots-Tag: noindex, nofollow`.
  2차 베타가 닫힌 뒤(`beta2Open=false`)에는 조각(`#beta`) 없이 랜딩 맨 위로.
- `/` 를 "대회 목록"이라는 뜻으로 가리키던 링크는 `/pitch` 로: `lib/layout/navMap.ts` pitch 항목 ·
  `lib/dev/devNav.ts` · `lib/banner/bannerSlot.ts` arena-side-recommend · `components/locker/LockerCards.tsx` CTA ·
  아레나/차트/챔피언 화면의 "돌아가기" 링크 중 **글자가 대회 목록을 뜻하는 것만**(글자를 읽고 판단 — 보고에 목록).
  로고 · 계정 삭제 뒤 이동 · 관리자 가드 · `/beta` 입장 단추는 `/`(첫 화면) 그대로.
- 사이트맵(`lib/seo/sitemapEntries.ts`): `/pitch` 추가(3언어). `/apply` 는 비공개 길(`isPrivatePath`)에.
- `/pitch` 는 자기 metadata(지금 루트 레이아웃의 피치 설명)를 갖고, 루트 `/` metadata 는 랜딩 설명으로.
  문구는 지금 `/launch` 레이아웃의 것을 쓴다(새 대외 문구를 짓지 않는다).

## 5. 판단 함수 (`lib/landing/`)

- `kstDayOfMonth(nowMs): number` — UTC+9 로 옮긴 날짜의 일.
- `landingVariant({ nowMs, query, ready }): 1 | 2` — `query` 가 `"1"`/`"2"` 면 그것, 아니면 1~15 → 1 · 16~ → 2.
  결과가 `ready` 에 없으면 1.
- `landingPhase(env, nowMs): "pre" | "post"`.
- `beta2CloseAtMs(env)` — `BETA2_CLOSE_AT`(기본 `2026-12-20T23:59:59+09:00`, 못 읽으면 기본값) · `isBeta2Open(env, nowMs)`.
- `pickMode(...)`: 그 요청이 `/arena/x` 로 갔을 때 커튼에 걸리면 `"scroll"`, 아니면 `"arena"`.
  기존 `shouldCurtain` 을 그대로 부른다(베타 통과 쿠키 `wc48_beta` 는 서버에서 `verifyBetaPass` 로 확인 — 미리 보기 쿠키 ·
  심사 쿠키 · 커튼 꺼짐도 같은 규칙으로 자연히 arena). `"scroll"` 일 때 2차 베타가 닫혀 있으면 사전 등록 박스로.
- `applyRedirect(url, env, nowMs): URL` — §4.
- 2번 시안 수식(PR B): `screenPose(i, o)` → `{x, z, rotY, opacity, zIndex, brightness}` — 시안 `renderVals` 그대로
  (N=8 · 46° · R=683 · 불투명 2.0~2.3 · 밝기 `max(.6, 1-.18a)`), `cursorSpeed(p)` — ±10% 안 0, 밖 `sign×(d-.1)×3.2`, 떠나면 .07.
  유닛: 이웃 스크린 모서리 틈 0 ± 1px.

## 6. 대표 매치 설정 (`content/landing/matches.ts`)

```ts
{ order: 1, tournamentId, title: {ko, en, es},
  art: { fA, fB, bA, bB, s }, geo: { A: {w,l,t}, B: {w,l,t} }, glow: "var(--landing-glow-1)" }
```
- 그림: `public/landing/m{n}/{fA.webp,fB.webp,bA.jpg,bB.jpg,s.jpg}`. 원본 캡처 png 는 넣지 않는다.
- `tournamentId` 는 실서비스 Firestore 에서 지시서 §4-3 제목으로 찾는다. 못 찾거나 여럿이면 **지어내지 않고** 보고.
  en · es 제목 = 대회 문서 제목(3번처럼 화면 제목이 다르면 ko 는 설정 파일 값, en · es 는 대회 문서 것 — 보고에 적는다).
- 읽는 함수는 4개 · 순서 1~4 · 3언어 제목 채움을 검사(유닛).

찾은 값(2026-12-06 · 실서비스 `tournaments where status == active` · 4개 모두 하나씩):

| 순서 | tournamentId | ko(화면 제목 — 승인본) | en · es(대회 문서 `titleI18n`) |
|---|---|---|---|
| 1 | `XxMGGw1EXxMyh5wXW25N` | K-pop의 전설이 될 최고의 무대를 연출한 팀은 누구? (대회 문서 ko 는 "…최고의 무대! 그 주인공이 될 팀은?" — 다름) | The Greatest Stage to Become a Legend in K-pop! Which Team Will Be the Star? · ¡El mejor escenario que se convertirá en una leyenda del K-pop! ¿Cuál será el equipo protagonista? |
| 2 | `XF9qSbsbpxibPjye3Tf8` | 4·5세대 아이돌 중 올 한 해 최고의 퍼포먼스를 보여준 아티스트는 누구일까? (같음) | Who is the 4th and 5th generation idol that showed the best performance this year? · ¿Cuál es el artista que ha mostrado la mejor performance en el 2026 entre los ídolos de 4ª y 5ª generación? |
| 3 | `OvXFybCuEUxXQZQCls9G` | 2026년 가장 많은 사랑받은 남자 아티스트에게 크라운을! (대회 문서 ko 는 뒤에 "(솔로·그룹 멤버 포함)" — 다름) | Crown the Most Beloved Male Artist of 2026! (Solo Artists & Group Members Included) · ¡Coronemos al artista masculino más amado de 2026! (Incluye miembros solistas y grupos) |
| 4 | `ELDhvFlYtUtt4KQwlKhr` | 올 한 해 가장 빛난 K-pop 댄스 크루는 누구일까? (같음) | Which K-pop dance crew shined the brightest this year? · ¿Cuál fue el crew de danza K-pop más brillante de este año? |

## 7. 화면

공통 뼈대(위 → 아래): [머리] → 장면(1번 또는 2번) → 큰 제목 + 박스 → 소개.
- 머리: 메뉴바가 숨겨진 때(런칭 전 커튼 · `hideNavOnLaunch`)만 시안의 머리(로고 + 언어 바꾸기)를 그린다.
  메뉴바가 보이는 때(런칭 뒤 · 통과 쿠키)는 메뉴바가 머리다. 언어 바꾸기는 기존 언어 토글 부품을 쓴다.
- 바탕 `--color-bg-void` · 랜딩은 다크(시안 확정본).
- 색: raw hex 금지. 시안의 매치별 배경 빛 4색 등 토큰에 없는 값은 `app/globals.css` 에 `--landing-*` 토큰으로 더한다.
  이미 있는 토큰과 같은 값은 그 토큰(`--color-gold` · `--color-text` · `--color-text-sub` · `--color-bg-default` · `--color-bg-soft`).

**1번 "떠오르는 매치"** (`components/landing/RisingMatch.tsx` + CSS Module)
- 무대 1440×800, 1440 보다 넓으면 가운데 멈춤. 좁으면 통째로 줄임(비율 유지 — CSS 로 계산, 안 되면 ResizeObserver).
- 겹 · 자리 · 키프레임(`bg · fg · tt · vz · t0~t3 · tn`) · 32초 · 지연 8초씩 = `Main.dc.html` 값 그대로.
  엔트리 그림 자리: A `left = geo.l + 80`, B `left = geo.l`, 둘 다 `top = geo.t + 260`(시안에서 확인).
- [참가하기] 320×56. `pickMode` 가 arena 면 `/arena/{id}` 링크, scroll 이면 `#beta` 로 부드럽게 스크롤.
- 마우스 올리면 멈춤. `prefers-reduced-motion` 이면 1번 매치를 움직임 없이 그대로.
- VS = `--font-display` · 기울임 · 700 · 대문자 · `--color-gold` · `--arena-vs-shadow`.
- 작은 그림 4장 = `s.jpg`. 지금 매치만 금색 테두리 · 불투명.

**2번 "영화관 스크린"** (PR B · `components/landing/CinemaScreens.tsx`)
- 스크린 580×326 × 8 · `perspective 1100px` · `perspective-origin 50% 70%` · 최대 너비 1920.
- requestAnimationFrame 으로 `o` 를 흘린다(시안 `componentDidMount` 값). 리액트 state 가 아니라 ref + style 직접 갱신.
- 휴대폰: 끌기 = 커서 이동과 같은 효과. `prefers-reduced-motion` 이면 멈춘 채.
- PR B 에서 정한 것(시안에 없는 부분 · 코티오 판단 — 대표 눈검사 때 확인):
  - 좁은 화면: 스크린 무대만 비율을 지켜 줄인다. 가운데 스크린이 화면 너비의 86% 를 넘지 않게(배율 = 화면 너비 ÷ 674).
    스크린 안 제목 · "참가하기 →" 글자는 줄어든 만큼 키워 화면에서 12px 아래로 내려가지 않게 한다. 누르는 자리는 스크린 전체.
  - 끌기: 손가락이 움직인 만큼 스크린이 따라 돈다(화면에 보이는 스크린 한 장 너비 = 한 칸). 손을 떼면 다시 천천히 흐른다.
    8px 넘게 끈 뒤의 누름은 스크린을 누른 것으로 치지 않는다. 세로로 미는 것은 페이지 스크롤.
  - 움직임 줄이기: 스스로 흐르지 않고 마우스를 따라 돌지도 않는다. 끌기(마우스 포함) · 키보드 초점으로는 돌릴 수 있다.
  - 키보드: 초점이 온 스크린을 한가운데로 옮긴다 — 가려진 스크린까지 차례로 닿는다.
  - 장면만 1920 까지 넓어지고(`.sceneWide`) 박스 · 소개는 1440 그대로.

**박스** (`components/landing/SignupBoxes.tsx`)
- 큰 제목 → 박스(금색 선만 · 면색 없음) → 런칭 전 2칸(왼쪽 2차 베타 `id="beta"` · 오른쪽 사전 등록 `id="preregister"`),
  런칭 뒤 1칸. 좁은 화면은 한 줄에 하나. `beta2Open=false` 면 2차 베타 박스 없음.
- 런칭 뒤 1칸의 모양(`L1-post.dc.html`): 박스 최대 너비 1040 · 가운데 · 가로 배치(간격 48) —
  왼쪽(늘어남)에 제목 · 첫 줄 · 특권 · 참여 순서, 오른쪽(너비 400 · 세로 가운데)에 마감 · 이메일 칸과 단추.
  좁은 화면에서는 세로로 쌓는다.
- 런칭 전에 2차 베타만 닫힌 경우(12/20 뒤 · 지금 일정으로는 생기지 않음) = 사전 등록 박스 하나를 2칸 격자의 한 칸 너비로 가운데.
- 사전 등록: 기존 `WaitlistForm` 의 동작(등록 함수 · utm · lang · 분석 동의 문 · 보관 기간 글)을 그대로 쓰고 모양만 박스 안에 맞춘다.
  `waitlist_submit` 에 `variant` 만 더한다. 기존 `prereg1-waitlist` E2E 의 testid 는 지킨다.
- 2차 베타: `Beta2Form` — 이메일 칸 + 단추 + 동의 한 줄(지시서 §4-8 문구). 상태 안내는 `launch.waitlist.*` 중 뜻이 맞는 것
  (`success` · `errDuplicate` · `errInvalid` · `errRateLimited` · `submitting`)을 다시 쓴다. 어떤 키를 썼는지 사전 점검 때 보고.
  맞지 않는 자리는 `MARKETING_PENDING`.

## 8. 서버 — `registerBeta2`

- `functions/src/core/beta2Core.ts`: `waitlistCore` 의 정규화 · 형식 · utm · lang 함수를 다시 쓴다.
  문서 ID = sha256(메일). 저장 `beta2Applicants`(시험 메일 `@wc48.test` → `beta2Applicants_test`):
  `{ email, lang?, first_utm_source?…first_utm_term?, createdAt }`. 있으면 `duplicate`. 선착순 번호 없음(트랜잭션 `create` 하나).
- `functions/src/registerBeta2.ts`: `registerWaitlist` 와 같은 어댑터(공개 호출 · IP 해시 속도 제한 `WAITLIST_RATE_LIMIT` 값 · 메일을 로그에 안 남김).
- 함수는 마감 시각을 보지 않는다 — 닫기는 화면(환경 변수 `BETA2_CLOSE_AT`)만. ~~명단 로그인 통과에 자동으로 넣지 않는다.~~ → BETA-GATE-2(원장 D-130 · 2026-12-07)로 바뀜: 신청이 저장되면 통과 명단 `config/betaAllowlist` 에 더한다.
- `firestore.rules`: `beta2Applicants` · `beta2Applicants_test` 를 `allow read, write: if false` 로 분명히 적는다
  (기본 거부가 이미 막지만 뜻을 적는다). CARD-NO-1 도 이 파일을 고친다 — 나중에 병합하는 쪽이 최신 main 에 맞춘다.
- 클라이언트 `lib/landing/beta2Submit.ts` = `waitlistSubmit.ts` 와 같은 꼴.
- 병합 뒤 배포: 함수 `registerBeta2` + 규칙(코티오).

## 9. 분석

`track()`(분석 동의 문 통과): `landing_view {variant}` · `landing_pick {variant, order, tournament_id}` ·
`beta2_submit {variant}` · `waitlist_submit {variant …기존}`.

## 10. 시험 (지시서 §11 — 필수)

- **유닛**: §5 함수 전부(15/16일 · 말일 · UTC 자정 근처 KST · 쿼리 강제 · ready 밖) · `applyRedirect`(utm 유지) ·
  `beta2Core`(형식 · 중복 · 시험 도메인 · utm) · 속도 제한 값 · 매치 설정 · (PR B) 스크린 틈.
- **통합**: 커튼(`/apply` · `/launch` 유지 · `/pitch` 는 커튼) · `tests/rules`(클라이언트가 `beta2Applicants` 읽기 · 쓰기 불가) ·
  `anonCreationSites` 통과 · `MESSAGES` `landing.*` 3언어 채움 · 금지 낱말 · 사이트맵(`/pitch` 있음 · `/apply` 없음).
- **E2E**(Playwright · 에뮬레이터 + 로컬 서버 — 실서비스 아님): 지시서 §10-2 의 길 전부 +
  **런칭 뒤 `/` 메뉴바가 장면을 가리지 않음(1440 · 390 캡처)**. `playwright.curtain.config.ts` 처럼 런칭 전 · 뒤 서버를 따로 띄우고,
  저장 확인은 `scripts/e2e-emulator.sh` 판에서. 새 워크플로 `landing-1-e2e.yml`. 기존 `curtain-1` · `prereg1` · `nav1` · `pitch` 시험은
  새 주소에 맞게 고친다.
- `npm run check:hex` · `npm run check:docs` · 타입 검사 · 빌드.

## 10-1. 검토에서 나온 것 (코티오가 정함 — 사전 점검 때 대표께 보고)

- **2차 베타 동의 한 줄 = 읽는 글**(체크 칸 아님 · 지시서 "동의 한 줄"). 보관 기간 · 삭제 요청 줄은 2차 베타 박스에 넣지 않는다
  (승인 문구에 없음 — 새 대외 문구를 짓지 않는다. 필요 여부는 보고).
- **사전 등록 박스의 글자 = 지시서 §5**(단추 "사전 등록" · 칸 "이메일 주소"). 옛 머리글(`launch.waitlist.head`)은 박스에서 뺀다.
  스팸 없음 · 보관 기간(D-57) · 삭제 요청(D-60) 줄은 남긴다.
- **런칭 뒤 2차 베타가 닫히면**(12/21~) 박스 없이 큰 제목과 소개만 남는다.
- **휴대폰 1번 무대**: 지시서 §4-7 그대로 통째로 줄인다. 390 폭에서 배율 0.27 → [참가하기]가 약 87×15px, 제목 약 9px 로
  누르기 · 읽기 어렵다. 지시대로 만들고, 390 캡처와 함께 대표께 보여 드리고 여쭌다(줄인 무대 아래에 제 크기 제목 · 단추를 따로 두는 안).

## 11. 만드는 사람에게 남긴 것

- `WaitlistForm` 을 박스 모양으로 바꾸는 방법(속성 추가 / 감싸기).
- 1번 무대를 줄이는 CSS 기법.
- 옛 Launch Pad 부품(`LaunchHero` · `LaunchIllustration` · `FeaturedTournament` · `SNSLinks` · `LaunchBanner`)은 `/launch` 에서
  더 그리지 않는다. 파일은 다른 곳에서 안 쓰이면 지운다(관련 시험 · 문구 키 · 배너 자리 `launch-below` 포함 — 지울 때 보고에 목록).

## 1번 휴대폰 배치 (대표 2026-12-06 · 클로드 디자인 시안 M-mobile.dc.html)

- 좁은 화면(장면 폭 640 이하): 장면(배경 · 엔트리 · VS)만 위에 잘라 넣는다 — 390 폭에 높이 260 · 무대 0.42 배 · 위로 40 올림(폭이 달라지면 같은 비율).
- 그 아래로 제목(21px) → 폭 전체 노란 [참가하기](높이 52 · 17px) → 작은 그림 4장(80×45 · 사이 10 · 번호 글자 없음).
- 판단: 시안은 제목 두 줄 기준 고정 자리(82 · 148)다. 제목이 세 줄인 언어 · 매치에서 단추와 겹치지 않게 아래 묶음은 흐름 배치로 두었다(두 줄일 때 시안 자리와 같다).
- 판단: 640 이라는 경계는 시안에 없다(시안은 390 한 장). 태블릿 세로(768~)부터는 컴퓨터 배치.
- 컴퓨터 배치는 값 그대로 — 제목 · [참가하기] · 작은 그림을 장면 밖 겹(`.info`)으로 옮겼을 뿐 자리 · 크기는 같다(E2E ㉓).
- 2번 휴대폰 끌기 = 손가락이 움직인 만큼 따라 도는 방식으로 확정(대표 2026-12-06). 컴퓨터는 커서 자리에 따라 빨라지는 방식.
