/**
 * PITCH-2 PR A · 추가 지시 ① — WORLD PRESS 열은 loadWorldPress 하나로만 읽는다.
 * PRESS-1 PR 3 부터 발행된 외신 기사를 읽는다(고르는 규칙 시험 = lib/__tests__/pitch.worldPress.test.ts) — 읽지 못하면 빈 목록.
 * TIOZ.AI 띠는 상수로 켠다(TIOZ-BAND-ON · 대표 2026-11-24 — 글자만 · 링크는 소개 페이지 뒤).
 */
import { describe, expect, it } from "vitest";
import { loadWorldPress, WORLD_PRESS_MEDIA_NAME } from "@/lib/pitch/worldPress";
import { TIOZ_BAND_ENABLED } from "@/lib/pitch/tiozBand";

describe("loadWorldPress", () => {
  it.each([null, "KPOP", "CREATOR"])("탭 %s → 읽지 못하면(여기는 Firestore 없음) 오류 없이 빈 목록", async (cat) => {
    await expect(loadWorldPress(cat)).resolves.toEqual([]);
  });
  it("매체 이름 = TIOZ(대표 11/18 · 3언어 공통)", () => {
    expect(WORLD_PRESS_MEDIA_NAME).toBe("TIOZ");
  });
});

describe("TIOZ.AI 띠", () => {
  it("켜짐(상수 · 환경변수 아님 · 대표 2026-11-24)", () => {
    expect(TIOZ_BAND_ENABLED).toBe(true);
  });
});
