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
  BETA_ALLOWLIST_PATH,
  Beta2AuthError,
  addToBetaAllowlist,
  beta2AccountEmail,
  isBeta2Applicant,
  joinBeta2Core,
  registerBeta2Core,
} from "../core/beta2Core";
import { WaitlistInputError, waitlistDocId } from "../core/waitlistCore";

type Store = Map<string, Record<string, unknown>>;

/** arrayUnion 표지 — 가짜 Firestore 가 진짜와 같은 뜻(없는 것만 더한다)으로 푼다. */
const arrayUnion = (...values: string[]) => ({ __union: values });

function fakeDb(seed: Record<string, Record<string, unknown>> = {}) {
  const store: Store = new Map(Object.entries(seed));
  const db = {
    collection: (col: string) => ({ doc: (id: string) => ({ path: `${col}/${id}` }) }),
    doc: (path: string) => ({
      get: async () => ({ exists: store.has(path) }),
      update: async (data: Record<string, { __union: string[] }>) => {
        const cur = store.get(path);
        if (!cur) throw new Error("not-found");
        const next = { ...cur };
        for (const [key, mark] of Object.entries(data)) {
          const list = Array.isArray(next[key]) ? [...(next[key] as string[])] : [];
          for (const v of mark.__union) if (!list.includes(v)) list.push(v);
          next[key] = list;
        }
        store.set(path, next);
      },
    }),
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

const deps = { serverTime: () => "SERVER_TIME", arrayUnion };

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

describe("addToBetaAllowlist — 통과 명단에 더하기 (BETA-GATE-2 §3-1)", () => {
  const list = (store: Store) => store.get(BETA_ALLOWLIST_PATH)?.emails;

  it("명단 문서 자리는 config/betaAllowlist", () => {
    expect(BETA_ALLOWLIST_PATH).toBe("config/betaAllowlist");
  });

  it("새 주소를 명단 끝에 더한다", async () => {
    const { db, store } = fakeDb({ [BETA_ALLOWLIST_PATH]: { emails: ["first@example.com"] } });
    expect(await addToBetaAllowlist(db, "fan@example.com", deps)).toBe("added");
    expect(list(store)).toEqual(["first@example.com", "fan@example.com"]);
  });

  it("이미 있는 주소는 두 번 들어가지 않는다", async () => {
    const { db, store } = fakeDb({ [BETA_ALLOWLIST_PATH]: { emails: ["fan@example.com"] } });
    await addToBetaAllowlist(db, "fan@example.com", deps);
    expect(list(store)).toEqual(["fan@example.com"]);
  });

  it("대문자 · 공백이 섞인 주소는 소문자로 다듬어 더한다 — 같은 주소면 한 번만", async () => {
    const { db, store } = fakeDb({ [BETA_ALLOWLIST_PATH]: { emails: ["fan@example.com"] } });
    await addToBetaAllowlist(db, "  Fan@Example.COM ", deps);
    await addToBetaAllowlist(db, "New.Fan@Example.com", deps);
    expect(list(store)).toEqual(["fan@example.com", "new.fan@example.com"]);
  });

  it("시험 메일(@wc48.test)은 명단에 넣지 않는다", async () => {
    const { db, store } = fakeDb({ [BETA_ALLOWLIST_PATH]: { emails: [] } });
    expect(await addToBetaAllowlist(db, "e2e-1@wc48.test", deps)).toBe("test-skipped");
    expect(list(store)).toEqual([]);
  });

  it("명단 문서가 없으면 만들지 않고 넘어간다", async () => {
    const { db, store } = fakeDb();
    expect(await addToBetaAllowlist(db, "fan@example.com", deps)).toBe("no-list");
    expect(store.has(BETA_ALLOWLIST_PATH)).toBe(false);
  });
});

describe("registerBeta2Core — 신청이 저장되면 통과 명단에도 (BETA-GATE-2 §3-1)", () => {
  const seed = () => fakeDb({ [BETA_ALLOWLIST_PATH]: { emails: ["first@example.com"] } });
  const list = (store: Store) => store.get(BETA_ALLOWLIST_PATH)?.emails;

  it("새 신청 → 신청 저장 + 명단에 소문자로", async () => {
    const { db, store } = seed();
    expect(await registerBeta2Core(db, { email: " Fan@Example.COM" }, deps)).toEqual({ status: "registered" });
    expect(store.has(`${BETA2_COLLECTION}/${waitlistDocId("fan@example.com")}`)).toBe(true);
    expect(list(store)).toEqual(["first@example.com", "fan@example.com"]);
  });

  it("같은 메일로 다시 신청 → duplicate · 명단은 그대로 한 번", async () => {
    const { db, store } = seed();
    await registerBeta2Core(db, { email: "fan@example.com" }, deps);
    expect(await registerBeta2Core(db, { email: "FAN@example.com" }, deps)).toEqual({ status: "duplicate" });
    expect(list(store)).toEqual(["first@example.com", "fan@example.com"]);
  });

  it("다시 신청한 메일이 명단에 없으면 그때도 명단에 더한다 — 신청 문서는 그대로 하나", async () => {
    const { db, store } = seed();
    // 명단 추가 없이 신청만 저장돼 있던 분(첫 신청자 · 처음에 명단 추가가 실패한 분).
    store.set(`${BETA2_COLLECTION}/${waitlistDocId("early@example.com")}`, { email: "early@example.com", createdAt: "SERVER_TIME" });
    expect(await registerBeta2Core(db, { email: " Early@Example.com" }, deps)).toEqual({ status: "duplicate" });
    expect(list(store)).toEqual(["first@example.com", "early@example.com"]);
    expect([...store.keys()].filter((k) => k.startsWith(BETA2_COLLECTION))).toHaveLength(1);
  });

  it("시험 메일을 다시 신청해도 명단에 들어가지 않는다", async () => {
    const { db, store } = seed();
    await registerBeta2Core(db, { email: "e2e-1@wc48.test" }, deps);
    expect(await registerBeta2Core(db, { email: "e2e-1@wc48.test" }, deps)).toEqual({ status: "duplicate" });
    expect(list(store)).toEqual(["first@example.com"]);
  });

  it("다시 신청 때 명단 추가가 실패해도 duplicate 로 돌아온다", async () => {
    const { db } = seed();
    await registerBeta2Core(db, { email: "fan@example.com" }, deps);
    const seen: unknown[] = [];
    const res = await registerBeta2Core(db, { email: "fan@example.com" }, {
      ...deps,
      arrayUnion: () => {
        throw new Error("boom");
      },
      onAllowlistError: (err) => seen.push(err),
    });
    expect(res).toEqual({ status: "duplicate" });
    expect(seen).toHaveLength(1);
  });

  it("시험 메일 신청 → 시험 모음에만 · 명단은 그대로", async () => {
    const { db, store } = seed();
    await registerBeta2Core(db, { email: "e2e-1@wc48.test" }, deps);
    expect(list(store)).toEqual(["first@example.com"]);
  });

  it("명단 추가가 실패해도 신청은 registered 로 돌아오고, 실패는 알림(로그)으로 넘긴다 — 주소는 넘기지 않는다", async () => {
    const { db, store } = seed();
    const seen: unknown[] = [];
    const res = await registerBeta2Core(db, { email: "fan@example.com" }, {
      ...deps,
      arrayUnion: () => {
        throw new Error("boom");
      },
      onAllowlistError: (err) => seen.push(err),
    });
    expect(res).toEqual({ status: "registered" });
    expect(store.has(`${BETA2_COLLECTION}/${waitlistDocId("fan@example.com")}`)).toBe(true);
    expect(list(store)).toEqual(["first@example.com"]);
    expect(seen).toHaveLength(1);
    expect(String((seen[0] as Error).message)).not.toContain("fan@example.com");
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
  it("명단 추가에 진짜 arrayUnion 을 넘기고, 실패를 로그에 남긴다", () => {
    expect(src).toMatch(/arrayUnion: \(\.\.\.values\) => FieldValue\.arrayUnion\(\.\.\.values\)/);
    expect(src).toMatch(/onAllowlistError:[\s\S]*logger\.error\("registerBeta2: allowlist add failed"/);
  });
  it("index.ts 가 내보낸다", () => {
    const index = readFileSync(path.join(__dirname, "../index.ts"), "utf8");
    expect(index).toContain('export { registerBeta2 } from "./registerBeta2";');
  });
});

describe("BETA-GATE-3 — 로그인한 계정의 메일로 자동 베타 신청", () => {
  const google = (email: string, verified = true) => ({
    uid: "u1",
    token: { email, email_verified: verified, firebase: { sign_in_provider: "google.com" } },
  });
  const LIST = { [BETA_ALLOWLIST_PATH]: { emails: ["first@example.com"] } };
  const applicants = (store: Store) => [...store.keys()].filter((k) => k.startsWith(`${BETA2_COLLECTION}/`));

  describe("beta2AccountEmail", () => {
    it("로그인 계정의 메일을 소문자로 다듬어 돌려준다", () => {
      expect(beta2AccountEmail(google("  Fan@Example.COM "))).toBe("fan@example.com");
    });
    it("로그인 없음 · 익명 계정 · 메일 없음 · 메일 미확인은 Beta2AuthError", () => {
      expect(() => beta2AccountEmail(undefined)).toThrow(Beta2AuthError);
      expect(() => beta2AccountEmail({ uid: "a", token: { firebase: { sign_in_provider: "anonymous" } } })).toThrow(
        Beta2AuthError,
      );
      expect(() => beta2AccountEmail({ uid: "a", token: {} })).toThrow(Beta2AuthError);
      expect(() => beta2AccountEmail(google("fan@example.com", false))).toThrow(Beta2AuthError);
    });
  });

  describe("joinBeta2Core", () => {
    it("새 메일 → 신청 명단에 저장하고 통과 명단에도 더한다", async () => {
      const { db, store } = fakeDb(LIST);
      expect(await joinBeta2Core(db, google("fan@example.com"), { lang: "es" }, deps)).toEqual({ status: "registered" });
      expect(store.get(`${BETA2_COLLECTION}/${waitlistDocId("fan@example.com")}`)).toEqual({
        email: "fan@example.com",
        createdAt: "SERVER_TIME",
        lang: "es",
      });
      expect(store.get(BETA_ALLOWLIST_PATH)?.emails).toEqual(["first@example.com", "fan@example.com"]);
    });

    it("이미 있는 메일 → duplicate · 더 저장하지 않는다 · 통과 명단에 없으면 그때 더한다", async () => {
      const { db, store } = fakeDb(LIST);
      await registerBeta2Core(db, { email: "fan@example.com" }, deps);
      store.set(BETA_ALLOWLIST_PATH, { emails: ["first@example.com"] });
      expect(await joinBeta2Core(db, google("fan@example.com"), {}, deps)).toEqual({ status: "duplicate" });
      expect(applicants(store)).toHaveLength(1);
      expect(store.get(BETA_ALLOWLIST_PATH)?.emails).toEqual(["first@example.com", "fan@example.com"]);
    });

    it("대문자가 섞인 계정 메일은 소문자 한 건으로 — 메일 칸으로 먼저 신청한 분과 같은 문서", async () => {
      const { db, store } = fakeDb(LIST);
      await registerBeta2Core(db, { email: "fan@example.com" }, deps);
      expect(await joinBeta2Core(db, google("Fan@Example.com"), {}, deps)).toEqual({ status: "duplicate" });
      expect(applicants(store)).toHaveLength(1);
    });

    it("시험 메일(@wc48.test) 계정은 시험 모음에만 · 통과 명단에 넣지 않는다", async () => {
      const { db, store } = fakeDb(LIST);
      await joinBeta2Core(db, google("e2e-1@wc48.test"), {}, deps);
      expect(store.has(`${BETA2_TEST_COLLECTION}/${waitlistDocId("e2e-1@wc48.test")}`)).toBe(true);
      expect(applicants(store)).toHaveLength(0);
      expect(store.get(BETA_ALLOWLIST_PATH)?.emails).toEqual(["first@example.com"]);
    });

    it("화면이 보낸 email 은 보지 않는다 — 남의 메일로 신청할 수 없다", async () => {
      const { db, store } = fakeDb(LIST);
      await joinBeta2Core(db, google("me@example.com"), { email: "someone.else@example.com" }, deps);
      expect(applicants(store)).toEqual([`${BETA2_COLLECTION}/${waitlistDocId("me@example.com")}`]);
    });

    it("익명 계정은 Beta2AuthError · 아무것도 저장하지 않는다", async () => {
      const { db, store } = fakeDb();
      await expect(
        joinBeta2Core(db, { uid: "a", token: { firebase: { sign_in_provider: "anonymous" } } }, {}, deps),
      ).rejects.toBeInstanceOf(Beta2AuthError);
      expect(store.size).toBe(0);
    });
  });

  describe("isBeta2Applicant", () => {
    it("신청한 메일은 true(대문자로 물어도) · 안 한 메일은 false · 시험 메일은 시험 모음에서 본다", async () => {
      const { db } = fakeDb();
      await registerBeta2Core(db, { email: "fan@example.com" }, deps);
      await registerBeta2Core(db, { email: "e2e-1@wc48.test" }, deps);
      expect(await isBeta2Applicant(db, "FAN@example.com")).toBe(true);
      expect(await isBeta2Applicant(db, "other@example.com")).toBe(false);
      expect(await isBeta2Applicant(db, "e2e-1@wc48.test")).toBe(true);
    });
  });

  it("index.ts 가 joinBeta2 를 내보낸다", () => {
    const index = readFileSync(path.join(__dirname, "../index.ts"), "utf8");
    expect(index).toContain('export { joinBeta2 } from "./joinBeta2";');
  });
});
