# NEWS-10 · 번역은 발행 직전에 한 번 — 설계 (2026-12-18)

지시서: `outputs/prompts/PROMPT_ClaudeCode_NEWS-10_번역은발행직전에한번_v1.0_2026-12-17.md` (대표 결정 2026-12-17 · 화면 문구 세 줄 대표 승인 2026-12-18).

## 의도
초안을 고치는 동안의 번역 · 번역 검사는 버려질 글에 드는 돈이다. 초안은 한국어만, 영어 · 스페인어는 [발행] · [다시 발행] 순간의
한국어 최종본으로 서버가 한 번 만든다. 한국어가 마지막 번역 뒤 바뀌지 않았으면 번역하지 않는다. 노랑은 발행을 막지 않는다. 빨강 규칙은 그대로.

## 지금 코드(최신 main 6f82639 실측)
- 번역 = `translateArticleCore`(언어마다 Haiku 한 번 · 그림 · 요약 띠(hero) 글자 포함) — 쓰는 곳: `newsDraftPipeline`(자동 초안 4길 · 사설 · 기획 대화 초안) · `newsReapplyCore` · `newsRewriteCore`.
- 외신 = TIO 한 번에 세 언어(`pressPrompt` · `parsePressReply` · `PRESS_MAX_TOKENS` 16,000).
- 저장 뒤 `onNewsCheck` = 그림 글자 번역(NEWS-7 ②) → 빨강(세 판) → 노랑(바뀐 판마다 AI). 고친 판도 같은 차례(`revisionCheckStep`).
- [발행] = 브라우저 `updateDoc`(규칙 `newsPublishPassed` = 빨강 0 · 노랑 0 · 검사한 글 그대로). [다시 발행] = 콜러블 `republishArticle`(`republishPlan` 이 빨강 · 노랑으로 막음).
- 빨강 검사는 빈 언어 판을 건너뛴다(맞대기 `if (!t.trim()) continue` · 판마다 검사도 빈 글이면 걸릴 것이 없음) — 영어 · 스페인어가 빈 초안도 그대로 검사된다.
- 편집기의 세 언어 넣기 · 빼기(`applyAcrossLangs`)는 세 판 모양이 다르면 보는 판만 바꾼다 — 빈 영어 · 스페인어는 빈 채로 남는다.

## 설계
1. **번역 기록 칸 `translatedKo`**(서버만 씀 · 규칙 `newsServerOnlyKeys` 에 더함) = 마지막 번역에 쓴 한국어 `{title, subhead, body}`. 비교 = `sameValue`(글자 단위 · 키 순서 무시).
   - 번역할지 = 한국어 ≠ 기준. 기준 = 고친 판의 `translatedKo` → 기사의 `translatedKo` → (발행된 기사면) 지면 한국어 → 없음(= 번역).
2. **초안은 한국어만** — 파이프라인 · 다시 적용 · 다시 쓰기에서 `translateArticleCore` 를 빼고 `koOnly()`(영어 · 스페인어 = 빈 글 · 빈 본문). 외신 지시문 출력 모양 = `ko` 하나 · `parsePressReply` 는 ko 만 요구 · `PRESS_MAX_TOKENS` 16,000 → 8,000.
3. **저장 때 번역 없음** — `onNewsCheck` · `revisionCheckStep` 에서 그림 글자 번역(`runFigureTranslate`)을 뺀다. 노랑은 한국어 판만(`proofLangsToRun` → ko 만). 초안 · 고친 판의 저장 뒤 빨강은 **한국어 판만**(옛 번역이 남아 있어도 그 때문에 단추가 잠기지 않게 — 번역은 발행 때 새로 하고 그때 세 판을 검사한다).
4. **새 콜러블 `publishNewsArticle`**(관리자만) — 초안 · 내린 기사 → ① 한국어 비교 → 다르면 번역(엔트리 이름 표 = `draftSeed.names`) — 한 언어라도 실패하면 아무것도 쓰지 않고 `translate-failed` ② 세 판 빨강 검사(지금 `checkPatchFor` + 내린 사진 · 이미 푼 경고 존중) ③ 빨강 0 → 글 · 검사 칸 · `translatedKo` · 상태 published · `publishedAt` 을 트랜잭션 한 번에(읽은 뒤 글이 바뀌었으면 `changed`) · 빨강 → 번역 · 검사 칸 · `translatedKo` 만 적고 `blocked`. AI 꺼짐(시험 서버)이면 번역 없이 ②③.
5. **[다시 발행]도 같은 길** — `republishCore` 가 고친 판 글로 ①② 를 하고, 빨강이면 번역 · 검사를 고친 판에 적고 `blocked`, 아니면 지금처럼 옮김(+ `translatedKo`). `republishPlan` 의 노랑 막기를 뺀다.
6. **규칙** — 브라우저의 초안 → 발행 길을 닫는다(`newsPublishPassed` 대신 "이미 발행된 기사의 저장"만). 발행은 콜러블만.
7. **편집기** — `publishGate` · [다시 발행] 단추 조건에서 노랑을 뺀다(단추 글자 "발행 — 노랑 n 남음"은 그대로). 초안의 EN · ES 탭 = 안내 한 줄만. [발행] 누르면 "번역 중…" · 빨강으로 멈추면 그 한 줄(영어 · 스페인어 판 빨강이 남아 있는 동안 단추 옆에 보임).

## 자동 진행(다섯에 걸리지 않음)
- 저장 뒤 빨강은 초안 · 고친 판에서 한국어 판만 본다(근거: 옛 번역이 단추를 잠그면 [발행]으로 새 번역을 못 만든다).
- 노랑은 어디서나 한국어 판만(근거: 지시서 "초안 동안 한국어 판만" · 발행 뒤 번역 노랑은 막지도 고치지도 않는 돈).
- 번역 한 언어라도 실패하면 발행하지 않고 "발행에 실패했어요."(기존 문구 · 근거: 한국어가 영어 칸에 실려 나가지 않게).
- 외신 쓰기 한도 16,000 → 8,000(근거: 한 언어라 3분의 1 · 여유 둠).
- 새 문구 세 줄은 한국어만이라 `messages.ts` 가 아니라 편집기 글자 상수(기존 토스트 "발행되었습니다."와 같은 자리).
- 그림 글자 번역 모듈(NEWS-7 ②)은 쓰는 곳이 없어져 지운다(번역은 `translateArticleCore` 하나).

## 하지 않음
번역 모델 · 번역 고치는 화면 · 발행된 기사의 옛 번역 고치기 · 빨강 규칙 바꾸기.

## 배너 자리
관리자 화면 — 배너 자리 없음(D-21).
