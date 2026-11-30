/**
 * LOCKER-1 PR A — [다른 계정으로 로그인]만 구글 계정 고르는 창을 띄운다(지시서 §4-11 ②).
 * 다른 로그인 버튼은 지금처럼(계정 하나면 바로 들어감).
 */
import { describe, expect, it } from "vitest";
import { googleCustomParams } from "@/lib/authStore";

describe("googleCustomParams", () => {
  it("selectAccount 면 prompt=select_account", () => {
    expect(googleCustomParams({ selectAccount: true })).toEqual({ prompt: "select_account" });
  });
  it("기본은 빈 값(지금 로그인 그대로)", () => {
    expect(googleCustomParams()).toEqual({});
    expect(googleCustomParams({ selectAccount: false })).toEqual({});
  });
});
