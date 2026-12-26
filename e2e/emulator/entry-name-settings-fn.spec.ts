/**
 * ENTRY-NAME 화면 PR A 앞 서버 조각 (원장 D-170 · 승인 문구 8) — 이름 검색비 한도 읽기 · 저장 콜러블.
 * 진짜 함수(에뮬레이터) · 진짜 Firestore. 화면은 다음 PR(편집기 안 이름 찾기)이 붙인다.
 *
 *   ① 기본 15달러 · 이번 달 사용량이 한도면 reached · 저장하면 config/name_lookup 이 바뀌고 usdPer1000 은 그대로
 *   ② 1~1000 밖은 bad-number 로 거절 · 관리자가 아니면 읽기 · 저장 모두 거절
 */
import { expect, test } from "@playwright/test";
import { ADMIN_UID, PROJECT_ID, adminApp, db, resetEmulators } from "./helpers";

test.beforeEach(async () => {
  await resetEmulators();
});

async function idToken(uid: string): Promise<string> {
  const custom = await adminApp().auth().createCustomToken(uid, uid === ADMIN_UID ? { admin: true } : {});
  const r = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return ((await r.json()) as { idToken: string }).idToken;
}

type Body = { result?: { monthlyBudgetUsd: number; reached: boolean }; error?: { status?: string; details?: { code?: string } } };
async function call(fn: string, data: unknown, uid = ADMIN_UID): Promise<Body> {
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT_ID}/asia-northeast3/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await idToken(uid)}` },
    body: JSON.stringify({ data }),
  });
  return (await r.json()) as Body;
}

const month = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7);

test("① 기본값 · 한도 닿음 · 저장", async () => {
  expect((await call("getNameLookupSettings", {})).result).toEqual({ monthlyBudgetUsd: 15, reached: false });

  await db().doc("config/name_lookup").set({ monthlyBudgetUsd: 1, usdPer1000: 5 }); // 200번
  await db().doc(`name_search_usage/${month()}`).set({ queries: 200, usd: 1 });
  expect((await call("getNameLookupSettings", {})).result).toEqual({ monthlyBudgetUsd: 1, reached: true });

  expect((await call("saveNameLookupSettings", { monthlyBudgetUsd: 20 })).result).toEqual({ monthlyBudgetUsd: 20, reached: false });
  const cfg = (await db().doc("config/name_lookup").get()).data()!;
  expect(cfg).toMatchObject({ monthlyBudgetUsd: 20, usdPer1000: 5, updatedBy: ADMIN_UID });
});

test("② 범위 밖 · 관리자 아님은 거절", async () => {
  for (const v of [0, 1001, "abc"]) {
    const b = await call("saveNameLookupSettings", { monthlyBudgetUsd: v });
    expect(b.error?.status).toBe("INVALID_ARGUMENT");
    expect(b.error?.details?.code).toBe("bad-number");
  }
  for (const fn of ["getNameLookupSettings", "saveNameLookupSettings"]) {
    expect((await call(fn, { monthlyBudgetUsd: 999 }, "someone")).error?.status).toBe("PERMISSION_DENIED");
  }
  expect((await db().doc("config/name_lookup").get()).exists).toBe(false);
});
