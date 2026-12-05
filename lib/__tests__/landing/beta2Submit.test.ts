/**
 * beta2Submit — 2차 베타 박스 ↔ 등록 함수(registerBeta2) (LANDING-1 §4-8).
 *
 * 사전 등록과 같은 넘기는 값 · 같은 결과 해석을 쓴다. 다른 것은 부르는 함수 이름 하나.
 * firebase/functions 는 브라우저 SDK 라 여기서는 가짜로 바꿔, "어느 함수를 무슨 값으로 불렀는지"와
 * 실패를 어떻게 옮기는지만 본다.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: Array<{ name: string; payload: unknown }> = [];
let reply: () => Promise<{ data: unknown }> = async () => ({ data: { status: "registered" } });

vi.mock("firebase/functions", () => ({
  httpsCallable: (_fns: unknown, name: string) => (payload: unknown) => {
    calls.push({ name, payload });
    return reply();
  },
}));
vi.mock("@/lib/firebase", () => ({ getFunctionsInstance: () => ({}) }));

import { REGISTER_BETA2_FN, callRegisterBeta2 } from "@/lib/landing/beta2Submit";
import { waitlistPayload } from "@/lib/launch/waitlistSubmit";

beforeEach(() => {
  calls.length = 0;
  reply = async () => ({ data: { status: "registered" } });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("callRegisterBeta2", () => {
  it("registerBeta2 를 사전 등록과 같은 모양의 값으로 부른다", async () => {
    const payload = waitlistPayload(" Fan@Example.com ", { source: "email" }, "es");
    expect(await callRegisterBeta2(payload)).toBe("success");
    expect(REGISTER_BETA2_FN).toBe("registerBeta2");
    expect(calls).toEqual([{ name: "registerBeta2", payload: { email: "fan@example.com", utm: { source: "email" }, lang: "es" } }]);
  });

  it("이미 신청한 메일 → duplicate", async () => {
    reply = async () => ({ data: { status: "duplicate" } });
    expect(await callRegisterBeta2(waitlistPayload("a@b.co", null, "ko"))).toBe("duplicate");
  });

  it("너무 잦음 → rateLimited · 그 밖의 실패 → invalid (성공으로 속이지 않는다)", async () => {
    reply = async () => Promise.reject({ code: "functions/resource-exhausted" });
    expect(await callRegisterBeta2(waitlistPayload("a@b.co", null, "ko"))).toBe("rateLimited");
    reply = async () => Promise.reject(new Error("network"));
    expect(await callRegisterBeta2(waitlistPayload("a@b.co", null, "ko"))).toBe("invalid");
    reply = async () => ({ data: null });
    expect(await callRegisterBeta2(waitlistPayload("a@b.co", null, "ko"))).toBe("invalid");
  });
});
