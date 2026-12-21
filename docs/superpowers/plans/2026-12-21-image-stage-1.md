# IMAGE-STAGE-1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (대표가 순서를 정해 줌 — 본 세션에서 직접 실행).

**Goal:** 이미지 대회의 매치·결승 무대 칸을 같은 크기 정사각형으로, 사진은 잘리지 않게 통째로(흐린 같은 사진 배경).

**Architecture:** 크기는 `lib/arena/stageLayout.ts` 에 `shape: "square"` 분기(순수 함수). 이미지 대회 판단은
`lib/arena/stageShape.ts`. 무대 부품은 `imageStage` 하나를 받아 레이아웃 옵션과 `data-stage-shape`·`data-stage-arrange` 를 단다.

**Tech Stack:** Next.js 14 · CSS Modules · vitest · Playwright(에뮬레이터)

**Spec:** `docs/superpowers/specs/2026-12-21-image-stage-1-design.md`

## Global Constraints
- 영상 대회 무대(16:9 · 크기 · 확대)는 한 픽셀도 바뀌지 않는다 — 기존 stageLayout 시험 23개가 그대로 통과.
- 색은 토큰만(raw hex 금지 · `npm run check:hex`). 금지 낱말 없음. 새 화면 문구 없음.
- 휴대폰 세로 기본 = side(A). `IMAGE_PORTRAIT_ARRANGE` 한 줄 + 주소 `?imgStage=side|stack` 으로 바뀜.

## Review Focus
1. 내려진 그림(takenDown) 칸 — 이니셜, 정사각형 유지. → Task 2 유닛.
2. `mediaKind` 없는 옛 이미지 대회 — 엔트리로 판단. → Task 1 유닛.
3. 아주 낮은 화면(1024×600, 390×600) — 칸이 120 아래로 줄지 않는다. → Task 1 유닛.
4. 휴대폰 세로 A 에서 "가로로 돌리면…" 안내·배너가 그대로 보인다. → Task 4 E2E 캡처.
5. 결승 휴대폰 세로 A(2+1) 칸 크기가 매치와 같다. → Task 1 유닛.

---

### Task 1: 정사각형 크기 계산 + 이미지 대회 판단
**Files:** Modify `lib/arena/stageLayout.ts` · Create `lib/arena/stageShape.ts` · Test `lib/__tests__/arena/stageLayout.test.ts`, `lib/__tests__/arena/stageShape.test.ts`

**Interfaces (Produces):**
- `type StageShape = "wide" | "square"` · `type PortraitArrange = "side" | "stack"` · `IMAGE_PORTRAIT_ARRANGE: PortraitArrange = "side"`
- `computeStageLayout(input, opts?: { shape?: StageShape; arrange?: PortraitArrange })`, `computeFinalLayout(같은 opts)`; `StageLayout` 에 `shape` · `arrange` 필드.
- `isImageTournament(t: { mediaKind?: "video"|"image" } | null, contestants: { media?: ContestantMedia }[]): boolean`
- `pickPortraitArrange(search: string | null): PortraitArrange`

- [ ] 실패 시험: 1440×900(top 190) 매치 square → base=big=small, w=h, frameW=2s+40; 390×844 side → s=178, frameW=366; stack → 위아래 s ≤ 364; 844×390 → 두 칸 s ≤ 284; 결승 side 2+1 s=178; 1024×600 · 390×600 하한 120; wide 결과는 opts 없이와 같다.
- [ ] 구현 → 통과 → 커밋.

### Task 2: 칸 안 그림 두 장(흐린 배경 + 통째로)
**Files:** Modify `components/arena/StageSide.tsx`, `components/arena/stage.module.css` · Test `lib/__tests__/arena/stageStill.test.ts`
- [ ] 실패 시험: `stage-still-blur`(aria-hidden, 같은 src) + `stage-still`(object-position 없음); 내려진 그림은 둘 다 없음.
- [ ] 구현(CSS `.stillBlur` cover+blur 토큰 없는 값 · `.stillFit` contain) → 통과 → 커밋.

### Task 3: 무대 부품 연결
**Files:** Modify `SplitStage.tsx`, `FinalStage.tsx`, `useStageViewport.ts`, `app/arena/[tournamentId]/page.tsx`, `stage.module.css` · Test `lib/__tests__/arena/stageSquare.test.ts`(통합 — 부품을 그려 data 속성 확인)
- [ ] 실패 시험 → 구현(`imageStage` prop · 정사각형이면 확대 없음 · side 배치 CSS · 결승 2+1) → 통과 → 커밋.

### Task 4: E2E (에뮬레이터)
**Files:** Create `e2e/emulator/image-stage-1.spec.ts` · Modify `.github/workflows/image1-e2e.yml`(경로 명시 단계)
- [ ] 세로·가로 색 띠 그림으로 1440 · 390(side · stack) 무대: 정사각형 · 같은 크기 · 띠 4색이 칸 안에 보임 · 호버해도 크기 그대로 · 결승 정사각형 3칸 · 영상 대회 16:9 그대로. 캡처는 `outputs/image-stage-1-evidence/`.
- [ ] 실행 통과 → 커밋.

### Task 5: 마무리
- [ ] `npm run typecheck` · `npm run lint` · `npm run check:hex` · 전체 vitest · 기존 무대 E2E(image1-stage-cover-chart-card) → PR.
- [ ] 미리보기 주소에서 숨김 대회를 1440×900 · 390×844 로 끝까지 걸어 사전 점검 표 + 캡처(휴대폰 칸 픽셀).
