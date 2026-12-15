/**
 * LANDING-1 §4-3 · LANDING-PERF-1 — 대표 매치 5개(고정) 설정. 다음 토너먼트 때 이 설정과 그림만 바꾸면 된다.
 * 추가 지시 2(2026-12-14): 베스티 커버 대회가 첫 장면 · 기존 4개가 그 뒤.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LANDING_MATCHES, LANDING_MATCH_MAX } from "@/lib/landing/matches";
import { cycleS } from "@/lib/landing/risingGeometry";

const ROOT = path.resolve(__dirname, "../../..");
const BESTIE = "tuINHUkLVJOrQQCTXzmW";

describe("LANDING_MATCHES", () => {
  it("5개 · 순서 1~5 · 많아야 5개", () => {
    expect(LANDING_MATCHES.map((m) => m.order)).toEqual([1, 2, 3, 4, 5]);
    expect(LANDING_MATCH_MAX).toBe(5);
    expect(LANDING_MATCHES.length).toBe(LANDING_MATCH_MAX);
  });

  it("첫 장면 = 베스티 커버 대회 · 그 뒤 전설 무대 → 4·5세대 → 남자 아티스트 → 댄스 크루", () => {
    expect(LANDING_MATCHES.map((m) => m.tournamentId)).toEqual([
      BESTIE,
      "XxMGGw1EXxMyh5wXW25N",
      "XF9qSbsbpxibPjye3Tf8",
      "OvXFybCuEUxXQZQCls9G",
      "ELDhvFlYtUtt4KQwlKhr",
    ]);
  });

  it("대회 ID 는 20자이고 서로 다르다", () => {
    const ids = LANDING_MATCHES.map((m) => m.tournamentId);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(new Set(ids).size).toBe(5);
  });

  it("제목은 세 언어 모두 채워져 있다", () => {
    for (const m of LANDING_MATCHES) {
      for (const lang of ["ko", "en", "es"] as const) {
        expect(m.title[lang].trim().length, `${m.order} ${lang}`).toBeGreaterThan(0);
      }
    }
  });

  it("한국어 제목 — 1번은 대회 문서 제목 그대로, 2~5번은 대표 승인본(지시서 §4-3) 글자 그대로", () => {
    expect(LANDING_MATCHES.map((m) => m.title.ko)).toEqual([
      "13년 만의 역주행! 베스티 '연애의 조건' 커버 댄스 최강전 48",
      "K-pop의 전설이 될 최고의 무대를 연출한 팀은 누구?",
      "4·5세대 아이돌 중 올 한 해 최고의 퍼포먼스를 보여준 아티스트는 누구일까?",
      "2026년 가장 많은 사랑받은 남자 아티스트에게 크라운을!",
      "올 한 해 가장 빛난 K-pop 댄스 크루는 누구일까?",
    ]);
  });

  it("베스티 커버 영어 · 스페인어 제목 = 대표가 고친 글자(대표 2026-12-15 · 대회 문서 titleI18n 과 다름)", () => {
    expect(LANDING_MATCHES[0].title.en).toBe("A Comeback After 13 Years! BESTIE 'Love Options' Cover Dance Championship 48");
    expect(LANDING_MATCHES[0].title.es).toBe("¡Regreso tras 13 años! Campeonato de Cover Dance 'Love Options' de BESTIE 48");
    expect(LANDING_MATCHES[0].title.ko).toBe("13년 만의 역주행! 베스티 '연애의 조건' 커버 댄스 최강전 48");
  });

  it("그림 폴더 — 1번 m5 · 2~5번 m1~m4 · 그림 5장이 모두 public/ 에 있다", () => {
    const dirs = LANDING_MATCHES.map((m) => /^\/landing\/(m\d)\//.exec(m.art.fA)?.[1]);
    expect(dirs).toEqual(["m5", "m1", "m2", "m3", "m4"]);
    LANDING_MATCHES.forEach((m, i) => {
      const srcs = Object.values(m.art).filter((v): v is string => typeof v === "string");
      expect(srcs).toHaveLength(5);
      for (const src of srcs) {
        expect(src.startsWith(`/landing/${dirs[i]}/`), src).toBe(true);
        expect(existsSync(path.join(ROOT, "public", src)), src).toBe(true);
      }
    });
  });

  it("그림 자리 값은 시안 재료 geo.json 과 같다(5번 재료 = 베스티)", () => {
    const geo = Object.fromEntries(LANDING_MATCHES.flatMap((m) => [[`${m.order}A`, m.geo.A], [`${m.order}B`, m.geo.B]]));
    expect(geo).toEqual({
      "1A": { w: 880, l: -80, t: -260 },
      "1B": { w: 880, l: -80, t: -260 },
      "2A": { w: 948, l: -97, t: -210 },
      "2B": { w: 894, l: -92, t: -167 },
      "3A": { w: 720, l: 0, t: -94 },
      "3B": { w: 720, l: 0, t: -110 },
      "4A": { w: 877, l: 0, t: -139 },
      "4B": { w: 765, l: -42, t: -116 },
      "5A": { w: 848, l: -63, t: -212 },
      "5B": { w: 890, l: -94, t: -210 },
    });
  });

  it("배경 빛은 색 토큰 — 베스티는 새 토큰 --landing-glow-5(사이버 블루) · 토큰이 globals.css 에 있다", () => {
    expect(LANDING_MATCHES.map((m) => m.glow)).toEqual([
      "var(--landing-glow-5)",
      "var(--landing-glow-1)",
      "var(--landing-glow-2)",
      "var(--landing-glow-3)",
      "var(--landing-glow-4)",
    ]);
    const css = readFileSync(path.join(ROOT, "app/globals.css"), "utf8");
    for (const m of LANDING_MATCHES) expect(css).toContain(`${/^var\((--landing-glow-[1-5])\)$/.exec(m.glow)?.[1]}:`);
    expect(css).toMatch(/--landing-glow-4: #[0-9A-F]{6};\n\s*--landing-glow-5: #062A74;/);
  });

  it("그림 5벌 모두 가림막을 쓰는 그림이다(baked 꺼짐)", () => {
    for (const m of LANDING_MATCHES) expect(m.art.baked ?? false).toBe(false);
  });

  it("한 바퀴 = 5 × 8초 = 40초", () => {
    expect(cycleS(LANDING_MATCHES.length)).toBe(40);
  });
});
