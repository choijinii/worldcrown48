/**
 * LANDING-1 — 런칭 전/뒤 · 2차 베타 마감 · [참가하기]가 가는 곳.
 */
import { describe, expect, it } from "vitest";
import {
  BETA2_CLOSE_AT_DEFAULT_MS,
  beta2CloseAtMs,
  isBeta2Open,
  landingPhase,
  pickMode,
  signupAnchor,
} from "@/lib/landing/phase";

const at = (iso: string) => Date.parse(iso);
const LAUNCH = at("2026-12-10T00:00:00+09:00");

describe("landingPhase — 런칭 시각(기존 curtainLaunchAtMs) 하나로 가른다", () => {
  it("기본값 12/10 0시 KST 바로 앞은 pre · 그 순간부터 post", () => {
    expect(landingPhase({}, LAUNCH - 1)).toBe("pre");
    expect(landingPhase({}, LAUNCH)).toBe("post");
  });

  it("LAUNCH_AT 으로 바꿀 수 있다", () => {
    expect(landingPhase({ LAUNCH_AT: "2026-01-01T00:00:00Z" }, at("2026-12-06T00:00:00Z"))).toBe("post");
    expect(landingPhase({ LAUNCH_AT: "2099-01-01T00:00:00Z" }, at("2026-12-20T00:00:00Z"))).toBe("pre");
  });

  it("LAUNCH_AT 을 못 읽으면 기본값", () => {
    expect(landingPhase({ LAUNCH_AT: "soon" }, LAUNCH - 1)).toBe("pre");
    expect(landingPhase({ LAUNCH_AT: "soon" }, LAUNCH)).toBe("post");
  });

  it("커튼 스위치와 상관없다", () => {
    expect(landingPhase({ LAUNCH_CURTAIN: "off" }, LAUNCH - 1)).toBe("pre");
  });
});

describe("2차 베타 마감 — BETA2_CLOSE_AT", () => {
  it("기본값 = 12/20(일) 23:59:59 KST", () => {
    expect(BETA2_CLOSE_AT_DEFAULT_MS).toBe(at("2026-12-20T23:59:59+09:00"));
    expect(beta2CloseAtMs({})).toBe(BETA2_CLOSE_AT_DEFAULT_MS);
  });

  it("마감 순간까지 열려 있고 그 뒤에 닫힌다", () => {
    expect(isBeta2Open({}, BETA2_CLOSE_AT_DEFAULT_MS)).toBe(true);
    expect(isBeta2Open({}, BETA2_CLOSE_AT_DEFAULT_MS + 1)).toBe(false);
  });

  it("환경 변수로 바꾼다 · 못 읽으면 기본값", () => {
    expect(isBeta2Open({ BETA2_CLOSE_AT: "2026-12-07T00:00:00+09:00" }, at("2026-12-08T00:00:00+09:00"))).toBe(false);
    expect(beta2CloseAtMs({ BETA2_CLOSE_AT: "later" })).toBe(BETA2_CLOSE_AT_DEFAULT_MS);
    expect(beta2CloseAtMs({ BETA2_CLOSE_AT: "" })).toBe(BETA2_CLOSE_AT_DEFAULT_MS);
  });
});

describe("pickMode — 매치 무대에 들어갈 수 있으면 arena · 커튼에 걸리면 scroll", () => {
  const base = { nowMs: LAUNCH - 1, previewCookie: undefined, betaPassValid: false, reviewPassValid: false };
  const on = { LAUNCH_CURTAIN: "on" };

  it("커튼 켜짐 · 쿠키 없음 → scroll", () => {
    expect(pickMode({ ...base, env: on })).toBe("scroll");
  });
  it("베타 통과 쿠키 → arena", () => {
    expect(pickMode({ ...base, env: on, betaPassValid: true })).toBe("arena");
  });
  it("미리 보기 쿠키 · 심사 쿠키 → arena", () => {
    expect(pickMode({ ...base, env: on, previewCookie: "1" })).toBe("arena");
    expect(pickMode({ ...base, env: on, reviewPassValid: true })).toBe("arena");
  });
  it("커튼 꺼짐 → arena", () => {
    expect(pickMode({ ...base, env: { LAUNCH_CURTAIN: "off" } })).toBe("arena");
    expect(pickMode({ ...base, env: {} })).toBe("arena");
  });
  it("런칭 뒤 → arena", () => {
    expect(pickMode({ ...base, env: on, nowMs: LAUNCH })).toBe("arena");
  });
});

describe("signupAnchor — 신청 박스 자리", () => {
  it("2차 베타가 열려 있으면 beta", () => {
    expect(signupAnchor("pre", true)).toBe("beta");
    expect(signupAnchor("post", true)).toBe("beta");
  });
  it("닫혔고 런칭 전이면 preregister", () => {
    expect(signupAnchor("pre", false)).toBe("preregister");
  });
  it("닫혔고 런칭 뒤면 없음", () => {
    expect(signupAnchor("post", false)).toBeNull();
  });
});
