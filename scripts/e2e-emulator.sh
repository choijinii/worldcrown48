#!/usr/bin/env bash
# IMAGE-1 PR 1 — 에뮬레이터 E2E 판 (지시서 §11.3).
#
# 실제 Firebase 를 하나도 부르지 않는다: auth · firestore · storage · functions 에뮬레이터 위에
# `next start` 를 띄우고 Playwright(e2e/emulator)를 돌린다. 프로젝트 id 는 demo-wc48 — "demo-" 로
# 시작하는 id 는 에뮬레이터가 실제 프로젝트에 절대 닿지 않게 막는다.
#
#   bash scripts/e2e-emulator.sh            # 전부
#   bash scripts/e2e-emulator.sh image1-editor   # 이름에 이 글자가 든 spec 만
#   PW_CONFIG=playwright.beta.config.ts bash scripts/e2e-emulator.sh   # BETA-PASS-1 — 커튼 켜진 서버 판
set -euo pipefail
cd "$(dirname "$0")/.."

export NEXT_PUBLIC_USE_EMULATORS=1
export NEXT_PUBLIC_FIREBASE_API_KEY=demo-api-key
export NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-wc48
export NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=localhost
export NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=demo-wc48.appspot.com
export NEXT_PUBLIC_FIREBASE_APP_ID=1:000000000000:web:0000000000000000
export NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=000000000000
export NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=
export NEXT_PUBLIC_ADMIN_UID=e2e-admin
export E2E_ADMIN_UID=e2e-admin

# 함수 에뮬레이터의 비밀 값 — 가짜. AI·유튜브 콜러블은 이 판에서 부르지 않는다(시험이 막는다).
cat > functions/.secret.local <<SECRETS
ADMIN_UID=e2e-admin
ANTHROPIC_API_KEY=e2e-dummy
YOUTUBE_API_KEY=e2e-dummy
IP_HASH_SALT=e2e-dummy
BRAVE_SEARCH_API_KEY=e2e-dummy
BETA_PASS_SECRET=e2e-beta-pass-secret
SECRETS
# 대회가 열리면 도는 기존 트리거(뉴스 초안 AI)가 바깥 AI 주소를 부르지 않게 닫힌 로컬 주소로 돌린다
# (Anthropic SDK 는 ANTHROPIC_BASE_URL 을 읽는다). 지시서 §11.3 — 바깥 사이트를 부르지 않는다.
# IMAGE-1 PR 2 — 이미지 검색은 진짜 Brave 대신 시험이 띄우는 가짜 서버(고정 포트 9311)를 부른다.
# 함수는 에뮬레이터에서만 BRAVE_API_BASE 를 읽는다(실서비스는 늘 api.search.brave.com).
# LAB-FIX-5 3-3 — AI 주소는 9313: 아무도 듣지 않으면 지금처럼 닫힌 주소(연결 거부)이고, 조건 확인 웹 검색 시험
#   (lab-websearch.spec)만 그 자리에 가짜 AI 를 띄운다.
# LAB-FIX-6 3-1 — 웹 검색 켜고 끄기(ENTRY_WEB_SEARCH). 비우면 켬. `ENTRY_WEB_SEARCH=off bash scripts/e2e-emulator.sh lab-websearch`
#   로 "끔" 시험(lab-websearch ③)만 돈다.
# 대표 승인 2026-11-26 — 뉴스 초안 AI(대회가 열릴 때 · Champion 이 정해질 때 도는 트리거)는 에뮬레이터에서 끈다.
#   닫힌 AI 주소를 부르다 한 번에 약 1.2초씩 헛돌아, 대회를 많이 만드는 시험 뒤에는 라운드를 넘기는 함수가 차례를 못 받았다.
#   함수는 에뮬레이터 안에서만 이 스위치를 듣는다(functions/src/core/newsAiSwitch.ts).
#   NEWS-0a — `NEWS_DRAFT_AI=on bash scripts/e2e-emulator.sh e2e/emulator/news0a-test-drafts.spec.ts` 로 켜면 뉴스 초안
#   시험(가짜 AI 9313)만 돈다. 기본은 그대로 끔.
# IMAGE-1 PR 3 — 영상 대회 크라운 카드의 유튜브 썸네일도 시험이 띄우는 가짜 서버(9312) · 에뮬레이터에서만 YT_THUMB_BASE.
# ENTRY-VIDEO-1 — [영상 바꾸기]의 유튜브 확인(videos.list)도 가짜 서버(9314) · 에뮬레이터에서만 YT_API_BASE.
cat > functions/.env.local <<ENVS
ANTHROPIC_BASE_URL=http://127.0.0.1:9313
BRAVE_API_BASE=http://127.0.0.1:9311
YT_THUMB_BASE=http://127.0.0.1:9312
YT_API_BASE=http://127.0.0.1:9314
ENTRY_WEB_SEARCH=${ENTRY_WEB_SEARCH:-}
NEWS_DRAFT_AI=${NEWS_DRAFT_AI:-off}
ENVS
trap 'rm -f functions/.secret.local functions/.env.local' EXIT

if [ "${SKIP_BUILD:-0}" != "1" ]; then
  (cd functions && npm run build)
  npx next build
fi

npx firebase emulators:exec --project demo-wc48 --only auth,firestore,storage,functions \
  "npx playwright test -c ${PW_CONFIG:-playwright.emulator.config.ts} ${1:-}"
