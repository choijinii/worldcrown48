/**
 * LANDING-1 §4-3 — 대표 매치 4개 설정. 다음 토너먼트 때 이 설정과 그림만 바꾸면 된다.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LANDING_MATCHES, LANDING_MATCH_MAX, landingMatchesFor } from "@/lib/landing/matches";

const ROOT = path.resolve(__dirname, "../../..");

describe("LANDING_MATCHES", () => {
  it("4개 · 순서 1~4", () => {
    expect(LANDING_MATCHES.map((m) => m.order)).toEqual([1, 2, 3, 4]);
  });

  it("대회 ID 는 비어 있지 않고 서로 다르다", () => {
    const ids = LANDING_MATCHES.map((m) => m.tournamentId);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(new Set(ids).size).toBe(4);
  });

  it("제목은 세 언어 모두 채워져 있다", () => {
    for (const m of LANDING_MATCHES) {
      for (const lang of ["ko", "en", "es"] as const) {
        expect(m.title[lang].trim().length, `${m.order} ${lang}`).toBeGreaterThan(0);
      }
    }
  });

  it("한국어 제목은 대표 승인본(지시서 §4-3) 글자 그대로", () => {
    expect(LANDING_MATCHES.map((m) => m.title.ko)).toEqual([
      "K-pop의 전설이 될 최고의 무대를 연출한 팀은 누구?",
      "4·5세대 아이돌 중 올 한 해 최고의 퍼포먼스를 보여준 아티스트는 누구일까?",
      "2026년 가장 많은 사랑받은 남자 아티스트에게 크라운을!",
      "올 한 해 가장 빛난 K-pop 댄스 크루는 누구일까?",
    ]);
  });

  it("그림 5장이 모두 public/ 에 있다", () => {
    for (const m of LANDING_MATCHES) {
      for (const src of Object.values(m.art).filter((v): v is string => typeof v === "string")) {
        expect(src.startsWith(`/landing/m${m.order}/`), src).toBe(true);
        expect(existsSync(path.join(ROOT, "public", src)), src).toBe(true);
      }
    }
  });

  it("그림 자리 값은 시안 재료 geo.json 과 같다", () => {
    const geo = Object.fromEntries(LANDING_MATCHES.flatMap((m) => [[`${m.order}A`, m.geo.A], [`${m.order}B`, m.geo.B]]));
    expect(geo).toEqual({
      "1A": { w: 948, l: -97, t: -210 },
      "1B": { w: 894, l: -92, t: -167 },
      "2A": { w: 720, l: 0, t: -94 },
      "2B": { w: 720, l: 0, t: -110 },
      "3A": { w: 877, l: 0, t: -139 },
      "3B": { w: 765, l: -42, t: -116 },
      "4A": { w: 848, l: -63, t: -212 },
      "4B": { w: 890, l: -94, t: -210 },
    });
  });

  it("배경 빛은 색 토큰이고, 그 토큰이 globals.css 에 있다", () => {
    const css = readFileSync(path.join(ROOT, "app/globals.css"), "utf8");
    for (const m of LANDING_MATCHES) {
      const name = /^var\((--landing-glow-[1-4])\)$/.exec(m.glow)?.[1];
      expect(name, m.glow).toBeTruthy();
      expect(css).toContain(`${name}:`);
    }
  });
});

describe("대표 매치 5개 고정 자리(LANDING-PERF-1)", () => {
  it("많아야 5개 · 지금 데이터는 4개 그대로(5번째는 그림이 오면 넣는다)", () => {
    expect(LANDING_MATCH_MAX).toBe(5);
    expect(LANDING_MATCHES.length).toBeLessThanOrEqual(LANDING_MATCH_MAX);
    expect(LANDING_MATCHES.length).toBe(4);
  });

  it("지금 그림 4벌은 가림막을 쓰는 그림이다(가림막 없이 같은 모양이 되는 그림 표시 baked 는 꺼져 있다)", () => {
    for (const m of LANDING_MATCHES) expect(m.art.baked ?? false).toBe(false);
  });

  it("시험용 가짜 5번째 — LANDING_TEST_FIFTH=1 일 때만 1번 매치를 복사해 5번째로 붙인다", () => {
    expect(landingMatchesFor({})).toBe(LANDING_MATCHES);
    expect(landingMatchesFor({ LANDING_TEST_FIFTH: "0" })).toBe(LANDING_MATCHES);
    const five = landingMatchesFor({ LANDING_TEST_FIFTH: "1" });
    expect(five.map((m) => m.order)).toEqual([1, 2, 3, 4, 5]);
    expect(five[4].art).toEqual(LANDING_MATCHES[0].art);
    expect(five[4].tournamentId).toBe(LANDING_MATCHES[0].tournamentId);
  });
});
