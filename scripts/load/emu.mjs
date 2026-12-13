/**
 * LOAD-1 공용 — 에뮬레이터 가드 + 빌드된 함수 코드(functions/lib) 불러오기.
 *
 * 실서비스에 절대 닿지 않게: FIRESTORE_EMULATOR_HOST 가 없거나 프로젝트 id 가 "demo-" 로 시작하지 않으면 멈춘다
 * ("demo-" 프로젝트는 에뮬레이터가 실제 프로젝트에 닿지 않게 막는다).
 * 발표 코드는 `cd functions && npm run build` 로 만든 그대로를 부른다 — 실서비스가 돌리는 것과 같은 코드.
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-wc48";

export function guardEmulator() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("FIRESTORE_EMULATOR_HOST 가 없다 — 에뮬레이터에서만 돈다");
  if (!PROJECT_ID.startsWith("demo-")) throw new Error(`프로젝트 id ${PROJECT_ID} — demo- 로 시작해야 한다`);
  process.env.GCLOUD_PROJECT = PROJECT_ID;
}

guardEmulator();

const fnRequire = createRequire(join(ROOT, "functions", "package.json"));
/** functions/lib 안의 모듈 (예: "core/rankingAccumStore"). */
export const fnLib = (p) => fnRequire(join(ROOT, "functions", "lib", p));
/** functions 쪽 firebase-admin — 발표 코드와 같은 꾸러미라 Timestamp · FieldValue 를 섞어 써도 된다. */
export const fnAdmin = (p) => fnRequire(p);

export const adminDb = fnLib("admin").adminDb;
export const { Timestamp } = fnAdmin("firebase-admin/firestore");

/** 한 줄 결과 표지 — firebase-functions 기록(logger)이 같은 stdout 에 섞이므로 이 표지로 찾는다. */
export const RESULT_MARK = "LOAD1_RESULT ";
export const emitResult = (obj) => process.stdout.write(`${RESULT_MARK}${JSON.stringify(obj)}\n`);

/** --key value 인자. */
export function args(argv = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[a.slice(2)] = true;
    else {
      out[a.slice(2)] = next;
      i++;
    }
  }
  return out;
}
