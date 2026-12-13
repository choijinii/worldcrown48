/**
 * LOAD-1 부하 시험 도구의 통합 시험(에뮬레이터 Firestore). `npm run test:load` 로만 돈다 —
 * 5만 건 심기가 있어 기존 `test:rules`(여러 CI 작업이 부른다)에는 넣지 않는다.
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/load/**/*.test.ts"],
    testTimeout: 600_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
