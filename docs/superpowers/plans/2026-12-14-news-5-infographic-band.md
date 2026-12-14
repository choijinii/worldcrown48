# NEWS-5 · 인포그래픽 직접 넣기 + 요약 띠 — 설계 겸 계획 (2026-12-14)

> 지시서 = `outputs/prompts/PROMPT_ClaudeCode_NEWS-5_인포그래픽직접넣기·요약띠_v1.0_2026-12-14.md` (이 PR 에 함께 넣는다).
> 실행 방식 = 이 세션에서 직접(자동 진행 — 다섯 가지에 걸리지 않음).

## 실측 (main 6014944)

| 지시서 전제 | 실제 코드 | 이 PR 의 처리 |
|---|---|---|
| 저장 때 번역 길이 있다(§4) | 없다. 편집기 저장 = 브라우저가 `news/{slug}` 에 바로 쓰기(`saveArticleFields`) → `onNewsCheck` 가 빨강 + 노랑(Haiku · 하루 200번). 번역(`translateArticleCore`)은 초안 생성 · [템플릿 다시 적용]에서만 돈다 | 새 함수 · 새 AI 비용 없이: 넣을 때 세 언어 판에 같은 그림(글자는 보던 언어 글자)을 넣고, EN · ES 탭에서 같은 입력 칸으로 글자만 고친다(숫자 · 종류 · 강조는 세 언어 함께). 노랑 검사(같은 함수 · 같은 한도)가 그림 · 띠 글자도 읽게 해 번역 안 된 글자를 노랑으로 잡고 [제안대로 고치기]가 그림 · 띠 글자도 고친다. **자동 번역은 보고 끝에 묻는다** |
| 발행된 기사의 고침은 고친 판으로(§3 · D-133) | 고친 판은 사진만(`REVISION_FIELDS = ["photo"]`). 글 고침은 바로 저장 — D-133 번호 메모에 "그때까지 지금처럼 바로 저장" | 지금 규칙(바로 저장) 그대로. 글 고친 판은 새 콜러블 · 규칙이 필요 → **보고 끝에 묻는다** |
| [템플릿 다시 적용] 때 손으로 넣은 조각 | AI 가 글 전체를 새로 쓰고, 답의 hero 는 빠지고 그림은 AI 것으로 바뀐다 → 띠는 사라지고 손으로 넣은 그림도 사라질 수 있다 | 남긴다: 지금 한국어 판에 그림 · 띠가 있으면 그것들을 같은 "글 조각 뒤 자리"에 다시 꽂고 AI 의 새 그림은 버린다(AI 가 만든 그림과 손으로 넣은 그림은 저장 모양이 같아 구분할 수 없다 — 둘 다 대표가 고칠 수 있는 그림이므로 함께 남긴다). [다시 쓰기](외신 · 새 초안)도 같은 규칙으로 새 초안에 옮긴다 |
| 새 기사 지면이 띠를 그리는가 | `ArticleView` 의 `Block` 이 hero 를 옛 부품(어두운 띠 `heroBox`)으로 그린다 | 그 부품을 `components/news/SummaryBand.tsx` 로 떼어 지면 · 편집기가 같은 것을 쓴다(색 · 크기 그대로) |
| 띠 글자 금지 낱말 검사 | `newsCheck.blockTexts` 가 hero 의 kicker · title · subtitle 을 읽는다 | 그대로 · 시험으로 고정 |

## 만드는 것

1. `lib/news/infographic.ts` — `INFOGRAPHIC_MAX_PER_ARTICLE = 2` · `SUMMARY_BAND_MAX_PER_ARTICLE = 1` 를 여기로(서버 `tioKnowledge` 는 이것을 다시 내보낸다 — 지시문 글자는 그대로).
2. `lib/news/deskInsert.ts`(새 순수 모듈)
   - `insertKinds(blocks)` → `{ paragraph: true, infographic: boolean, band: boolean }` (그림 2개 · 띠 1개면 꺼짐)
   - 입력 칸 상태 `FigureForm`(문자열 칸) ↔ 조각: `emptyFigureForm()` · `formFromInfographic(b)` · `infographicFromForm(form, keep?)` (빈 항목 줄은 버림 · 항목 2개 미만 · 숫자 아님 · 제목 없음 → null · 원은 합 0 → null) · `bandFromForm` (제목 없으면 null · 사진 칸 없음)
   - `insertBlockAcrossLangs(body, lang, index, block)` — 세 언어 순서가 같으면 같은 자리에 함께(그림 글자는 세 언어 같은 글자로 시작), 다르면 보는 판만(지금 ＋ 규칙과 같다) · 상한을 넘으면 그대로
   - `replaceFigureAcrossLangs(body, lang, index, next)` — 보는 판은 통째로, 다른 판은 숫자 · 종류 · 강조 · 항목 수만 맞추고 그 판 글자는 남긴다(새 항목 줄은 보는 판 글자로)
   - `removeBlockAcrossLangs` — − 는 문단 · 그림 · 띠(`canRemoveBlock` 넓힘 · 리드 · 클로저 · 옛 숫자 칸 · VS 칸은 그대로 못 뺌)
   - `deskBodyProblem(body)` — 저장 전 검사: 판마다 그림 ≤ 2 · 띠 ≤ 1 · `validateBlocks`(빈 판은 지나감). 문제가 있으면 저장하지 않는다
3. `lib/news/deskKeep.ts`(새 순수 · 서버로 복사) — `keepDeskFigures(oldBody, newBody)`: 위 다시 적용 규칙. 자리 = 그 조각 앞의 글 조각(lead · paragraph · closer) 수 · 새 글이 짧으면 클로저 앞.
4. 서버 — `newsReapplyCore` · `pressDeskCore.rewritePressDraftCore`(새 초안에 옮기는 deps 하나) · `newsProofCore`(그림 · 띠 글자 읽기 · 고치기). 지시문(`tioKnowledge` 글자) · `parseNewsDraftReply` 는 그대로.
5. 화면 — `ArticleEditor`: ＋ → 고르기 창(문단 · 인포그래픽 · 요약 띠 · 상한 안내 8번) · 입력 칸 + 실제 부품 미리 보기 · 그림 · 띠를 누르면 같은 입력 칸으로 고침 · − 로 빼기. 문구는 지시서 §6 그대로(새 열쇠 `newsdesk.insert.*`).

## 문구에 대한 자동 진행
- 입력 칸을 닫는 별도 [취소] 단추는 만들지 않는다(§6 밖 문구) — 새로 넣는 입력 칸은 − 로 닫고, 고치는 입력 칸은 [넣기]로 닫는다.
- 항목 줄 지우기 단추도 만들지 않는다 — 이름 · 숫자를 비운 줄은 [넣기] 때 버린다.
- 그림 아래 설명(`note`)은 입력 칸에 없다(§6 에 없음) — 있던 값은 고쳐도 남긴다.

## 시험
- 유닛(vitest): `lib/__tests__/news.deskInsert.test.ts` · `news.deskKeep.test.ts` · functions `newsReapplyCore` · `pressDeskCore` · `newsProofCore` · `newsDraftAssembly`(AI 답의 hero 는 빠짐 · stats/matchups 조각을 고르기에서 만들 수 없음) · `newsCheck`(띠 금지 낱말 · 그림 숫자)
- 통합(에뮬레이터 · Playwright 서버 시험): `e2e/emulator/news5-insert-server.spec.ts` — 저장 뒤 빨강(그림 숫자) · 발행 잠김 · [템플릿 다시 적용] 뒤 그림 · 띠 남음 · 발행된 기사 저장
- E2E(1440 · 390): `e2e/emulator/news5-insert-editor.spec.ts` — §9 표의 길 · 캡처

## 하지 않는 것
숫자 카드 · VS 칸 · 문체 지시문 · 새 저장 칸 · 규칙 · 새 함수 · 새 AI 호출 · 발행 · [다시 발행] · [경고 풀기] · [초안 만들기] 실서비스 누르기.
