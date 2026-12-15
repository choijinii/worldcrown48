# NEWS-9 계획 — 세로 사진 옆 흐름 · 사진 자리

1. RED → GREEN `photoPlacement` · `isPortrait` · `carryPlacement`(lib/news/articlePhoto.ts) — 고른 값 우선 · 세로 = 오른쪽 · 가로 · 정사각 = 가운데 · 모름 = 가운데 · 잰 값 · 사진 바뀌어도 고른 자리 보존 · 사진 없음.
2. `ArticlePhoto` 에 width · height · placement(선택 칸) · `isValidArticlePhoto` 는 그대로 받음.
3. RED → GREEN 함수 `setPressPhotoCore` action `place`(초안 = 기사 · 발행 = 고친 판) · upload 에 폭 · 높이 · 폴더 사진 고를 때 deps.imageSize · 새 사진에 고른 자리 옮기기.
4. 지면 `ArticleView` · CSS(띄움 40% · clear · 좁은 화면) · 옛 기사 브라우저 재기(`useMeasuredSize`).
5. 편집기 `PressPhotoBox` "사진 자리" 셋 · 편집기 지면 같은 띄움 · 문구 §4.
6. 통합: 편집기 그리기(사진 자리 단추 · 사진 없으면 없음) · 규칙(브라우저가 photo 못 바꿈 그대로).
7. E2E `news9-portrait-photo`(1440 · 390): §7 표 — 좌표 단언(글 상자와 사진 상자 안 겹침 · 옆에 놓임) · 전후 캡처 · 배너 자리.
8. 원장 · CLAUDE.md · LANGUAGE.md · 실서비스 세로 사진 건수(읽기만).
