/**
 * CELEB-1B(쪽지 D-184) — 진짜 스크립트 functions/scripts/set-category.mjs 를 에뮬레이터에 돌린다.
 *
 *   실서비스 2026-12-29 모양(10개 · order 1~10)에서 시작 → 미리 보기는 0건 씀 → 더하기 → 편집기 목록에 있고 팬 목록에 없음 →
 *   두 번째 실행은 아무것도 안 바꿈 → live → 팬 목록 K-POP · CREATOR · CELEB → 또 live 는 0건
 *
 * Emulator-backed: run via `npm run test:rules`.
 */
import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { SEED_CATEGORIES } from "../../functions/scripts/seed-categories.lib.mjs";
import { CATEGORY_STATUSES, selectCategories, validateCategoryDoc } from "../../lib/taxonomy/category";
import { tabCategories } from "../../lib/arenaHome/arenaHome";

const PROJECT_ID = "wc48-category-celeb";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";

let app: App;
let db: Firestore;
const run = (...args: string[]) =>
  execFileSync("node", ["functions/scripts/set-category.mjs", ...args], {
    env: { ...process.env, GCLOUD_PROJECT: PROJECT_ID, FIREBASE_ADMIN_SDK_KEY: "" },
    encoding: "utf8",
  });
const read = async () => (await db.collection("categories").get()).docs.map((d) => validateCategoryDoc({ ...d.data(), id: d.id }));
const fanTabs = async () => tabCategories(await read()).map((c) => c.id);

beforeAll(async () => {
  app = initializeApp({ projectId: PROJECT_ID }, "category-celeb");
  db = getFirestore(app);
  await db.recursiveDelete(db.collection("categories"));
  const old = SEED_CATEGORIES.filter((c) => c.id !== "CELEB");
  await Promise.all(old.map((c, i) => db.doc(`categories/${c.id}`).set({ ...c, order: i + 1 })));
});
afterAll(async () => {
  await deleteApp(app);
});

describe("set-category.mjs — CELEB 예정 → 공개", () => {
  it("한 번에 끝까지", async () => {
    const start = await read();
    expect(run("--add", "CELEB")).toContain("미리 보기만 했다");
    expect(await read()).toEqual(start);

    run("--add", "CELEB", "--apply");
    const added = await read();
    const editor = selectCategories(added, CATEGORY_STATUSES);
    expect(editor.map((c) => c.id)).toEqual(SEED_CATEGORIES.map((c) => c.id));
    expect(editor[2]).toEqual({ id: "CELEB", name: { ko: "셀럽", en: "CELEB", es: "CELEB" }, status: "scheduled", phase: 1, order: 2 });
    expect(await fanTabs()).toEqual(["KPOP", "CREATOR"]);
    // 뒤 8개는 한 글자도 바뀌지 않는다
    const rest = (l: typeof start) => l.filter((c) => !["KPOP", "CREATOR", "CELEB"].includes(c.id));
    expect(rest(added)).toEqual(rest(start));

    expect(run("--add", "CELEB", "--apply")).toContain("이미 있음");
    expect(await read()).toEqual(added);

    run("--status", "CELEB", "live", "--apply");
    expect(await fanTabs()).toEqual(["KPOP", "CREATOR", "CELEB"]);
    const live = await read();
    expect(run("--status", "CELEB", "live", "--apply")).toContain("이미 live");
    // 공개한 뒤 더하기를 다시 돌려도 예정으로 되돌아가지 않는다
    run("--add", "CELEB", "--apply");
    expect(await read()).toEqual(live);
  }, 60_000);

  it("모르는 명령 · 모르는 상태는 쓰지 않고 실패로 끝난다", async () => {
    const before = await read();
    expect(() => run("--status", "CELEB", "open", "--apply")).toThrow();
    expect(() => run("--add", "NOPE", "--apply")).toThrow();
    expect(() => run("--apply")).toThrow();
    expect(await read()).toEqual(before);
  }, 60_000);
});
