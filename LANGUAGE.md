---
## ⛔ IMMUTABLE TERMINOLOGY RULE — 절대 불변 용어 규칙

> **RULE 1: NEVER change or overwrite an established term definition.**
> **RULE 2: When a new concept arises, CREATE A NEW TERM. Do NOT redefine existing terms.**
>
> 이 규칙은 모든 에이전트, 모든 세션, 모든 기여자에게 예외 없이 적용된다.
> 기존 용어를 임의로 변경하면 전체 모듈과 AI 뉴스 생성 전반에 연쇄 오류가 발생한다.
> 새 개념이 필요하면 → 이 파일 하단 "신규 용어 추가" 섹션에 새 항목을 작성할 것.

---

# WorldCrown48 (월크48) — 공식 용어 정의서 (LANGUAGE.md)

**이 파일의 목적:** Claude Code 에이전트, 개발자, 기획자가 동일한 언어로 소통하기 위한 월크48 프로젝트의 **단일 진실 공급원(Single Source of Truth)** 용어집입니다.

- 모든 코드의 변수명·함수명·DB 컬렉션명은 이 파일의 English Term을 기준으로 합니다.
- 유의어 사용을 금지합니다. 아래 정의된 용어만 사용하세요.
- 새로운 용어가 필요할 경우 이 파일에 먼저 등록하고 사용하세요.

---

## 1. 핵심 역할(Role) 용어

⚠️ 가장 중요한 구분입니다. 세 역할을 절대 혼용하지 마세요.

| **한국어** | **English (공식)** | **코드 변수명** | **표시 용어(Display) ko / en / es** | **정의** |
| --- | --- | --- | --- | --- |
| 시스템 관리자 | **System Admin** | role: 'admin' | (독자 노출 없음 — 관리자 전용) | 월크48 플랫폼 전체를 운영·관리하는 사람. DB 접근, 유저 관리, 플랫폼 설정 등 최상위 권한 보유. MVP에서는 대표님 본인. |
| **대진을 만든자** | **Tournament Host** | role: 'host' | (미확정 — 다음 결정 세션 이월) | **대진(Tournament)을 생성하고 운영하는 사람.** 본인이 만든 대진의 Tournament Deadline 설정, 대진 공개/비공개 권한 보유. MVP에서는 System Admin만 Host가 될 수 있음. MVP 이후 일반 유저도 Host가 될 수 있도록 확장 예정. |
| 투표 참여자 | **Voter** | role: 'voter' | **팬 / Fan / Fan** | 대진에 참여하여 투표하는 일반 사용자. 계정당·대회당 하루(KST) **5판**까지 참가 가능(일일 판 한도 — §2 참조). |

### 표시 용어(Display Term) 층 — v2.0 (2026-08-06 대표 확정)

> **정의를 바꾸는 것이 아니다.** 공식 용어(English Term)·코드 변수명·DB 필드는 위 표 그대로 불변이며
> (RULE 1), **독자에게 보이는 텍스트에서만** 아래 표시 용어로 부른다. 즉 한 개념에 두 층이 있다:
> 시스템 층(`Voter`, `voterId`, `role:'voter'`) / 표시 층(팬 · Fan).

| 적용 | 규칙 |
| --- | --- |
| **적용 대상** | 독자·사용자가 읽는 모든 텍스트 — 뉴스 기사 본문, 동의창·안내 문구 등 |
| **비적용(원어 유지)** | 코드 식별자·DB 필드·컬렉션명(`voterId`·`role:'voter'`·`voter_*`), 코드 주석, 관리자 전용 화면(Admin Dashboard KPI 카드), 문서의 공식 용어 표기 |
| **~~⚠️ 의도된 예외~~ 폐기** | ~~닉네임이 없는 사용자의 기본 표시 이름은 "Voter" 유지~~ → **Voter 예외 폐기 → 팬 / Fan (2026-09-24 대표 · D-32).** `UserDropdown`·`UserAvatar` 기본 표시 이름에 적용 |
| **원어 유지 고유명사** | Tournament · Contestant · Match · Champion · Crown Card 등 §10 번역 불가 목록은 그대로 노출 (이 층의 적용 대상 아님) |

**지표 표기:** `Voter Count`(§13, 참여자 수)의 **기사·독자 노출 표기 = "참여 팬 수" / "Fan Count"**.
예: "1,200명의 팬이 함께했다". 개념 정의와 필드명은 §13 그대로 불변.

**es 지칭 고정 (2026-08-08 대표 확정 — B안):** 스페인어 독자 지칭은 **"fan / fans" 고정**이다.
번역 층이 `aficionados`·`votantes` 등 현지 동의어로 옮기지 않는다 — 3언어에서 같은 단어로 읽히는 것이 목적.
(구현: `functions/src/core/displayTerms.ts` + 번역 프롬프트 용어집 박제 — PR #64)

**판(Run)·선택의 표시 용어 (2026-09-07 대표 확정 — v2.2):**
| 시스템 층 | 표시 층 ko | 표시 층 en / es | 이유 |
| --- | --- | --- | --- |
| **판 / Run** (§2 정의·코드·문서 불변) | **"참여" · "N번 참여" · "참여 횟수" · "오늘의 서비스(3번 참여)"** — '판'을 아주 금지하진 않되 주된 표현은 순화 | en "entry / entries"(신규 문구) · 기승인 문구의 "run"은 유지 / es "participación" · 기승인 "partida" 유지 | '판'은 한국어에서 놀음·도박·게임 연상이 강해 고급스럽지 않다(대표) |
| **Vote** (DB `votes`·`onVote`만) | **"선택"** — "표"는 낱말 자체 금지(§7) | pick / elección | 제품이 투표에서 선택의 개념으로 넘어갔다 |
| (히어로) "예측도, 배당도 없이" | **삭제** — "오직 팬의 선택. 당신의 선택이 왕관의 주인을 만듭니다." | "Pure fan choice. Your pick crowns the Champion." / "Solo la elección de los fans. Tu elección corona al Champion." | 예측·배당은 도박·투기를 연상시킨다(대표) |

**최애 / Choe-ae (2026-09-20 대표 확정 · 원장 D-25):**
| 시스템 층 | 표시 층 ko | 표시 층 en / es | 쓰는 자리 |
| --- | --- | --- | --- |
| **Champion** (§1 정의·코드·DB 불변) | **최애** | **Choe-ae** (로마자 철자 고정 — 공식 표기가 없어 월클48이 정해 쓴다) | **결승(THE FINAL) 화면 제목 한 곳.** ko "당신의 최애를 골라 주세요" · en "Pick your Choe-ae" · es "Elige a tu Choe-ae" |

> *최애* = 가장 아끼는 한 사람. **표시 낱말이며 Champion의 정의를 바꾸지 않는다**(RULE 1 — 새 개념은 새 용어).
> 다른 자리의 Champion 표기는 그대로다. "Choe ea"(띄어 쓴 표기)·en/es "bias" 는 기각(원장 D-25).
> "최애"를 다른 화면 문구로 넓힐지는 아직 정하지 않았다.

승인 문구 정본: RUN-1 핸드오프 §8 (`outputs/HANDOFF_RUN-1_참가규칙v2.0_2026-09-03.md`).

**박제 위치:** `functions/src/core/newsPrompts.ts`(기사 지침 6항) · `components/policy/ConsentModal.tsx` · `functions/src/core/displayTerms.ts`.

**미결 2건 (기록만 — 이 절의 정의는 무변경):**
- ① 발행 기사 `20260726-3fb980` ko 문단의 **기존 오타 "어떤 한글로 는"** — 표시 용어 백필과 무관한 선재 오타. 수정 여부 **대표 판단 대기**.
- ② **약관·커뮤니티 가이드라인·개인정보 정책 원문의 "Voter"는 계약 당사자 정의어로 의도적 유지**. 표시 용어 층을 적용하지 않는다. 변경은 법적 검토(G-LEGAL) 영역.

### 역할 간 관계 (MVP 기준)

```
System Admin
  └── Tournament Host 권한 포함 (MVP에서는 동일 인물)
        └── 본인이 만든 Tournament에 대한 Host 권한 보유

일반 유저 (Voter)
  └── Tournament Host 권한 없음 (MVP 기간)
  └── MVP 이후: Host로 업그레이드 가능 (검토 중)
```

❗ 코드 작성 시 주의:
- `isAdmin()` → System Admin 여부 확인 (플랫폼 전체 권한)
- `isHost(tournamentId)` → 특정 Tournament의 Host 여부 확인 (해당 대진 권한)
- 두 함수는 다른 로직입니다. 혼용 금지.

---

## 2. 서비스 핵심 구조 용어

### ★ v1.2 핵심 변경: Tournament → Round → Match 계층 구조 재정의

| **한국어** | **English (공식)** | **코드/DB명** | **정의** |
| --- | --- | --- | --- |
| **대진** | **Tournament** | tournament | **48개**의 Contestant이 참여하는 하나의 완전한 이상형 월드컵 이벤트. Tournament Host가 생성하고 **Tournament Deadline**을 설정함. Tournament은 5개 Round(48강→24강→12강→6강→결승)로 구성되며, Voter의 투표 진행에 따라 자동으로 흘러간다. |
| **라운드** | **Round** | round | Tournament 안에서 Voter의 투표 진행에 따라 **시스템이 자동으로 전환**하는 단계. Round 자체에는 **시작·종료·Deadline이 존재하지 않는다.** Voter가 해당 Round의 마지막 Match를 완료하면, 라운드 전환 효과가 표시된 후 다음 Round가 자동으로 시작된다. 48강(24 Match) → 24강(12 Match) → 12강(6 Match) → 6강(3 Match) → 결승(1 Final Match) 순서로 자동 진행. |
| **매치** | **Match** | match | 하나의 Round 안에서 두 Contestant이 1:1로 겨루는 투표 단위. Voter에게 **순서대로** 하나씩 제시되며, Voter가 한쪽을 선택하면 다음 Match가 자동으로 나타난다. |
| **후보** | **Contestant** | contestant | Tournament에 참여하는 투표 대상 (선수, 팀, 캐릭터, 인물, 음식 등 모든 개체). 하나의 Tournament에는 반드시 **48개**의 Contestant이 있음. ⚠️ 사람에 한정되지 않으므로 "48명" 아닌 "48개" 사용. |
| **투표** | **Vote** | vote | Voter가 하나의 Match에서 두 Contestant 중 하나를 선택하는 행위. |
| **선택 수** (화면 표기) | **Vote Count** | `voteCount` (코드 이름 불변) | 특정 Contestant이 받은 선택의 합계. **절대 수치는 차트 포함 어디에도 표시하지 않는다.** 화면·운영자 문구의 표기는 **"선택 수"**(2026-09-24). ★ **Vote Count(선택 수)와 Crown Score는 완전히 다른 개념** — §13 참조 |
| ~~득표율~~ **폐기** | ~~**Vote Rate**~~ | `voteRate` (코드 이름만 존속) | **폐기(2026-09-23 대표).** 화면에서 "Vote Rate / 득표율"을 쓰지 않는다. 차트에 나가는 수치는 **Crown Score** 하나뿐이다(§13). 정본의 **점유율**은 Vote Rate와 **분모가 다른 별개 값**이다(대결에서 뽑힌 횟수 ÷ 대결에 나온 횟수) — 동의 표기가 아니다. 코드의 `rate` 필드는 이상 징후(T-1·T-2) 판정용으로만 남는다 |
| **판** | **Run** | run | Voter 1명이 하나의 Tournament를 48강부터 결승까지 **처음부터 끝까지 완주하는 한 번의 여정**. 참가를 세는 유일한 단위. ★ v2.0(2026-09-03 대표 확정): 사람에게 설명하는 단위는 언제나 **판**이며, "표"는 내부 기록(DB `votes`)의 이름일 뿐 제품 정의·화면 문구에 등장하지 않는다. |
| **회차** | **Run Index** | runIndex | 같은 Voter가 같은 Tournament를 몇 번째로 도는 판인지(1~5). 대진표 씨앗·진행상황·Crown Card의 키에 포함되어 판을 서로 구분한다. |
| **일일 판 한도** | **Daily Run Limit** | dailyRunLimit | Voter 1명이 **하나의 Tournament에서 하루(KST 기준)에 참가할 수 있는 판 수 = 5판**. 대회마다 각각 5판(대회 A 5판 · 대회 B 5판). **판마다 대진표가 새로 섞이고 Crown Card가 1장씩 생성**되며, 5판 모두 랭킹에 반영된다. 비로그인(게스트)의 한도는 별도 용어 **게스트 일일 판 한도**(아래 행) — ★ v2.1(2026-09-06)에서 1판 → 3판으로 개정. ★ v2.0 (2026-09-03 대표 확정) — 폐기된 "Daily Participation Limit(하루 새 대회 5개, HF-1)"을 대체. 정본 문서: `outputs/참가규칙_정본v2.1_판Run_2026-09-07.html` |
| **게스트 일일 판 한도** | **Guest Daily Run Limit** | guestDailyRunLimit (`GUEST_DAILY_RUN_LIMIT`) | 비로그인(익명 uid) Voter가 **하루(KST) 통틀어 돌 수 있는 판 수 = 3판.** Tournament를 가로질러 세며(대회 자유 선택), **Tournament 수가 늘어도 3판 고정**(MVP1.5 유저 생성 Tournament가 열려도 늘지 않는다). 4판째부터 로그인. 게스트 판도 Crown Card가 생성되고 **공유는 열려 있으나 저장·다운로드는 로그인 필요.** **게스트의 선택은 랭킹 집계에서 제외**된다(2026-09-07 확정: PR 2 배포 이후 기록부터, 소급 없음). 숫자 3은 조정 가능한 값 — 코드 상수 한 곳(`lib/run/guestRun.ts`)에서만 정의. ★ v2.1 (2026-09-06 대표 확정) — v2.0의 "하루 통틀어 1판"을 대체. 근거: `marketing/00_strategy/게스트정책_v2.1_결정.md` |
| **우승자** | **Champion** | champion | 최종 결승(Final)에서 Voter가 선택한 최종 1인 Contestant. |
| **왕관** | **Crown** | crown | Champion에게 수여되는 월크48의 상징. 서비스명 WorldCrown48의 핵심 브랜드 요소. |
| **대진 마감일** | **Tournament Deadline** | tournamentDeadline | **Tournament Host가 설정**하는 **Tournament 전체**의 투표 마감 시각. Tournament에만 존재하며 Round에는 Deadline이 없다. |
| **결과 카드** | **Crown Card** | crownCard | Champion 확정 시 자동 생성되는 SNS 공유용 이미지 카드. 월크48의 핵심 바이럴 기능. |
| **라운드 전환 효과** | **Round Transition** | roundTransition | 각 Round의 마지막 Match 완료 후 → 다음 Round 시작 전에 표시되는 짧은 전환 화면. 예: "맨 어브 더 월드컵 24강". 시스템이 자동 실행. |
| ~~매치 진행 표시~~ (폐기됨) | ~~Match Progress~~ (deprecated) | ~~matchProgress~~ | ❌ **이 개념은 폐기됨 (2026-05-28).** Match 화면에는 Round/Match 번호 텍스트 HUD를 절대 표시하지 않는다. 이유: Voter는 매치 안의 **선수**이지 외부 **관중**이 아니다. "N강 · X/Y" 같은 표시는 관중 환상. Round 정보는 `roundTransition` 이벤트 화면에서만 노출된다. |
| **결승** | **THE FINAL** | final (round 5) | Tournament의 마지막 Round. 6강(3 Match)이 끝난 후 3명의 Contestant이 남으며, Voter가 이 3명을 동시에 보고 **1명을 직접 선택**해 Champion을 확정한다. 1v1 대결 2개로 분리되지 않는다. WC48 고유 구조 (표준 이상형 월드컵은 2명이 남아 결승). |

### ★ v1.5 핵심: Voter 1명의 대진 전체 흐름 (48강 기준)

```
[ROUND OF 48 — 시스템 상태, Voter UI 노출 안 됨]
1. Voter가 Tournament에 입장
2. Match 1: Contestant A vs B → 1명 선택 (화면에 Round/Match 번호 HUD 없음)
3. Match 2: Contestant C vs D → 선택
   ... (24번째까지 순서대로, 순수 매치 화면만 — 텍스트 HUD 0개)
4. Match 24 완료 (24/24)
   ★ Round Transition 이벤트 화면: "🎉 24강 시작!" (1~2초 전체 화면 자동 전환)

[ROUND OF 24 — 시스템 상태]
5. Match 1 ~ Match 12 (순서대로, HUD 없음)
   ★ Round Transition 이벤트: "🎉 12강 시작!"

[ROUND OF 12 — 시스템 상태]
6. Match 1 ~ Match 6 (순서대로, HUD 없음)
   ★ Round Transition 이벤트: "🎉 6강 시작!"

[ROUND OF 6 — 시스템 상태]
7. Match 1 ~ Match 3 (순서대로, HUD 없음)
   ★ Round Transition 이벤트: "🎉 THE FINAL!"

[THE FINAL — 3명 동시 표시]
8. 3명의 Contestant가 동시에 표시됨
   Voter가 이 중 1명을 직접 선택 → Champion 확정
   ⚠️ 1v1 매치 2개로 분리되지 않는다 (WC48 고유 구조)

[완료]
9. Crown Card 자동 생성 → 뉴스 선택 → SNS 공유 페이지
```

> **불변 규칙:**
> 1. Voter는 특정 Match를 직접 고르거나 건너뛸 수 없다. 반드시 순서대로 1개씩 진행.
> 2. Round에는 Deadline(타이머)이 없다. Voter의 마지막 Match 완료가 유일한 전환 조건.
> 3. THE FINAL은 항상 3명 동시 선택. 1v1 추가 매치 없음.
> 4. **Match 화면에는 Round/Match 번호 텍스트 HUD를 절대 표시하지 않는다.** Round 정보는 `roundTransition` 이벤트 화면(라운드 사이 1~2초 자동 전환)에서만 노출. 이유: Voter = 선수, 관중 아님.

---

## 3. 상태(Status) 용어

| **한국어** | **English (공식)** | **코드 값** | **의미** |
| --- | --- | --- | --- |
| 초안 | **Draft** | 'draft' | Tournament Host가 생성 중인 Tournament. 아직 공개되지 않음. |
| 공개 | **Published** | 'published' | 모든 Voter에게 공개된 Tournament. 투표 참여 가능. |
| 진행 중 | **Active** | 'active' | 현재 투표가 진행 중인 Tournament 상태. |
| 마감됨 | **Closed** | 'closed' | Tournament Deadline이 지나 투표가 종료된 Tournament. |
| 완료 | **Completed** | 'completed' | Champion이 확정된 Tournament. (Voter가 결승까지 완료) |
| 보관됨 | **Archived** | 'archived' | 종료 후 아카이브된 Tournament. 결과는 조회 가능. |
| 숨김 | **Hidden** | 'hidden' | 문제 대회를 모든 곳에서 닫은 Tournament. 기록은 남고 다시 보이기 = 'active' (원장 D-86 · §17). 카테고리의 `hidden`(§13)과는 다른 컬렉션의 값 |

---

## 4. 행위(Action) 용어

| **한국어** | **English (공식)** | **코드 함수명** | **행위 주체** |
| --- | --- | --- | --- |
| 대진 만들기 | **Create Tournament** | createTournament() | Tournament Host |
| 대진 마감일 설정 | **Set Tournament Deadline** | setTournamentDeadline() | Tournament Host |
| 대진 공개 | **Publish Tournament** | publishTournament() | Tournament Host |
| 투표하기 | **Cast Vote** | castVote() | Voter |
| 다음 매치 표시 | **Next Match** | nextMatch() | System (자동) |
| 라운드 전환 | **Advance Round** | advanceRound() | System (자동) — Voter의 해당 Round 마지막 Match 완료 시 트리거 |
| 결과 확인 | **View Results** | viewResults() | 모든 사용자 |
| Crown Card 생성 | **Generate Crown Card** | generateCrownCard() | System (자동) — Champion 확정 시 트리거 |
| Crown Card 공유 | **Share Crown Card** | shareCrownCard() | Voter |

---

## 5. 화면(Screen/Page) 용어

| **한국어** | **English (공식)** | **URL 경로** | **설명** |
| --- | --- | --- | --- |
| 사전 랜딩 | **Launch Pad** | / (MVP 1 사전) | 이메일 웨이트리스트, FIFA 카운트다운. 서비스 오픈 전 운영. |
| 메인 홈 | **The Pitch** | / | 트렌딩 Tournament 그리드. 서비스 첫 인상 화면. |
| 대진 생성 공간 | **The Lab** | /admin/lab | Tournament Host가 대진을 만드는 공간. MVP에서는 /admin/lab으로 접근 제한. |
| 투표 경기장 | **The Arena** | /arena/[tournamentId] | Match가 진행되는 투표 화면. |
| 유저 공간 | **The Locker Room** | /profile | 개인 프로필, 투표 기록, 계정 설정. |
| 정책 허브 | **Policy Hub** | /policies | 이용약관, 개인정보처리방침, 쿠키 정책. |
| 관리자 대시보드 | **Admin Dashboard** | /admin | System Admin 전용 통합 관리 콘트롤 센터. |
| 1:1 투표 화면 | **VS Battle View** | /arena/[id] 내부 컴포넌트 | 두 Contestant이 나란히 표시되는 핵심 투표 UI. 순서대로 자동 전환. |
| 글로벌 랭킹 | **Crown Rankings** | /arena/[id]/rankings | Vote Rate(%)만 표시하는 랭킹 화면. ★ v1.7: 표시 지표 = 우승비율·점유율·승률 3종 + Crown Score 순위 (§13) |

---

## 6. 데이터(DB) 컬렉션 용어

| **한국어** | **Firestore 컬렉션명** | **설명** |
| --- | --- | --- |
| 대진 | tournaments | Tournament 전체 문서 (tournamentDeadline 포함) |
| 후보 | contestants | Tournament의 Contestant 목록 (48개) |
| 투표 기록 | votes | Voter의 투표 기록 (일별 집계용) |
| 유저 | users | 유저 정보 (role, 프로필) |
| 랭킹 캐시 | rankingCache | 1시간마다 갱신되는 Vote Rate 캐시 |
| 뉴스 캐시 | newsCache | GNews API 1시간 캐시 (25개 뉴스) |
| 쿠키 동의 | cookieConsents | GDPR 쿠키 동의 기록 |
| 공지사항 | notices | System Admin이 작성하는 공지 |
| 웨이트리스트 | waitlist | 이메일 웨이트리스트 (Domain 0) |
| 관리자 알림 | adminAlerts | 어뷰징 경고 알림 |
| 감사 로그 | auditLog | GDPR 삭제 감사 로그 (3년 보관) |
| 크라운 카드 | crownCards | Crown Card 메타데이터 |

> ★ v1.2 변경: `rounds`, `battles` 서브컬렉션 삭제.
> Round는 Voter의 투표 흐름에 따라 시스템이 자동 계산하는 진행 단계이며 별도의 DB 문서로 존재하지 않는다.
> Match 데이터는 tournaments 문서 내부에 배열 또는 서브데이터로 관리한다.

---

## 7. 금지 용어 (유의어 사용 금지)

아래 용어들은 공식 용어가 있으므로 절대 사용하지 마세요.
AI 에이전트가 혼용하면 즉시 지적하고 공식 용어로 교정하세요.

| **❌ 사용 금지** | **✅ 공식 용어** | **이유** |
| --- | --- | --- |
| 관리자가 마감일 설정 | **Tournament Host가 Tournament Deadline 설정** | '관리자'는 System Admin과 혼동됨 |
| 배틀, 경기 | **Match** | 공식 용어는 Match (★ v1.2 확정) |
| 참가자, 후보자 | **Contestant** (한국어 표기 = **엔트리**) | 공식 용어는 Contestant — §15 참조 (D-31) |
| Candidate | **Contestant** | v1.2에서 Contestant로 통일 |
| 득점 / 표 / 득표율 / Vote Rate | **선택 · 선택 수(Vote Count)** | "표"는 낱말 자체가 금지(2026-09-07). "득표율 / Vote Rate"는 폐기(2026-09-23) — 차트의 수치는 **Crown Score** |
| 랭킹 (화면 이름으로) | **차트 (Chart)** | 대회별 순위표의 공식 이름은 차트 (D-31 계열 · 정본 §1). "랭킹"은 **차트 속 등수**를 뜻하는 일반 명사로만 남는다 ("랭킹 2위") |
| 참여자 | **Voter** | 공식 용어는 Voter |
| 우승 | **Champion** | 공식 용어는 Champion |
| 결과 이미지 | **Crown Card** | 공식 용어는 Crown Card |
| 예측 | **(사용 금지)** | 월크48은 예측 서비스가 아님 |
| 베팅 | **(사용 금지)** | 월크48은 베팅 서비스가 아님 |
| 실제 경기 결과 연동 | **(사용 금지)** | 외부 경기 결과와 무관한 서비스 |
| Round Deadline | **(존재하지 않는 개념)** | ★ v1.2: Round에는 Deadline이 없다. Tournament Deadline만 존재 |
| 라운드 마감일 | **(존재하지 않는 개념)** | Round는 Voter 투표 흐름에 따라 자동 전환. 마감 개념 없음 |
| Daily Vote Limit / 1일 5표 / Tournament당 하루 5회 투표 | **Daily Run Limit (일일 판 한도 — 대회당 하루 5판)** | ★ v2.0 (2026-09-03): 투표 수를 세는 규칙은 폐기. 세는 단위는 **판** |
| Daily Participation Limit / 하루 새 대회 5개 / 하루 신규 참가 5개 | **Daily Run Limit (일일 판 한도 — 대회당 하루 5판)** | ★ v2.0 (2026-09-03 대표 확정): HF-1의 "서로 다른 대회 5개" 정의는 **대표 확정 정의와 달라 폐기**. 올바른 정의 = 대회마다 하루 5판 |
| 하루 230표 / 대회당 46표 / 투표 무제한 | **(제품 정의에서 "표"를 단위로 쓰지 않는다)** | ★ v2.0: 한도·설명·화면 문구는 전부 **판** 기준. 표 수치는 어디에도 노출하지 않는다 |
| "표" (낱말 자체 — 게스트 표 · 내 표 · 표를 넣다 · 부정표) | **선택** (게스트의 선택 · 내 선택 · 선택을 넣다) | ★ v2.2 (2026-09-07 대표 확정): 단위 금지에서 **낱말 금지로 승격.** 제품이 "투표"에서 "선택"의 개념으로 넘어갔으므로 '표'가 남으면 과거의 투표 의미(집계·머릿수)로 읽힌다. 문서·화면·에이전트 대화 모두 적용. `votes`·`Vote`·`onVote`는 DB·코드 내부 이름으로만 존치 |
| 비로그인 하루 1판 / 게스트 1판 / 무료 1판 | **게스트 일일 판 한도 (하루 통틀어 3판)** | ★ v2.1 (2026-09-06 대표 확정): 1판 정의는 폐기. 09-05 승인 문구 "오늘의 무료 1판"도 무효 — 재승인 문구로 교체 |
| 라운드 자동 종료 | **Voter의 마지막 Match 완료 → advanceRound()** | 종료가 아니라 '전환'이며 Voter 행동에 의해 트리거됨 |
| Host가 라운드를 전환한다 | **시스템이 자동으로 advanceRound()** | ★ v1.2: 라운드 전환은 Host가 아닌 시스템이 자동 수행 |
| 팀 경로(코드 이름) | **팀 AI 지시문** | 엔트리 단위=팀일 때 AI가 그룹 48개를 채우는 지시문(D-73·D-75). 코드 밖에서 '팀 경로'라 부르지 않는다 — 뜻이 희석된 줄임말(대표 2026-10-31) |

---

## 8. 서비스 브랜드 언어

| **개념** | **한국어 표현** | **English 표현** | **사용 위치** |
| --- | --- | --- | --- |
| 서비스명 | 월크48 | WorldCrown48 | 공식 문서, UI |
| 슬로건 | 팬의 열정으로 왕관을 | Crown the World's Favorite | 마케팅 |
| 대진 생성 CTA | 대진 만들기 | Create Tournament | 버튼 텍스트 |
| 참가 CTA | 참가하기 | Pick Now (es: Elige ahora) | 버튼 텍스트 · ★ 2026-09-19 대표 확정(원장 D-23) — 옛 "지금 투표하기 / Vote Now" 폐기 |
| 우승 선언 | 왕관을 차지했다! | The Crown Goes To... | 결과 화면 |
| 공유 유도 | 내 왕관 공유하기 | Share My Crown | Crown Card |
| 라운드 안내 | N강 진행 중 | Round of N — In Progress | 상태 표시 |
| 라운드 전환 | 맨 어브 더 월드컵 N강 | Man of the World Cup — Round of N | 전환 효과 화면 |
| **48강** | 48강 (24 Match) | **ROUND OF 48** | 1라운드 — Contestant 48개, Match 24개 |
| **24강** | 24강 (12 Match) | **ROUND OF 24** | 2라운드 — Contestant 24개, Match 12개 |
| **12강** | 12강 (6 Match) | **ROUND OF 12** | 3라운드 — Contestant 12개, Match 6개 |
| **6강** | 6강 (3 Match) | **ROUND OF 6** | 4라운드 — Contestant 6개, Match 3개 |
| **결승** | 결승 (Final) | **THE FINAL** | 최종 라운드 — Contestant 3개, Match 1개 |

> ⛔ **절대 금지**: "ROUND OF 16", "QUARTERFINAL", "SEMIFINAL", "ROUND OF 32" 등 FIFA 표준 대진 용어.
> WorldCrown48은 48개 Contestant 구조이므로 위 5단계 표기만 사용한다.

---

## 9. 신규 용어 — Tournament 확장 개념 (v1.3 추가)

> ⛔ 아래 용어는 기존 확정 용어(특히 `Contestant`)와 절대 혼용하지 않는다.
> 새 개념이 필요할 경우 이 섹션에 신규 항목을 추가하는 방식으로만 확장한다.

---

### Nation

| 항목 | 내용 |
|---|---|
| **English Term** | `Nation` |
| **한국어** | 국가대표팀 |
| **정의** | 국가 단위의 투표 대상. 국가대표팀 전체를 하나의 Entry로 취급한다. |
| **사용 조건** | `TournamentType = "nation_cup"` 인 경우에만 사용 |
| **예시** | 🇧🇷 Brazil · 🇰🇷 Korea Republic · 🇫🇷 France · 🇦🇷 Argentina |
| **Firestore 필드명** | `nation` (소문자) |
| **혼용 금지** | `Contestant`(개인)와 절대 혼용 금지. Nation은 팀, Contestant는 개인. |

```
// 올바른 사용 예
nation: { id: "BRA", nameKo: "브라질", nameEn: "Brazil", flag: "🇧🇷", confederation: "CONMEBOL" }

// 절대 금지
contestant: { id: "BRA", name: "Brazil" }  ← Contestant는 개인에만 사용
```

---

### TournamentType

| 항목 | 내용 |
|---|---|
| **English Term** | `TournamentType` |
| **한국어** | 토너먼트 유형 |
| **정의** | 토너먼트가 무엇을 투표 대상으로 하는지 분류하는 키값. 관리자가 토너먼트 생성 시 반드시 선택. AI 뉴스 팩토리(M7)는 이 값을 읽어 올바른 프롬프트 템플릿을 자동 선택한다. |
| **Firestore 필드명** | `tournamentType` (camelCase) |

**확정 값 목록 (Enum)**

| 값 | 투표 단위 | 설명 | 예시 |
|---|---|---|---|
| `"nation_cup"` | **Nation** (국가대표팀) | 어느 국가팀이 우승할지 예측 | 2026 월드컵 우승 예측 |
| `"player_mvp"` | **Contestant** (선수 개인) | 최고의 선수 1인 선발 | 2026 월드컵 MVP 투표 |
| `"artist"` | **Contestant** (아티스트) | K-POP 등 아티스트 인기 투표 | K-POP 월드 챔피언 |
| `"custom"` | **관리자 정의** | 향후 확장 카테고리 | 영화·드라마·음식 등 |

```javascript
// Firestore tournaments 컬렉션 필드
{
  tournamentType: "nation_cup",   // ← 이 값으로 AI 뉴스 프롬프트 자동 분기
  entryUnit: "Nation",            // nation_cup → Nation / 나머지 → Contestant
}
```

**AI 뉴스 M7 프롬프트 분기 규칙**

```
tournamentType === "nation_cup"  → Nation 기반 프롬프트
  예: "X만 명이 선택한 2026 월드컵 우승 예상 국가 TOP 5"

tournamentType === "player_mvp"  → Contestant(선수) 기반 프롬프트
  예: "팬이 선택한 2026 월드컵 MVP 후보 선수 TOP 5"

tournamentType === "artist"      → Contestant(아티스트) 기반 프롬프트
  예: "글로벌 팬이 선택한 K-POP 월드 챔피언 TOP 5"
```

---

## 10. 다국어(i18n) 관련 용어

> 상세 정책: `docs/i18n/I18N_POLICY.md`

| 개념 | 정의 | 비고 |
|------|------|------|
| **Locale** | 지원 언어 코드 (ko / en / es) | next-intl 표준 |
| **Default Locale** | `en` | 감지 실패 시 폴백 |
| **번역 불가 고유명사** | Tournament, Contestant, Match, Voter, Champion, Crown, Crown Card, AI-Report, The Pitch, The Arena, Launch Pad 등 | 이 용어들은 모든 언어에서 영문 원형 그대로 |
| **Español neutro** | 특정 국가 방언 없는 중립 스페인어 | MVP 2 es 번역 기준 |
| **번역 키 형식** | `{domain}.{component}.{key}` | 예: `arena.vsBattle.voteLeft` |

### 번역 불가 용어 목록 (전체)

아래 단어들은 **모든 언어(ko/en/es)에서 원문 영문 그대로** 사용합니다:

```
WorldCrown48 · Crown · Crown Card · AI-Report
Tournament · Contestant · Match · Voter · Champion
The Pitch · The Arena · The Lab · Launch Pad · The Locker Room · Policy Hub
LIVE · VOTE RATE · VS
```

---

## 11. 신규 용어 — 뉴스룸 개념 (v1.5 추가)

> ⛔ 아래 용어는 2026-05-25 대표님 지시(Arena 2칼럼 뉴스룸 + The Pitch 뉴스룸)로 신설.
> 상세 명세: `docs/lite-specs/C4-newsroom.md` · `docs/lite-specs/C5-fan-intelligence.md`

### Newsroom

| 항목 | 내용 |
|---|---|
| **English Term** | `Newsroom` |
| **한국어** | 뉴스룸 |
| **정의** | 대진 관련 뉴스를 모아 보여주는 화면. The Arena(2칼럼)와 The Pitch(통합 피드) 두 곳에 등장. |
| **구성** | Keyword News View + AI-Report News View |

### Keyword News View

| 항목 | 내용 |
|---|---|
| **English Term** | `Keyword News View` |
| **한국어** | 키워드 뉴스 뷰 |
| **정의** | Tournament 키워드 기반 **외부 뉴스**를 보여주는 뷰. GNews API → news_cache. AI 생성이 아님. |
| **분량** | The Arena 7건 / The Pitch 통합 피드에 합산 |
| **코드/DB** | `news_cache` |

### AI-Report News View

| 항목 | 내용 |
|---|---|
| **English Term** | `AI-Report News View` |
| **한국어** | AI-Report 뉴스 뷰 |
| **정의** | 월크48 **AI 생성 뉴스(Fan Intelligence)**를 보여주는 뷰. ai_news 컬렉션 기반. |
| **분량** | The Arena 3건 / The Pitch 통합 피드에 합산 |
| **혼용 금지** | ❌ "AI Generated News View" · "AI 생성 뉴스 뷰" — "AI GENERATED" 표기는 폐기됨. ✅ `AI-Report News View`만 사용 |
| **코드/DB** | `ai_news` |

### Fan Intelligence (정식 등재)

| 항목 | 내용 |
|---|---|
| **English Term** | `Fan Intelligence` |
| **한국어** | (번역 불가 — 영문 원형 사용) |
| **정의** | 실제 팬 투표 데이터 기반으로 AI(Claude)가 작성하고 관리자가 검토·승인하는 월크48 고유 뉴스 포맷. 바이라인 배지 "● AI-Report". |
| **전략 SST** | `WC48_FAN_INTELLIGENCE_v1_0.md` |

> 위 4개 용어 중 `AI-Report News View` · `Fan Intelligence`는 모든 언어에서 영문 원형 사용(§10 번역 불가 목록 준함).

---

## 12. 신규 용어 — Guest Run (v1.6 추가, HF-3)

| **한국어** | **English (공식)** | **코드 변수명** | **정의** |
| --- | --- | --- | --- |
| 게스트 런 (1회 완주) | **Guest Run** | `guestRun` / `guestTournamentId` | 비로그인(익명 uid) Voter가 **토너먼트 1개를 1회 완주**하는 것. A안(맛보기 모델) = Guest Run 1회 허용. 완주 후 또는 **두 번째 대회 진입 시** 로그인 필요. 로그인 시 Guest Run 전체(votes · bracket_seeds · roundProgress · Crown Card)가 새 uid로 이전됨(`linkSessionVote`). |

### ⛔ 금지 표현 (모호 — 스펙 오염의 원인)

| ❌ 금지 | ✅ 대체 |
| --- | --- |
| ~~게스트 1표~~ · ~~비로그인 1표~~ | Guest Run (토너먼트 1개 완주) |
| ~~세션 1회 투표~~ · ~~세션당 첫 투표 1건~~ | Guest Run |
| ~~2번째 Match부터 로그인~~ | 완주 후 · 두 번째 **대회**부터 로그인 |

> "1표"라는 용어의 모호함이 A안(비로그인 1회 완주)을 "매치 1클릭"으로 오독시켰다(UX-8 근본
> 원인). 상세 경위·설계 근거 → `docs/adr/0008-hf3-guest-run.md`.

> **★ v2.1 개정(2026-09-06 대표 확정) — 위 "1회 완주"는 옛 수치다.** Guest Run이라는 용어(비로그인 Voter의 한 판 완주)는 그대로이되, **허용 판 수는 §2 "게스트 일일 판 한도" = 하루 통틀어 3판**이 정본이다. `guestTournamentId`(같은 Tournament 이어하기 판정용)는 3판·복수 Tournament 구조에서 폐기되고 이어하기 판정은 회차(`decideRun`의 continue)가 맡는다. 게스트 공유 개방·저장 잠금·랭킹 제외도 §2 행 참조.

---

## 13. 신규 용어 — 대개편 (v1.7 추가, 2026-07-11 대표 확정 · v1.8 Tournament Keywords 추가)

> ⛔ 기존 용어(Vote Count · Vote Rate · Round 체계)는 재정의하지 않는다. 아래는 전부 신규 용어다.
> 상세 결정 경위: `outputs/handoffs-staging/WC48_개편결정_v1_2026-07-10.md` (v1.2)

### Category Taxonomy

| 항목 | 내용 |
|---|---|
| **English Term** | `Category Taxonomy` |
| **한국어** | 카테고리 분류 체계 |
| **정의** | 카테고리를 코드 enum이 아닌 **Firestore `categories` 컬렉션 데이터**로 관리하는 체계. 필드: `id` · `name{ko,en,es}` · `status(hidden\|scheduled\|live)` · `phase` · `order`. 카테고리 추가·숨김·순서 변경 = 배포 없이 데이터 수정 |
| **런칭 단계** | 1차 KPOP·CREATOR(live) · CELEB(2026-12-29 더함 · 예정 → 첫 셀럽 대회 발행 날 live · §32) → 2차 KDRAMA·ESPORTS → 3차 ANIME_WEBTOON·GLOBAL_POP·HOLLYWOOD. FOOTBALL·GAMING·OTHER = hidden 보존 |
| **구현** | TX-0 모듈 (기존 6종 enum 폐지·마이그레이션) |

### ANIME & WEBTOON

| 항목 | 내용 |
|---|---|
| **English Term** | `ANIME & WEBTOON` (카테고리 ID: `ANIME_WEBTOON`) |
| **정의** | 3차 런칭 신설 **상위 카테고리**. 하위 태그 = ANIME(기존 정의 유지: 일본 애니메이션 한정) · WEBTOON · MANGA |
| **혼용 금지** | 기존 ANIME 용어를 재정의한 것이 아님 — ANIME은 하위 태그로 원래 정의 그대로 존속 |

### Voter Count

| 항목 | 내용 |
|---|---|
| **English Term** | `Voter Count` |
| **한국어** | 참여자 수 |
| **정의** | **Tournament에 참여한 Voter의 수.** Vote Count(득표 수)와 **완전히 별개 개념** — 혼용 절대 금지 |
| **노출 정책** | 노출 허용. The Pitch에서는 배지(HOT·NEW)+순위 우선, 임계치(예: 1,000명) 초과 시 수치 해금. "1,000 Voters 모으기" 등 이벤트 소재로 활용 가능 |
| **표시 용어 (v2.0 추가)** | 독자 노출 표기 = **"참여 팬 수" / "Fan Count"** (§1 표시 용어 층). 개념·필드명은 위 정의 그대로 불변 |

### Crown Score  ★ v1.0 (2026-09-23 대표 확정)

> **정본: `marketing/00_strategy/CROWN_SCORE_v1.0.md`.** 이 문서와 정본이 다르면 정본이 이긴다.

| 항목 | 내용 |
|---|---|
| **English Term** | `Crown Score` |
| **한국어** | (번역 불가 — 영문 원형 사용) |
| **정의** | 차트의 순위를 정하는 점수. **Crown Score = (순위점수율 × 0.4 + 우승율 × 0.3 + 선택율 × 0.3) × 1000** → **0~1000 정수** |
| **순위점수율** | (받은 순위 점수 합계 ÷ 대회 전체 판수) ÷ 10. 판 1회의 순위 점수 = **1등 10 · 2등 5(2명) · 3등 2(3명)**, 합계 26 고정 |
| **우승율** | 1등 횟수 ÷ 대회 전체 판수 |
| **선택율** (~~점유율~~ → 선택율 · D-108 2026-11-28) | **대결에서 뽑힌 횟수 ÷ 대결에 나온 횟수.** 결승(3인 중 1명 선택)도 대결 1번으로 센다 |
| **세 비율 정본 이름 (D-108 · 2026-11-28)** | 순위를 정하는 세 비율의 정본 이름: `shareRate` = **선택율** · `winRate` = **우승율** · `placementRate` = **순위점수율**. 선택 비율 · 점유율 · 승률 · 득표율 · 1등 비율은 정본이 아니다(D-106의 "점유율"은 "선택율"로 바뀜). 차트 설명창 · AI 지시문 · 번역 용어 · 검사 낱말 모두 이 이름. 영어 · 스페인어(D-117 · 2026-11-28) = 선택율 **Pick rate / Tasa de elección** · 우승율 **Champion rate / Tasa de campeón** · 순위점수율 **Placement score rate / Tasa de puntuación por posición** — Reach · Wins · Picks · Share / Alcance · Victorias · Elecciones · Cuota 는 정본이 아니다. 순위점수율은 기사에 쓸 수 있다 |
| **끝 글자 율 · 률 (쪽지 D-192 · 2027-01-02)** | 기사에서 선택률 · 우승률 · 순위점수률로 써도 같은 이름으로 본다(검사에 걸리지 않음). 화면과 AI 초안의 기본 철자는 "율". 점유율 · 승률 등 비정본 이름은 그대로 비정본 |
| **장기 1위 · 1위 독주 (D-125 · 2026-11-30)** | 마감 전 중간 기사의 두 종류. *장기 1위* = 같은 엔트리가 차트 발표(하루 2번)에서 연속 1위(처음 값 14번). *1위 독주* = 같은 1위와 2위의 Crown Score 차이가 100점 이상인 채 이어짐(처음 값 4번 연속). 1위를 비추되 다른 엔트리를 "뒤처졌다 · 밀려났다"로 쓰지 않는다(D-123). "1위 교체 · 접전"은 기사거리가 아니다 |
| **빨강 · 노랑 (D-126 · 2026-11-30)** | 발행 전 검사의 두 등급. *빨강* = 발행 잠금(금지 낱말 · 틀린 숫자 · 비정본 비율 이름 · 승패 낱말 · 세 언어 판 숫자 · 이름 불일치) — 고치거나 [경고 풀기]. *노랑* = 확인 필요(맞춤법 · 띄어쓰기 · 철자 · 번역 뜻 차이) — [제안대로 고치기] 또는 [그대로 두기]로 처리해야 발행 |
| **사설 · 기획 대화 (D-127)** | 사설 · 기획 초안을 만들기 전 대표와 TIO 가 뉴스데스크에서 나누는 기획 대화. 자동 사설 · 기획 초안은 없다 |
| **기사거리 (D-128)** | 뉴스 편집기 설정창에서 켜고 끄는 기사 종류(개막 · 마감과 최종 크라운 · 주간 차트 · 장기 1위 · 1위 독주 · 외신 종합 · 사설 · 기획). 꺼진 기사거리는 자동 초안을 만들지 않는다 |
| **세는 범위** | 한 대회 안에서, **완주한 판만.** 게스트 판은 제외(D-02) |
| **차트 표시** | **Crown Score 정수 하나만** 표시(2026-09-24 대표). 세 비율은 캐시에 저장만 한다. 점수 옆 **? 설명창 = 계산식을 쉬운 말로 알려 주는 공통 문구 하나**(Contestant별 수치가 아님) |
| **최소 판수** | 대회 전체 완주 판수 **10판** 미만이면 점수를 보여 주지 않고 기다림 안내. **차트로 가는 길은 숨기지 않는다** |
| **⚠️ Vote Count와의 구분** | **점수(Crown Score) ≠ 선택 수(Vote Count).** 절대 수치는 트래픽 종속이라 차트 포함 어디에도 표시하지 않는다 |
| **~~폐기~~ (2026-09-23)** | ~~Crown Score = 우승비율 × 50% + 점유율 × 50%~~ (2026-07-11 산식) · ~~점유율 = 받은 표 ÷ 대회 전체 표~~ · ~~승률(Win Rate) 표시~~ · ~~우승비율 → 점유율 → 승률 3종 나열~~ — 전부 위 v1.0으로 대체 |

### Ranking Scope Lock

| 항목 | 내용 |
|---|---|
| **English Term** | `Ranking Scope Lock` |
| **정의** | Crown Score와 그 재료(순위점수율·우승율·선택율)의 사용 범위 잠금: **차트 도메인 + AI 뉴스 기사 소재만 허용.** 매치(VS Battle)·Crown Card 사용 절대 금지 |
| **관계** | 기존 "Vote Rate는 랭킹 화면에서만" 원칙의 확장판. 지표 이름은 Crown Score v1.0(2026-09-23)으로 갱신됐다 |

### Bracket Size

| 항목 | 내용 |
|---|---|
| **English Term** | `Bracket Size` |
| **한국어** | 브래킷 규모 |
| **정의** | Voter가 Tournament 시작 시 선택하는 라운드 규모: **12강 / 24강 / 48강**. 후보 풀은 항상 48개 고정, 선택 규모에 맞춰 무작위 추출 |
| **구조** | 기존 라운드 경로(48→24→12→6→THE FINAL)의 **중간 진입** — 24강은 ROUND OF 24부터, 12강은 ROUND OF 12부터. 라운드명·전환 규칙 불변 |
| **혼용 금지** | Tournament의 Contestant 수(48개 고정)와 혼동 금지 — Bracket Size는 Voter의 **1회 완주(run) 단위** 속성 |

### Tournament Keywords

| 항목 | 내용 |
|---|---|
| **English Term** | `Tournament Keywords` |
| **한국어** | 키워드 |
| **정의** | Tournament 생성 시 호스트가 입력하는 키워드 배열(최대 12개, 각 30자 이하). **3중 역할**: (a) AI 48명 추천 힌트 (b) C-4 뉴스 API 검색어 (c) C-5 Fan Intelligence 생성어. 저장은 B-2 스코프, 소비는 각 모듈 몫 |
| **저장** | Tournament 문서 내 `keywords: string[]` (별도 컬렉션·인덱스 없음) |
| **❌ 혼용 금지** | **태그·해시태그(#) 아님.** 표시·분류용 태그가 아니라 검색·추천 시드 키워드 |

---

## 14. 신규 용어 — News Desk 뉴스 팩토리 (v1.9 추가, ND-1)

> **§11(뉴스룸, v1.5)의 후계.** ND-1 News Desk는 §11의 Newsroom·AI-Report News View 개념을
> **실제 돌아가는 승인제 시스템**으로 구현한 것이다. C4-newsroom lite-spec은 **스테일 — 구현 참조 금지**
> (정합성 배너만 참조). 아래 용어가 후계 단일 진실.

| **English Term** | **한국어** | **코드/DB명** | **정의** |
| --- | --- | --- | --- |
| **News Desk** | 뉴스 데스크 | `/admin/newsdesk` | 발행인(대표)이 AI 초안을 검토·편집·승인하는 승인제 뉴스 팩토리 콘솔. **자동 발행 없음.** |
| **Article** | 기사 | `news` 컬렉션 | 발행 단위 문서. `slug`(고유·불변)·`template`·`status`·3언어 `title/subhead/body`·`evidence`·`origin`. |
| **Article Status** | 기사 상태 | `status` | `draft`(초안) → `published`(발행) → `archived`(내림). 발행은 대표 조작만 (draft→published). |
| **Article Template** | 기사 템플릿 | `template` | `open`(오픈)·`result`(결과)·`weekly`(주간 차트 — 대회 하나에 기사 하나 · 원장 D-178)·`column`(자유 칼럼) 4종. |
| **Article Origin** | 기사 출처 | `origin` | 초안 생성 경로: `event_open`·`event_champion`·`cron_weekly`·`manual_ai`·`manual_blank`. 모두 **draft까지만**. |
| **Body Block** | 본문 블록 | `body[lang]: Block[]` | 구조화 블록(`hero·lead·paragraph·stats·matchups·closer`) = 기준본 v3 지면 1:1. |
| **Evidence** | 근거 스냅샷 | `evidence` | 기사 근거 수치 표 + 기준시각. 기사 문서 內 저장(원자적 동행). 교차검증의 시스템화. |
| **AI-Report (v2.5)** | AI-리포트 | — | 기사 본문 블록 최하단 표기: "✦ AI-Report · 발행인이 검토·승인했습니다 · DATA {기준시각}" (8px·50%·골드 모노). ❌ "AI GENERATED" 폐기(원칙 #4). |
| **NewsRail** | 뉴스뷰 레일 | `components/news/NewsRail` | 우측 뉴스뷰 — 독립·자기완결 컴포넌트. ND-1은 The Pitch 임시 마운트까지(상설 프레임은 Pitch 개편 스코프). |
| **Contestant Media** | 컨테스턴트 미디어 | `Contestant.media` | 스왑 그릇(`image·embed·clip`). `imageUrl` 유지(하위호환). `clip`은 스키마 예약만 — 렌더 경로 없음. |

**❌ 금지/주의:** 기사에 **Vote Count(절대 득표수) 절대 사용 금지** — 비율(%)·순위·Voter Count만.
**전투 은유 금지**(§8 브랜드 언어 연장, newsPrompts 박제): 잔인한·앙숙·격돌·혈투·생존·왕좌·전력을 꺼내다·피해 갈 곳 없다. Match는 싸움이 아니라 "어느 쪽을 더 사랑하는지 고르는 순간".

> **v2.0 표시 용어 적용(2026-08-06):** 위 "Voter Count"는 개념명이다. **기사 본문의 표기는 "참여 팬 수" / "Fan Count"** 이며, 기사에서 참여자를 지칭할 때는 "팬"(ko) / "fan(s)"(en·es)을 쓰고 "Voter"라고 쓰지 않는다 — §1 표시 용어 층. 개념 정의는 위 문장 그대로 불변.

---

## 변경 이력

| **버전** | **날짜** | **주요 변경** |
| --- | --- | --- |
| **v2.2** | **2026-09-07** | **★ 참가 규칙 v2.1 전파(게스트 정책, 2026-09-06 대표 확정) + '표' 낱말 금지 승격 + §1 표시 용어 층에 판→"참여" 순화·"선택"·히어로 "예측·배당" 삭제 행 추가(2026-09-07 대표 확정).** §2 신규 행 **게스트 일일 판 한도 = 하루 통틀어 3판**(대회 수 무관 고정 · 공유 개방 · 저장 잠금 · 게스트의 선택 랭킹 제외, 소급 없음) · §7 금지어 2행 추가("표" 낱말 자체 → "선택" · "무료 1판" 폐기) · §12 Guest Run에 v2.1 각주. 일일 판 한도 행의 게스트 문장은 새 행을 가리키도록만 수정(로그인 규칙 무변경) |
| **v2.1.1** | **2026-09-03** | (소급 기록) **★ 참가 규칙 v2.0 = 판(Run) 전파.** §2 신규 행 판·회차·일일 판 한도(대회당 하루 5판) · §7 금지어 3행(Daily Vote Limit·Daily Participation Limit·"표" 단위). 당시 변경 이력 표에 기록되지 않아 09-07에 소급 기재 |
| **v2.1** | **2026-08-08** | **§1 표시 용어 층에 es 지칭 고정 결정 기록 (추가만 — 정의 변경 0건).** 스페인어 독자 지칭 = **"fan / fans" 고정**, 번역 층이 `aficionados`·`votantes`로 옮기지 않음 (대표 확정 B안, 구현 PR #64 `lib/displayTerms.ts`). 미결 2건 각주 등록: 기사 `3fb980` 선재 오타(대표 판단 대기) · 정책 원문 "Voter"는 계약 당사자 정의어로 의도적 유지(G-LEGAL 영역) |
| **v2.0** | **2026-08-06** | **★ §1 표시 용어(Display Term) 층 도입 — 정의 변경 없음.** Voter의 독자 노출 지칭 = 팬 / Fan / Fan. Voter Count의 기사 표기 = 참여 팬 수 / Fan Count (§13 행 추가). 코드 식별자·DB 필드·관리자 화면·기본 표시 이름 "Voter"는 불변(의도된 예외 박제). 기존 정의 문장 수정·삭제 0건 — 열·행·절 추가만 |
| **v1.9** | **2026-07-26** | **★ §14 신규 — News Desk 뉴스 팩토리 용어 등록** (ND-1). News Desk·Article·Status·Template·Origin·Body Block·Evidence·AI-Report v2.5·NewsRail·Contestant Media. **§11(뉴스룸 v1.5)의 후계 · C4-newsroom 스테일 스펙 구현 금지** 박제. 기사 Vote Count 금지 + 전투 은유 금지 재확인 (기존 정의 무변경) |
| **v1.8** | **2026-07-12** | **★ §13 Tournament Keywords 용어 등록** (B-2). 태그·해시태그와 구분 박제 · 3중 역할(AI 힌트/뉴스 검색/Fan Intelligence) · Tournament 문서 내 배열 저장 |
| **v1.7** | **2026-07-11** | **★ §13 신규 — 대개편 용어 6종 등록** (Category Taxonomy · ANIME & WEBTOON · Voter Count · Crown Score · Ranking Scope Lock · Bracket Size). **Vote Count(득표 수) ≠ 점수(Crown Score) 구분 박제.** §2·§5에 v1.7 교차 참조 추가 (기존 정의 무변경) |
| **v1.6** | **2026-07-08** | **★ §12 신규 — Guest Run 용어 등록 + 금지 표현(게스트 1표·세션 1회 투표) 박제** (HF-3, ADR-0008). "비로그인 1회"의 올바른 의미 = 토너먼트 1개 완주 |
| **v1.5** | **2026-05-25** | **★ §11 신규 — 뉴스룸 개념 용어 추가** (Newsroom · Keyword News View · AI-Report News View · Fan Intelligence). 대표님 지시(Arena 2칼럼 + The Pitch 뉴스룸) 반영 |
| **v1.4** | **2026-05-23** | **★ "48명" → "48개" 전면 수정** (Contestant = 사람만이 아님) |
| | | **§10 다국어(i18n) 어휘 섹션 신규 추가** |
| | | 번역 불가 고유명사 목록 공식화 |
| **v1.3** | **2026-05-17** | **★ 신규 용어 섹션 §9 추가** |
| | | Nation (국가대표팀 투표 단위) 신규 정의 |
| | | TournamentType (토너먼트 유형 분류 키) 신규 정의 — Enum 4종 확정 |
| | | ⛔ IMMUTABLE TERMINOLOGY RULE 최상단 박제 |
| v1.0 | 2026-05 | 최초 작성 |
| v1.1 | 2026-05 | Tournament Host 역할 신규 정의, System Admin과 분리, 전 용어 한/영 병기 |
| **v1.2** | **2026-05** | **★ 핵심 변경 — Round 재정의: Round에는 Deadline·시작·종료가 없음** |
| | | **Round는 Voter 투표 흐름에 따라 시스템이 자동 전환하는 단계** |
| | | **Round Deadline 개념 완전 폐지 → Tournament Deadline만 존재** |
| | | **Match 용어 확정 (Battle → Match). 코드/DB명 = match** |
| | | **Contestant 용어 통일 (Candidate → Contestant)** |
| | | **라운드 전환 효과(Round Transition) 신규 정의** |
| | | **Voter 대진 전체 흐름(48강→결승) 순서 공식 문서화** |
| | | **DB rounds/battles 서브컬렉션 삭제, Match는 tournaments 내부 관리** |
| | | **Domain 0 (Launch Pad) 화면 용어 추가** |

---

## 15. 차트 · 엔트리 (2026-09-23 ~ 09-24 대표 확정)

> 근거: 정본 `marketing/00_strategy/CROWN_SCORE_v1.0.md` · 결정원장 **D-23 · D-30 · D-31 · D-32**

### 차트 (Chart)

| 항목 | 내용 |
|---|---|
| **English Term** | `Chart` / `Charts` |
| **한국어** | **차트** |
| **정의** | **대회별 결과 순위표.** 화면 메뉴·제목, 뉴스룸 카테고리, 기사에서 쓰는 공식 이름 |
| **순위 기준** | Crown Score 높은 순 (§13) |
| **공개 범위** | **마감 전에도, 로그인하지 않아도 상시 공개** (D-30). 마감 전 잠금(W-7)은 폐기 |
| **왜 이름을 바꿨나** | "랭킹"은 뜻은 맞지만 흔한 말이라 인용되는 이름표가 되지 못한다. 빌보드 차트처럼 "월크48 차트"는 출처로 기억된다 |
| **내부 이름** | 주소 `/arena/[id]/ranking` · 컬렉션 `ranking_cache` · 변수 `rate` 등은 **바꾸지 않는다** (정본: "내부 이름은 개발 편한 대로") |

### 차트 기록  ★ D-120 (2026-11-25 · 이름 대표 2026-11-30)

| 항목 | 내용 |
|---|---|
| **정의** | 발표 때마다(매일 09:00 · 21:00 KST) 순위 · 점수를 **글자와 숫자로** 영구 보관한 것. **그림 파일이 아니다.** 내부 이름 `ranking_archive/{tid}/gens/{seq}`(코드 이름은 바꾸지 않는다) |
| **보관** | **영구** — 지우는 장치가 없고, 대회를 삭제해도 남는다(명예의 전당 재료) |
| **담지 않는 것** | 선택 수 · 합계 · 옛 비율 · 영상 · 그림 주소(D-121). 그림 주소를 담지 않는 것은 런칭 범위다 — 명예의 전당 그림은 MVP 2.0에 우리 Storage 복사본으로 남긴다 |
| **왜 이 이름** | 그림 파일로 오해하지 않게(대표 2026-11-30) |

### 차트 사진  (대표 2026-11-30 · 낱말 뜻만)

| 항목 | 내용 |
|---|---|
| **정의** | 차트를 인용해 그린 그래프, 또는 차트 순위를 캡처한 그림. 기사 중간에 순위를 글 대신 그림으로 보여 줄 때 쓰는 말 |
| **범위** | **낱말 뜻만 정했다.** 기사에 차트 사진을 넣는 기능은 정하지 않았다 |
| **헷갈리지 말 것** | 발표마다 글자와 숫자로 남기는 것은 **차트 기록**(위)이다 |

### 랭킹 (일반 명사)

| 항목 | 내용 |
|---|---|
| **정의** | **차트 안에서의 등수.** 고유명사가 아니라 일반 명사다 |
| **쓰는 곳** | 기사 본문 — "○○○ 차트에서 **랭킹 2위**" |
| **쓰지 않는 곳** | 화면 메뉴·제목·뉴스룸 카테고리 이름 (그 자리는 **차트**) |

### 엔트리 (Contestant의 한국어 표기)  ★ D-31

| 항목 | 내용 |
|---|---|
| **English / es / 코드** | **Contestant** (불변) |
| **한국어 표기** | **엔트리** |
| **정의** | 한 대회에 출전하는 한 개의 대상 (사람·그룹·캐릭터·음식 등). 예: "이번 대회 엔트리 48개" |
| **세는 말의 예외 (쪽지 D-191 · 2027-01-02)** | 엔트리 단위가 개인인 대회의 **기사**에서는 "48명"으로 센다. 팀 · 그 외 대회의 기사와 모든 화면은 "48개" 그대로 |
| **허용 변형** | 기사·설명 문장에서 전체를 가리킬 때 **"출전명단"**, 줄여서 **"명단"** |
| **왜** | "Contestant"는 한국 팬에게 낯선 영어다(Champion·Match·Tournament와 달리 외래어로 자리 잡지 않았다). "엔트리"는 스포츠에서 흔한 말이라 세계관(D-07)과 맞고, 사람이 아닌 대상에도 어색하지 않다 |
| **⚠️ 화면 적용 시점** | **The Pitch 개편 때** (ARENA-1 PR 3은 **사전 등재만**). 현재 화면 문구는 아직 바뀌지 않았다 |
| **금지** | **"참가자"** — §7 금지 용어 |

### Pick Now / 참가하기 / Elige ahora  ★ D-23

| 항목 | 내용 |
|---|---|
| **정의** | 팬을 아레나로 보내는 행동 버튼(CTA)의 문구. ko **참가하기** · en **Pick Now** · es **Elige ahora** |
| **대체한 것** | ~~"Vote Now"~~ (2026-09-23 폐기) — 투표 개념을 화면에 남기던 마지막 큰 글자 |
| **⚠️ 계측** | ~~이벤트 `a1_gnb_cta_vote_now`~~ — **NAV-1(2026-10-11)에서 메뉴바 "참가하기" 단추와 함께 삭제**(대표 결정 10/9 · 정본에 CTA 없음). 낱말 정의(D-23)는 다른 화면의 행동 단추에 그대로 쓴다 |

### Choe-ae (최애)  ★ D-25

| 항목 | 내용 |
|---|---|
| **정의** | 결승 화면 제목 **한 곳에만** 쓰는 낱말. 로마자 표기 **Choe-ae** 고정 |
| **범위** | 그 한 자리 밖에서는 쓰지 않는다 |

---

## 16. 초안 — 저장 자리와 표시 용어 (2026-10-17 대표 확정 · 추가만)

> 근거: 결정원장 **D-51** (EDITOR-FIX-1). **정의는 §3 "초안 / Draft" 그대로다** — 여기서 다시 정의하지 않는다(RULE 1). 아래는 그 개념의 저장 자리와 화면 표기만 덧붙인다.

| 항목 | 내용 |
|---|---|
| **정의** | §3 **초안** — "Tournament Host가 생성 중인 Tournament. 아직 공개되지 않음." (불변) |
| **표시 용어 ko / en / es** | **초안** / **Draft** / **Borrador** |
| **담기는 내용** | 제목 · 카테고리 · 설명 · Tournament Keywords · 캠페인 이름표 · 마감 · 엔트리 48칸과 각 칸의 영상 설정. 발행이 성공하면 사라진다 |
| **저장 자리 (D-51)** | 컬렉션 `tournamentDrafts/{draftId}` · 문구 키 `lab.draft.*`. **`tournaments` 의 `status: 'draft'` 값으로는 저장하지 않는다** — 발행된 대회 목록 · 차트 · 사이트맵 쿼리와 섞이지 않게 |
| **쓰는 곳** | The Lab 편집기(저장 상태 · 이어서 만들기 목록). MVP2 유저 대회 만들기도 같은 자리를 쓴다 |

---

## 17. 조기 마감 · 숨김 (2026-11-07 대표 확정 · 추가만)

> 근거: 결정원장 **D-86** (ARENA-2 PR 3). 기존 용어(§3 마감됨 · Tournament Deadline)를 다시 정의하지 않는다(RULE 1) — 새 개념 둘을 새 낱말로 올린다.

### 조기 마감

| 항목 | 내용 |
|---|---|
| **정의** | 참여한 팬이 있는 대회의 **마감 시각만 서버의 지금으로 당기는 것.** `tournamentDeadline` 만 바뀌고 **`status` 는 `active` 그대로** — 상태를 바꾸면 진행 중인 팬이 대회를 읽지 못해 판이 끊긴다. 진행 중인 팬은 끝까지 마칠 수 있고 새 판만 막힌다. 되돌리기 없음 |
| **언제** | 참여(게스트 포함 선택 1건 이상)가 있어 **삭제할 수 없는 대회** — Lab 대회 목록에서 [삭제] 자리가 [조기 마감]으로 바뀐다 |
| **아닌 것** | §3 **마감됨(Closed)** 상태로 바꾸는 것(×) · 대회 삭제(×) |

### 숨김

| 항목 | 내용 |
|---|---|
| **정의** | 문제 대회의 **`status` 를 `hidden` 으로 바꾸는 것.** 공개 목록 · 사이트맵 · 매치 무대 · 차트 · 크라운 카드 화면에서 모두 닫힌다. 기록은 지우지 않으며 **다시 보이기**(`status` → `active`)로 되돌릴 수 있다. 대표 대회(featured) 표시도 함께 꺼진다 |
| **아닌 것** | D-72의 "목록에서만 숨김"(챔피언 없이 마감된 대회 · 주소는 열림)과 다르다 · 카테고리 `status: hidden`(§13)과 다른 값 · 숨긴 대회를 다룬 발행 기사는 사람이 내린다 |

| 공통 | 내용 |
|---|---|
| **하는 곳** | 서버의 관리자 함수 `manageTournament` 로만(브라우저에서 바로 지우거나 바꾸는 길은 닫힘) |
| **화면 표기** | 이미 승인된 문구 키 `lab.list.closeEarly` · `lab.list.hide` · `lab.list.unhide` · `lab.list.badge.*` 를 따른다(`lib/i18n/messages.ts` · 2026-11-07 대표 승인) — 이 절은 화면 문구를 정하지 않는다 |

## 18. 엔트리 내리기 (2026-11-16 대표 확정 · 추가만)

> 근거: 결정원장 **D-93** (IMAGE-1 PR 3) · D-77 · D-83. §14 기사 상태 **내림**(`archived`)을 다시 정의하지 않는다(RULE 1) — 엔트리의 그림·영상을 내리는 일은 다른 개념이라 새 낱말로 올린다.

### 엔트리 내리기 (Takedown)

| 항목 | 내용 |
|---|---|
| **정의** | 권리자의 제지·경고(D-83 · policy@ 접수 후 24시간)에 따라 **엔트리 하나의 그림(이미지 대회) 또는 영상과 썸네일 전부(영상 대회)를 없애는 것.** 엔트리는 대회에 남고 **이름 첫 글자 칸**이 된다(진행 중인 판도 끊기지 않는다). 1분 안에 매치 무대 · 피치 표지 · 차트 · 크라운 카드에서 사라지고, 그 엔트리가 Champion 인 크라운 카드는 다시 굽는다. 되돌리기 없음 · 사유 필수 |
| **기록** | 내린 날짜 · 사유 · 내린 관리자 · (그림 대회) 출처 주소 — 관리자만 읽는 `entry_takedowns` 에 보관(이용약관 5.4 "기록 보관") |
| **하는 곳** | Lab 대회 목록의 [그림 내리기] / [영상 내리기](대회 종류 D-90 을 따른다) → 서버의 관리자 함수 `takeDownEntry` 로만 |
| **아닌 것** | §14 기사 **내림**(`archived` · 발행 기사를 내리는 것)과 다르다 · §17 **숨김**(대회 전체를 닫는 것)과 다르다 · 엔트리 삭제(×, 엔트리는 남는다) |
| **화면 표기** | 승인된 문구 키 `lab.takedown.*` 를 따른다(`lib/i18n/messages.ts` · 2026-11-16 00:01 대표 승인) — 이 절은 화면 문구를 정하지 않는다 |

## 19. AI에게 알려 줄 내용 (2026-11-18 대표 확정 · 추가만)

> 근거: 결정원장 **D-94** (LAB-FIX-4). 엔트리 단위(D-73)의 "개인 · 팀"을 다시 정의하지 않는다(RULE 1) — 세 번째 값 **그 외**와 묶음의 세 줄을 새 낱말로 올린다. 팀 AI 지시문(§ 위 표)도 그대로다.

| 낱말 | 정의 |
|---|---|
| **AI에게 알려 줄 내용** | 대회마다 AI(링크 제목 읽기 · 명단 채우기 · 이름 3언어)에게 맨 위 규칙으로 주는 묶음. 엔트리 단위 + 아래 세 줄 + 키워드. 편집기 STEP 1에 있고 팬 화면은 읽지 않는다. 코드 이름 `aiBrief` |
| **그 외** (엔트리 단위) | 사람도 팀도 아닌 것 하나가 엔트리인 대회(작품 · 사물 · 배역). 코드 값 `other` |
| **엔트리는 어떤 것인가** | 칸의 이름 자리에 들어갈 대상(예: 춤춘 댄스 크루 · 노래 제목 · 드라마 배역). 40자 |
| **덧붙이는 정보** | 칸의 둘째 칸(저장 자리 `affiliation` · 팬 화면의 "소속" 표시는 그대로)에 들어갈 것(예: 가수 · 드라마 제목). 적으면 편집기 칸의 자리 표시 글자가 이 낱말이 된다. 40자 |
| **고르는 조건** | 어떤 엔트리를 넣고 뺄지 자유 글. 300자 |

화면 표기는 승인된 문구 키 `lab.brief.*` · `lab.entryUnit.other` 를 따른다(2026-11-19 00:09 대표 승인).

**LAB-FIX-6 추가 (2026-11-22 대표 확정 · 원장 D-101 · 추가만 — 위 정의는 바꾸지 않는다)**

| 낱말 | 정의 |
|---|---|
| **엔트리 조건** | 위 **고르는 조건** 칸의 화면 이름(2026-11-22부터). 뜻 · 저장 필드(`rules`)는 고르는 조건과 같다. AI가 명단을 채운 뒤 조건에 맞는지 한 번 더 확인한다(조건 다시 검사) |
| **덧붙이는 정보 목록** | 덧붙이는 정보를 자유 글 대신 고르는 7개 — 소속 (팀) · 가수 · 배우 · 작품 제목 · 회사 · 채널 · 비워 두기. 저장 값은 키(`team` · `artist` · `actor` · `work` · `maker` · `channel` · `blank`) · AI는 항목마다 정해진 뜻 문장을 받는다. 기본값 개인 = 소속 (팀) · 팀 · 그 외 = 비워 두기 |
| **웹 검색 확인** | 조건 다시 검사 때 칸마다 Brave 웹 검색 결과를 AI에게 함께 주는 것(원장 D-100). 지금 운영자 편집기만 · 켜고 끄는 곳 = `ENTRY_WEB_SEARCH` |

화면 표기는 `lab.brief.rulesLabel` · `lab.brief.optional` · `lab.brief.rulesHint` · `lab.brief.extra.*` · `lab.description.required` 를 따른다(2026-11-22 대표 승인).

## 20. 랜딩 페이지 (2026-12-06 대표 확정 · 추가만)

> 근거: LANDING-1 지시서(2026-12-06) 결정 A~D. 기존 낱말(The Pitch · Launch Pad · 사전등록)을 다시 정의하지 않는다(RULE 1) — 새 낱말만 올린다.

| 낱말 | 정의 |
|---|---|
| **랜딩 페이지** | 사이트의 첫 화면. 주소 `/` 와 `/launch` 가 같은 화면을 그린다. 맨 위에 인기 매치 4개가 돌아가며 보이고, 그 아래 신청 박스와 소개가 있다. 기한 없이 첫 화면이다. 옛 Launch Pad(사전등록 화면)의 자리를 잇는다. 대회 목록인 The Pitch 는 `/pitch` |
| **대표 매치** (랜딩 페이지) | 랜딩 페이지 맨 위에 보이는 매치 4개. 운영자가 설정 파일(`lib/landing/matches.ts`)에 대회 · 그림 · 3언어 제목을 적어 둔다. 엔트리 이름은 화면에 쓰지 않는다. 피치 카드의 대표 매치(THUMB-1)와 다른 것 |
| **반달 교대** | 랜딩 페이지 맨 위 장면을 한국 날짜 1~15일에는 1번 시안("떠오르는 매치"), 16일~말일에는 2번 시안("영화관 스크린")으로 바꿔 보이는 것. 서버가 정한다. 주소에 `?landing=1` 또는 `?landing=2` 를 붙이면 그 시안으로 본다 |
| **신청 박스** | 랜딩 페이지의 금색 선 상자. 런칭 전에는 둘(2차 베타 · 사전 등록), 런칭 뒤에는 2차 베타 하나. 2차 베타 마감이 지나면 2차 베타 박스는 사라진다. 주소 `/apply` 는 이 박스로 보낸다 |
| **2차 베타 신청** | 신청 박스에 이메일을 적어 2차 베타에 신청하는 것. 저장 자리 `beta2Applicants`(브라우저는 읽지도 쓰지도 못한다 · 등록 함수 `registerBeta2`). 사전등록 명단(`waitlist`)과 다른 명단. 신청이 저장되면 그 주소가 통과 명단에도 들어간다(원장 D-130 · 2026-12-07 추가). 같은 메일로 다시 신청하면 새로 저장하지 않고, 로그인 버튼과 설문 줄을 다시 보인다 — 명단에 없으면 그때 더한다(원장 D-131 · 2026-12-07 추가) |
| **통과 명단** | 런칭 전 커튼을 지나게 해 주는 구글 메일 주소 목록(`config/betaAllowlist` · 브라우저는 읽지도 쓰지도 못한다). 1차 베타는 사람이 넣었고, 2차 베타는 신청이 저장될 때 등록 함수가 더한다. 명단에 있어도 구글 로그인은 해야 한다 — 로그인한 계정의 메일이 명단에 있을 때만 통과한다(원장 D-130 · 2026-12-07 추가) |
| **큰 안내 창** | [설문 참여하기]를 누른 분이 아직 베타 신청을 하지 않았을 때만 뜨는 창. 베타 테스터가 무엇인지 · 특권 · 로그인이 필요한 이유를 설명하고 로그인 → 자동 베타 신청 → 설문으로 잇는다. 저절로 뜨지 않는다. 모양 둘(로그인 전 · 로그인 됨) · [그냥 둘러볼게요]로 닫으면 하던 화면 그대로 · 배너 자리 없음(원장 D-138 · 2026-12-10 추가) |
| **자동 베타 신청** | 로그인한 계정의 메일로 2차 베타 신청과 같은 저장(통과 명단 추가 포함)을 하는 것(함수 `joinBeta2`). 메일은 화면이 보내지 않고 로그인한 계정에서 읽는다 — 메일을 적은 것만으로는 로그인한 것으로 보지 않는다(원장 D-138 · 2026-12-10 추가) |
| **베타 신청을 한 사람** | 로그인 계정 메일이 신청 명단(`beta2Applicants`)에 있는 사람. 이 사람에게는 [설문 참여하기]가 큰 안내 창 없이 설문을 바로 연다(원장 D-138 · 2026-12-10 추가) |

화면 표기는 승인된 문구 키 `landing.*` 를 따른다(`lib/i18n/messages.ts` · 2026-12-06 대표 승인). 랜딩 페이지에는 배너 자리가 없다(결정 B — 원장 D-21 의 예외).

## 21. 외신 기사 사진 · 고친 판 (2026-12-07 ~ 12-09 대표 확정 · 추가만)

원장 D-132 · D-133. 뜻은 원장이 정본이고 여기는 낱말만 둔다.

| 낱말 | 뜻 |
|------|-----|
| **폴더 사진** | 대표가 추린 사진을 분야 · 키워드 폴더째 우리 Storage 로 올린 것. 사진마다 작가 · 라이선스 · 원본 주소 기록이 있다 |
| **기본 그림** | 기사 내용과 직접 관련이 없을 수 있는 사진. 폴더 사진은 모두 기본 그림이다 — 지면에 안내 글과 사진 표기를 붙인다 |
| **사진 표기** | 지면의 사진 아래 한 줄 — 폴더 사진은 "사진: {작가} · {라이선스}", 직접 넣은 사진은 "사진: {출처 한 줄}" |
| **직접 넣은 사진** | 뉴스데스크에서 파일로 올린 사진(우리 Storage 복사본 · D-77). 출처 한 줄을 적어야만 넣어진다 |
| **고친 판** | 발행된 기사의 고침 가운데 아직 지면에 나가지 않은 것을 따로 둔 기록. 지면은 옛 판 그대로다 |
| **다시 발행** | 고친 판을 지면에 내보내는 것. 빨강 0 · 노랑 처리 끝일 때만. 지면에 "고친 시각" 한 줄이 붙는다 |

화면 표기는 승인된 문구 키 `news.article.photoNote` · `sources` · `photoLabel` · `revisedAt` · `newsdesk.photo.*` · `newsdesk.republish` 를 따른다(`lib/i18n/messages.ts`).

---

## 22. 뉴스 분류 (2026-12-08 ~ 12-09 대표 확정 · 추가만)

> 원장 D-134 · D-135. 기존 낱말의 뜻은 바꾸지 않는다(RULE 1).

| 낱말 | 뜻 |
|------|-----|
| **뉴스 분류** | 기사를 묶는 7개 갈래 — 개막 · 차트 · 주간 차트 · 이슈 · 사설 · 기획 · 외신(이 순서). 저장 칸이 아니라 기사의 종류와 만든 길에서 계산한다 |
| **지면 이름 · 대기함 이름** | 같은 뉴스 분류를 팬이 보는 지면에서는 짧게(차트 · 이슈), 뉴스데스크 초안 대기함에서는 길게(마감과 최종 차트 · 이슈 (장기 1위 · 독주)) 부른다 |

화면 표기는 승인된 문구 키 `news.section.*`(지면) · `newsdesk.section.*`(대기함)를 따른다(`lib/i18n/messages.ts`).

## 23. 라커룸 · 배지 · 크라운 젬 · 일련번호 (2026-11-24 ~ 12-09 대표 확정 · 추가만)

> 근거: 원장 D-139 ~ D-146(LOCKER-1 · LOCKER-FIX-2 · CARD-NO-1). 기존 낱말(The Locker Room · Crown Card · 판)을 다시 정의하지 않는다(RULE 1) — 새 낱말만 올린다. §5 화면 용어의 The Locker Room 줄은 그대로 두고, 지금 주소가 `/account` 임을 여기에 적는다.

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **라커룸** | 라커룸 / Locker Room / Locker Room | The Locker Room 의 화면 이름. 로그인한 팬의 개인 화면 · 주소 `/account` · 흰 바탕 가로 3칸(1 · 2칸 내 프로필 · 3칸 관심 카테고리 뉴스). 원장 D-139 |
| **표시 이름** | 표시 이름 / Display name / Nombre visible | 라커룸과 메뉴바 알약에 보이는 내 이름. 2~24자(띄어쓰기 포함) · 한글 · 로마자 · 숫자와 낱말 사이 띄어쓰기 한 칸(앞뒤 공백은 지우고 여러 칸은 한 칸으로 줄여 저장 — LOCKER-FIX-2). 크라운 카드에는 넣지 않는다(크라운 카드 새 디자인 때) |
| **개인 설정 마친 시각** | — | 표시 이름과 관심 카테고리를 처음 다 저장한 순간 한 번만 적는 시각(`profileCompletedAt`) |
| **완주** | {N}번 완주 / {N} entries / {N} participaciones | 로그인 계정이 한 판(Run)을 끝까지 마친 것. 모든 대회를 합쳐 서버가 센다(`completedRuns`). 로그인하면서 구글 계정으로 옮겨진 게스트 판도 센다 · 익명 계정에 남은 판은 세지 않는다. 화면에서는 "판" 대신 "번 완주"라 쓴다 |
| **배지** | 배지 / badge / insignia | 완주 수에 따라 받는 4단계 등급 표시(낮은 → 높은: 터쿼이즈 → 크림슨 → 앰버 → 네이비). 한 번 받으면 내려가지 않는다. 기사 꼬리의 AI-Report 표시 · 피치의 HOT · NEW 표시와 다른 것. 원장 D-140 |
| **터쿼이즈 크라운** | 터쿼이즈 크라운 / Turquoise Crown / Corona Turquesa | 1단계 배지 · 완주 100번 |
| **크림슨 크라운** | 크림슨 크라운 / Crimson Crown / Corona Carmesí | 2단계 배지 · 완주 1,000번 |
| **앰버 크라운** | 앰버 크라운 / Amber Crown / Corona Ámbar | 3단계 배지 · 내가 완주 3,000번 + 내가 만든 대회 가운데 다른 팬이 1,000번 넘게 완주한 대회 20개. 팬이 대회를 만드는 기능(MVP 1.5) 전에는 아무도 받지 못한다 |
| **네이비 크라운** | 네이비 크라운 / Navy Crown / Corona Marino | 4단계 배지 · 한정 200개(늘려도 최대 500개). 완주 수로는 받지 못하고 운영자가 계정에 넣어 준 때에만 가진다(`badges.navy`). 1기 = 운영자 계정과 베타 명단(9개) · 남은 191개는 2차 베타 테스터에게 먼저. 원장 D-142 |
| **이름 옆 배지** | — | 표시 이름 바로 옆의 작은 배지 하나(가진 것 가운데 가장 높은 것). 라커룸 프로필에만 보인다 · 메뉴바 이름 알약에는 없다. 크라운 카드에는 새 디자인 때 배지를 넣는다. 원장 D-141 |
| **크라운 젬** | 크라운 젬 / Crown Gem / Crown Gem | 월크48 안에서만 쓰는 화폐. 줄여서 젬. 1젬 = 완주 1번의 값. 런칭 때 라커룸에는 자리만 있다(세고 쓰는 기능은 MVP 1.5). 원장 D-143 |
| **G** (젬 단위 기호) | G | 크라운 젬의 단위 기호. 열린 G + 왼쪽으로 나온 가로줄 두 개(위는 짧게 아래는 길게). 그림 정본 `public/brand/g-symbol-*` |
| **터쿼이즈 젬 · 크림슨 젬 · 앰버 젬 · 네이비 젬** | Turquoise Gem · Crimson Gem · Amber Gem · Navy Gem / Gema Turquesa · Gema Carmesí · Gema Ámbar · Gema Marino | 4단계 젬. 값 = 10젬 · 100젬 · 1,000젬 · 네이비 젬은 값 없음(사고팔 수 없음). 아이콘 정본 = G판(`public/brand/gem-*`) |
| **한정 크라운 카드** | — | 앰버 젬 · 네이비 젬으로 사는 특별한 크라운 카드 디자인. MVP 2.0 으로 미룸. 보통 Crown Card 와 다른 것 · 번호도 따로 센다. 원장 D-145 |
| **일련번호** (크라운 카드) | `No. 26-0000001` · `No. 26N-0000002` | 로그인 계정의 크라운 카드마다 서버가 매기는 번호. `No.` + 연도 끝 두 자리(한국 시각) + 등급 글자 + 하이픈 + 7자리 숫자. 연도마다 1번부터 · 등급과 상관없이 한 줄로 센다 · 한 번 매기면 바뀌지 않는다. 게스트(익명 계정) 카드에는 없다. 저장 `serialYear` · `serialNo` · `serialGrade` · `serialLabel`. 원장 D-146 |
| **등급 글자** | `T` · `C` · `A` · `N` | 일련번호의 연도 뒤에 붙는 글자 — 카드를 만든 순간 그 계정이 가진 가장 높은 배지(T 터쿼이즈 · C 크림슨 · A 앰버 · N 네이비). 배지가 없으면 글자 없음. 100번째 완주 카드가 첫 T 카드다 |

화면 표기는 승인된 문구 키 `locker.*` 를 따른다(`lib/i18n/messages.ts` · 2026-11-27 · 11-30 · 12-03 대표 승인). 일련번호는 번역하지 않는다(세 언어 모두 `No. 26-0000001` 그대로).

## 24. 요약 띠 · 인포그래픽 직접 넣기 (2026-12-14 대표 확정 · 추가만)

> 근거: 원장 D-154(NEWS-5). 기존 낱말(Body Block · 인포그래픽)을 다시 정의하지 않는다(RULE 1) — 새 낱말만 올린다.

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **요약 띠** | 요약 띠 / Summary band / Banda de resumen | 기사 본문 글 사이에 대표가 뉴스데스크 편집기에서 직접 넣는 어두운 띠 — 머리 글자 + 제목 + 설명 한 줄. 저장 모양은 옛 기사의 hero 조각(`type: "hero"`)과 같고 같은 부품(`components/news/SummaryBand.tsx`)으로 그린다. 한 기사에 1개 · AI 는 만들지 않는다 · 사진 · 영상 칸 없음. 숫자 카드(stats)와 다른 것 |
| **머리 글자** | 머리 글자 / Kicker / Antetítulo | 요약 띠 맨 위의 짧은 글자(`kicker`) |
| **인포그래픽 직접 넣기** | — | 편집기 ＋ → 인포그래픽 → 그림 종류(막대 · 원) · 제목 · 설명 한 줄 · 항목 줄(이름 · 숫자 · 강조) → [넣기]. 그 조각 바로 아래 · 세 언어 같은 자리 · 한 기사에 2개까지 · 항목 2개 이상. 그림 숫자도 발행 전 검사(글에 없는 숫자 → 빨강)를 거친다 |

화면 표기는 승인된 문구 키 `newsdesk.insert.*` · `newsdesk.fig.*` · `newsdesk.band.*` 를 따른다(`lib/i18n/messages.ts` · 2026-12-14 03:04 대표 승인).


## 25. 인포그래픽 새 모양 다섯 (2026-12-14 대표 확정 · 추가만)

> 근거: 원장 D-159(NEWS-6). 기존 낱말(인포그래픽 · 인포그래픽 직접 넣기 — §24)을 다시 정의하지 않는다(RULE 1) — 모양 이름만 올린다. 모두 코드가 그리는 정해진 모양(그림 파일 아님) · 색은 기사 지면 색 · 강조는 금색 하나 · AI 는 만들지 않는다.

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **순위 리본** | 순위 리본 / Rank ribbon / Cinta de ranking | 등수 번호(01 · 02 …)가 붙은 가로 띠 · 띠 길이 = 숫자 비율 · 오른쪽에 숫자 · 2~8개 (코드 값 `ribbon`) |
| **기둥** | 기둥 / Column / Columnas | 세로 막대 · 높이 = 숫자 비율 · 위에 숫자 · 아래에 이름 · 2~6개 (코드 값 `column`) |
| **꺾은선** | 꺾은선 / Line / Líneas | 가로 칸(2~8개) 위에 선 1~3개 · 선 끝에 이름과 마지막 값 · 강조 선은 금색 굵은 선 · 검사는 마지막 값만 글에서 찾고 세 언어 맞대기는 모든 점 (코드 값 `line`) |
| **도넛** | 도넛 / Donut / Anillo | 가운데가 빈 원 · 가운데에 강조 항목(없으면 가장 큰 항목)의 퍼센트 · 범례에 이름과 퍼센트 (코드 값 `donut`) |
| **번호 목록** | 번호 목록 / Numbered list / Lista numerada | 번호 상자 + 항목 제목 + 덧붙이는 글 · 2~5개 · 숫자 칸 없음 · 글은 본문 글과 같은 검사 · 인포그래픽 2개 상한에 들어간다 (코드 값 `list`) |

화면 표기는 승인된 문구 키 `newsdesk.fig.*` 를 따른다(`lib/i18n/messages.ts` · NEWS-6 지시서 §6 대표 승인).


## 26. 편집기 되돌리기 · 닫기 · 저장 기록 (2026-12-15 대표 확정 · 추가만)

> 근거: 원장 D-161(NEWS-8 PR 1) · D-162(NEWS-8 PR 2 — 저장 기록). 기존 낱말(＋ 고르기 · 요약 띠 · 인포그래픽 — §24)을 다시 정의하지 않는다(RULE 1) — 새 낱말만 올린다.

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **지운 조각 되돌리기** | 지웠습니다 · 되돌리기 / Deleted · Undo / Eliminado · Deshacer | 뉴스데스크 편집기에서 −로 지운 문단 · 인포그래픽 · 요약 띠를 저장 전까지 세 언어 판 그 자리 · 그 내용 그대로 다시 넣는 일 · 지운 차례의 거꾸로 여러 번 · 저장하면 비운다 |
| **닫기** | 닫기 / Close / Cerrar | ＋ 고르기 줄 · 새로 넣는 입력 칸을 글을 바꾸지 않고 닫는 단추 · Esc · 줄 바깥 누름도 같다 |
| **저장 기록** | 기록 열기 / Open history / Abrir historial | 뉴스데스크에서 기사 글(제목 · 부제 · 본문 세 언어)이 바뀌기 직전 글을 서버가 남긴 것 · 기사마다 최근 20번 · 관리자만 읽는다 · [이 저장으로 되돌리기](Restore this save / Restaurar este guardado)로 편집기에 다시 넣는다(저장 전 고침) — 원장 D-162 |
| **다른 기사로 옮기기 확인** | 저장하지 않은 고침이 있습니다. 다른 기사로 옮기면 사라집니다. 옮길까요? / You have unsaved edits. They will be lost if you switch articles. Switch anyway? / Tienes cambios sin guardar. Se perderán si cambias de artículo. ¿Cambiar de todos modos? | 저장하지 않은 고침이 있는데 대기함에서 다른 초안을 고를 때 뜨는 브라우저 기본 확인 창의 글 · 단추는 브라우저 기본 단추(새 단추 글자 없음) · 취소 = 머묾(고침 그대로) · 확인 = 옮김(고침 버림) |

화면 표기는 승인된 문구 키 `newsdesk.undo.*` · `newsdesk.close` · `newsdesk.history.*` 를 따른다(`lib/i18n/messages.ts` · 2026-12-15 10:32 대표 승인) · 확인 창 글 = `newsdesk.leave.confirm`(2026-12-15 대표 승인).


---

## 27. 사진 자리 · 세로 사진 (2026-12-15 대표 확정 · 추가만)

> 근거: 원장 D-164(NEWS-9). 기존 낱말(기사 사진 · 사진 칸 — §21)을 다시 정의하지 않는다(RULE 1) — 새 낱말만 올린다.

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **세로 사진** | — | 높이가 폭보다 긴 기사 첫 사진. 대표가 사진 자리를 고르지 않았으면 오른쪽에 둔다 |
| **사진 자리** | 사진 자리 / Photo position / Posición de la foto · 왼쪽 · 오른쪽 · 가운데 / Left · Right · Center / Izquierda · Derecha · Centro | 기사 첫 사진을 어디에 둘지 — 왼쪽(사진 왼쪽 · 글 오른쪽) · 오른쪽(사진 오른쪽 · 글 왼쪽) · 가운데(지면 폭 · 지금 모양) · 기사마다 뉴스데스크 사진 칸에서 고른다 · 휴대폰 폭은 어느 자리든 사진 위 · 글 아래 |

화면 표기는 승인된 문구 키 `newsdesk.photo.position*` 를 따른다(`lib/i18n/messages.ts` · 2026-12-15 10:45 대표 승인).

---

## 28. 본문 사진 · 출처 글 (2026-12-17 대표 확정 · 추가만)

> 근거: 원장 D-165 · D-166 · D-167(NEWS-11). 기존 낱말(기사 사진 · 사진 칸 — §21 · 사진 자리 — §27 · 인포그래픽 · 요약 띠 — §24)을 다시 정의하지 않는다(RULE 1) — 새 낱말만 올린다.

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **본문 사진** | 사진 / Photo / Foto(＋ 고르기 줄) | 대표가 뉴스데스크 편집기 ＋로 글 조각 사이에 넣는 사진 한 장 · 세 언어 판 같은 자리 · 같은 사진 · 한 기사 3장까지 · 지면에서 본문 폭 가운데 + 아래 "사진: {출처}" 줄 · 기사 첫 사진과는 따로다 — 원장 D-167 |
| **출처 글** | — | 대표가 새로 만든 사진 폴더의 사진마다 붙는 출처 한 줄 — 파일 이름의 "사진=…" → 폴더의 `출처.txt` 첫 줄 순서로 정한다 · 지면 "사진: {출처 글}" 줄에 그대로 · 출처 글 사진은 자동으로 첫 사진에 고르지 않는다 — 원장 D-166 |

화면 표기는 승인된 문구 키 `newsdesk.insert.photo` 를 따른다(`lib/i18n/messages.ts` · 2026-12-17 23:44 대표 승인) · 그 밖은 기존 승인 문구.

---

## 29. 발행 때 번역 · 한국어 최종본 (2026-12-17 대표 확정 · 추가만)

> 근거: 원장 D-168(NEWS-10). 기존 낱말(빨강 · 노랑 · 고친 판 · [다시 발행])을 다시 정의하지 않는다(RULE 1) — 새 낱말만 올린다.

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **한국어 최종본** | — (관리자 화면 한국어만) | [발행] · [다시 발행]을 누르기 직전에 저장된 한국어 제목 · 부제 · 본문(그림 · 요약 띠 글자 포함). 영어 · 스페인어 판은 이것으로 번역한다 — 원장 D-168 |
| **발행 때 번역** | — (관리자 화면 한국어만) | 초안은 한국어만 쓰고, [발행] · [다시 발행]을 누를 때 서버가 한국어 최종본을 영어 · 스페인어로 한 번 옮기는 것. 마지막 번역에 쓴 한국어와 글자가 같으면 다시 옮기지 않는다 · 옮긴 뒤 세 언어 판에 빨강이 있으면 발행하지 않고 멈춘다 — 원장 D-168 |

화면 문구 세 줄(한국어만 · 관리자 화면 · 2026-12-18 대표 승인)은 `lib/news/deskTranslateCopy.ts` 에 있다 — 발행할 때 한국어 최종본으로 번역됩니다 · 번역 중… · 번역본에서 고칠 곳이 나와 발행을 멈췄습니다.

---

*© 2026 WorldCrown48 | 작성: 48티오 | LANGUAGE.md v2.2 (2026-09-24) | CONFIDENTIAL*

---

## 30. 출처 빈칸 사진 (2026-12-21 대표 확정 · 추가만)

> 근거: 원장 D-174(사진 출처 검수 · D-166 일부 바뀜). 기존 낱말(출처 글 — §28 · 사진 칸 — §21 · 빨강)을 다시 정의하지 않는다(RULE 1) — 새 낱말만 올린다.

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **출처 빈칸 사진** | — (관리자 화면 한국어만) | 출처 글도 CC 라이선스 이름도 없이 올라간 폴더 사진. 대표가 뉴스데스크에서 [사진 고르기]로 고른 뒤 "사진 출처 (작가 · 사이트)" 칸에 그 기사에만 출처를 적는다 · 빈칸이면 빨강(첫 사진 · 본문 사진)이라 발행 · [다시 발행]이 되지 않는다 · 자동 첫 사진에는 고르지 않는다 — 원장 D-174 |

화면 표기는 기존 승인 문구(`newsdesk.photo.creditLabel` · `newsdesk.save` · `newsdesk.warning`)만 쓴다 — 새 화면 문구 없음.


## 31. 인포그래픽 모양 요약 카드 · 타임라인 (2026-12-29 대표 확정 · 추가만)

> 근거: 결정 쪽지 D-182 · D-183(NEWS-13 · `outputs/decisions/`). 기존 낱말(인포그래픽 · 인포그래픽 직접 넣기 — §24 · 모양 이름 — §25)을 다시 정의하지 않는다(RULE 1) — 모양 이름만 올린다. §24 의 "인포그래픽 직접 넣기"는 D-182 로 ＋ 줄에서 빠졌다(낱말은 옛 기록으로 남긴다 · AI 그림을 눌러 고치는 칸은 그대로).

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **요약 카드** | 요약 카드 / Summary cards / Tarjetas resumen | 단위가 서로 다른 핵심 숫자 2~4개를 칸마다 큰 숫자 + 단위 + 이름(+ 덧붙이는 글)으로 보이는 인포그래픽 모양 · 강조 칸은 하나까지 · 숫자는 발행 전 검사(글에 없는 숫자 → 빨강)를 받는다 · 대표가 손으로 넣는 "숫자 카드"(stats 칸 — D-124 · D-154 에서 ×)와 다르다 (코드 값 `summary`) |
| **타임라인** | 타임라인 / Timeline / Línea de tiempo | 날짜가 기사 글에 적힌 사건 3~6개를 가는 선 위의 점으로 시간 순서대로 보이는 인포그래픽 모양 · 마지막 점만 찬 점 · 날짜는 연 · 월 · 일 숫자로 저장하고 지면이 언어마다 적는다 · 한 타임라인의 사건은 모두 연도가 있거나 모두 없어야 한다 · 날짜 숫자는 한국어 판에서만 글과 맞댄다 (코드 값 `timeline`) |

화면 표기 승인 문구: `newsdesk.fig.summary` · `newsdesk.fig.timeline` · `newsdesk.fig.unit`(단위 / Unit / Unidad) · `newsdesk.fig.date`(날짜 / Date / Fecha).

---

## 32. 셀럽 카테고리 (2026-12-27 대표 확정 · 추가만)

> 근거: 쪽지 D-184(CELEB-1B). 기존 낱말(Category Taxonomy — §13 · 엔트리 — §15)을 다시 정의하지 않는다(RULE 1) — 새 낱말만 올린다.

| 낱말 | ko / en / es | 정의 |
|---|---|---|
| **셀럽 (CELEB)** | CELEB / CELEB / CELEB (탭처럼 카테고리가 나뉘는 곳) · 그 밖의 한국어 글은 "셀럽" | 아이돌 · 배우 · 방송인(외국 포함)이 섞인 엔트리의 대회를 담는 카테고리(id `CELEB` · 기사 분야 · 사진 폴더 이름 `celeb`). 엔트리가 모두 K-pop 아티스트면 K-POP — 쪽지 D-184 |
