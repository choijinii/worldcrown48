#!/usr/bin/env bash
# LOAD-1 차트 증분 집계 부하 시험 — 처음부터 끝까지 (에뮬레이터 전용 · 비용 0원).
#
#   bash scripts/load/run-load-e2e.sh                                  # 작은 규모(40 · 80 · 120판)
#   LOAD1_STAGES=1000,5000,10000,20000 bash scripts/load/run-load-e2e.sh  # 본 측정
#
# 순서: 함수 코드 빌드 → (SKIP_BUILD=1 이 아니면) 화면 빌드 → 에뮬레이터(auth · firestore · storage) 안에서
#   지휘자(run-load.mjs: 판 심기 · 발표 재기 · 검산 · 결과 파일) → Playwright(e2e/load: 차트 화면 캡처).
# 함수 에뮬레이터는 띄우지 않는다 — votes 생성 트리거(advanceRound)가 심는 기록마다(최대 약 94만 번) 돈다.
# 프로젝트 id 는 demo-wc48 — "demo-" 프로젝트는 에뮬레이터가 실제 프로젝트에 닿지 않게 막는다.
set -euo pipefail
cd "$(dirname "$0")/../.."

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
export LOAD1_TID="${LOAD1_TID:-load1T}"
STAGES="${LOAD1_STAGES:-40,80,120}"
OUT="${LOAD1_OUT:-outputs/load-1}"

(cd functions && npm run build)
if [ "${SKIP_BUILD:-0}" != "1" ]; then
  npx next build
fi

# 94만 건을 에뮬레이터 메모리에 들고 있으려면 자바 힙이 넉넉해야 한다.
export JAVA_TOOL_OPTIONS="${JAVA_TOOL_OPTIONS:--Xmx12g}"
npx firebase emulators:exec --project demo-wc48 --only auth,firestore,storage \
  "node scripts/load/run-load.mjs --stages ${STAGES} --tid ${LOAD1_TID} --out ${OUT} ${LOAD1_ARGS:-} && npx playwright test -c playwright.load.config.ts e2e/load/load1-chart.spec.ts"
