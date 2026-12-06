/**
 * beta2Core — 2차 베타 신청 저장 핵심 (LANDING-1 §4-8).
 *
 * 가짜 Firestore(메모리)로 저장 모양 · 중복 · 시험 도메인 · 입력 다듬기를 본다. 진짜 트랜잭션은
 * 에뮬레이터 시험(tests/rules/beta2-register.store.test.ts)이 맡는다.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  BETA2_COLLECTION,
  BETA2_TEST_COLLECTION,
  registerBeta2Core,
} from "../core/beta2Core";
import { WaitlistInputError, waitlistDocId } from "../core/waitlistCore";

type Store = Map<string, Record<string, unknown>>;

function fakeDb() {
  const store: Store = new Map();
  const db = {
    collection: (col: string) => ({ doc: (id: string) => ({ path: `${col}/${id}` }) }),
    runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        get: async (ref: { path: string }) => ({ exists: store.has(ref.path) }),
        create: (ref: { path: string }, data: Record<string, unknown>) => {
          if (store.has(ref.path)) throw new Error("already-exists");
          store.set(ref.path, data);
        },
      }),
  };
  return { db: db as unknown as Parameters<typeof registerBeta2Core>[0], store };
}

const deps = { serverTime: () => "SERVER_TIME" };

describe("registerBeta2Core — 저장", () => {
  it("메일을 다듬어(공백 · 소문자) beta2Applicants 에 한 번 저장한다", async () => {
    const { db, store } = fakeDb();
    const res = await registerBeta2Core(db, { email: "  Fan@Example.COM " }, deps);
    expect(res).toEqual({ status: "registered" });
    const key = `${BETA2_COLLECTION}/${waitlistDocId("fan@example.com")}`;
    expect([...store.keys()]).toEqual([key]);
    expect(store.get(key)).toEqual({ email: "fan@example.com", createdAt: "SERVER_TIME" });
  });

  it("같은 메일을 대문자 · 공백을 달리해 다시 신청하면 duplicate 이고 더 저장하지 않는다", async () => {
    const { db, store } = fakeDb();
    await registerBeta2Core(db, { email: "fan@example.com" }, deps);
    const again = await registerBeta2Core(db, { email: " FAN@example.com" }, deps);
    expect(again).toEqual({ status: "duplicate" });
    expect(store.size).toBe(1);
  });

  it("lang 과 처음 들어온 경로를 first_utm_* 로 붙인다 — 없는 칸은 만들지 않는다", async () => {
    const { db, store } = fakeDb();
    await registerBeta2Core(
      db,
      { email: "fan@example.com", lang: "es", utm: { source: "email", medium: "mail", campaign: " beta2 ", junk: "x" } },
      deps,
    );
    expect([...store.values()][0]).toEqual({
      email: "fan@example.com",
      createdAt: "SERVER_TIME",
      lang: "es",
      first_utm_source: "email",
      first_utm_medium: "mail",
      first_utm_campaign: "beta2",
    });
  });

  it("모르는 언어 · 모양이 틀린 utm 은 버린다", async () => {
    const { db, store } = fakeDb();
    await registerBeta2Core(db, { email: "fan@example.com", lang: "fr", utm: "email" }, deps);
    expect([...store.values()][0]).toEqual({ email: "fan@example.com", createdAt: "SERVER_TIME" });
  });

  it("선착순 번호를 매기지 않는다", async () => {
    const { db, store } = fakeDb();
    await registerBeta2Core(db, { email: "fan@example.com" }, deps);
    expect([...store.values()][0]).not.toHaveProperty("founding_rank");
  });

  it("시험 메일(@wc48.test)은 시험 모음에만 저장한다", async () => {
    const { db, store } = fakeDb();
    await registerBeta2Core(db, { email: "e2e-1@wc48.test" }, deps);
    expect([...store.keys()]).toEqual([`${BETA2_TEST_COLLECTION}/${waitlistDocId("e2e-1@wc48.test")}`]);
  });

  it.each(["", "fan", "fan@", "fan@example", undefined, 42])("형식이 틀린 메일 %j 은 WaitlistInputError", async (email) => {
    const { db, store } = fakeDb();
    await expect(registerBeta2Core(db, { email }, deps)).rejects.toBeInstanceOf(WaitlistInputError);
    expect(store.size).toBe(0);
  });
});

describe("registerBeta2 콜러블 — 사전 등록과 같은 틀", () => {
  const src = readFileSync(path.join(__dirname, "../registerBeta2.ts"), "utf8");

  it("속도 제한은 사전 등록과 같은 값(WAITLIST_RATE_LIMIT · WAITLIST_RATE_WINDOW_MS)", () => {
    expect(src).toMatch(/createUidRateLimiter\(WAITLIST_RATE_LIMIT, WAITLIST_RATE_WINDOW_MS\)/);
  });
  it("로그인 없이 부르는 공개 호출 · 허용 출처만", () => {
    expect(src).toMatch(/invoker: "public"/);
    expect(src).toMatch(/cors: ALLOWED_ORIGINS/);
  });
  it("메일을 로그에 남기지 않는다", () => {
    expect(src).not.toMatch(/logger\.\w+\([^)]*email/);
  });
  it("index.ts 가 내보낸다", () => {
    const index = readFileSync(path.join(__dirname, "../index.ts"), "utf8");
    expect(index).toContain('export { registerBeta2 } from "./registerBeta2";');
  });
});
