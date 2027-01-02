/**
 * LANDING-1 §4-3 · LANDING-PERF-1 — 대표 매치 5개(고정) 설정. 다음 토너먼트 때 이 설정과 그림만 바꾸면 된다.
 * LANDING-ARREST-1(2027-01-02): '체포하겠어' 커버가 첫 장면 · 라이징 스타 2번 · 베스티 커버 3번 · 마감된 대회 중 판수가 가장 적은 전설 무대를 뺐다.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LANDING_MATCHES, LANDING_MATCH_MAX } from "@/lib/landing/matches";
import { cycleS } from "@/lib/landing/risingGeometry";

const ROOT = path.resolve(__dirname, "../../..");
const ARREST = "TKxEtZwkEEkGGOAxXgzs";
const RISING_STAR = "wnOUAYRlSph66q9ihguH";
const BESTIE = "tuINHUkLVJOrQQCTXzmW";
/** 뺀 대회 — 남자 아티스트(LANDING-RS-1) · 전설 무대(LANDING-ARREST-1). */
const REMOVED = ["OvXFybCuEUxXQZQCls9G", "XxMGGw1EXxMyh5wXW25N"];

/** 그림 파일의 [너비, 높이] — JPEG(SOF) · WebP(VP8X) 머리만 읽는다. */
function imageSize(file: string): [number, number] {
  const b = readFileSync(file);
  if (b.toString("latin1", 0, 4) === "RIFF") {
    expect(b.toString("latin1", 12, 16), file).toBe("VP8X"); // 투명 바탕이 있는 webp
    return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  }
  let i = 2;
  while (i < b.length) {
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`크기를 못 읽음: ${file}`);
}

describe("LANDING_MATCHES", () => {
  it("5개 · 순서 1~5 · 많아야 5개", () => {
    expect(LANDING_MATCHES.map((m) => m.order)).toEqual([1, 2, 3, 4, 5]);
    expect(LANDING_MATCH_MAX).toBe(5);
    expect(LANDING_MATCHES.length).toBe(LANDING_MATCH_MAX);
  });

  it("첫 장면 = '체포하겠어' 커버 · 그 뒤 라이징 스타 → 베스티 커버 → 4·5세대 → 댄스 크루", () => {
    expect(LANDING_MATCHES.map((m) => m.tournamentId)).toEqual([
      ARREST,
      RISING_STAR,
      BESTIE,
      "XF9qSbsbpxibPjye3Tf8",
      "ELDhvFlYtUtt4KQwlKhr",
    ]);
  });

  it("뺀 대회(남자 아티스트 · 전설 무대)는 목록에 없다 · 그림 폴더 m3 · m1 은 지우지 않는다", () => {
    for (const id of REMOVED) expect(LANDING_MATCHES.map((m) => m.tournamentId)).not.toContain(id);
    for (const dir of ["m1", "m3"]) expect(existsSync(path.join(ROOT, `public/landing/${dir}/s.jpg`))).toBe(true);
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

  it("한국어 제목 — 1~3번은 대회 문서 제목 그대로, 4 · 5번은 대표 승인본(지시서 §4-3) 글자 그대로", () => {
    expect(LANDING_MATCHES.map((m) => m.title.ko)).toEqual([
      "아일릿 '체포하겠어' 커버 댄스 최강전 48",
      "2027년이 가장 기대되는 K-pop 라이징 스타는 누구일까?",
      "13년 만의 역주행! 베스티 '연애의 조건' 커버 댄스 최강전 48",
      "4·5세대 아이돌 중 올 한 해 최고의 퍼포먼스를 보여준 아티스트는 누구일까?",
      "올 한 해 가장 빛난 K-pop 댄스 크루는 누구일까?",
    ]);
  });

  it("'체포하겠어' 커버 영어 · 스페인어 제목 = 대회 문서 titleI18n 그대로(2027-01-02 읽음)", () => {
    expect(LANDING_MATCHES[0].title.en).toBe("ILLIT 'You're Under Arrest' Cover Dance Championship 48");
    expect(LANDING_MATCHES[0].title.es).toBe("ILLIT 'You're Under Arrest' - Torneo de Covers de Baile 48");
  });

  it("라이징 스타 영어 · 스페인어 제목 = 대회 문서 titleI18n 그대로(2026-12-30 읽음)", () => {
    expect(LANDING_MATCHES[1].title.en).toBe("Who is the K-pop Rising Star You're Most Excited About in 2027?");
    expect(LANDING_MATCHES[1].title.es).toBe("¿Quién es la K-pop Rising Star más esperada en 2027?");
  });

  it("베스티 커버 영어 · 스페인어 제목 = 대표가 고친 글자(대표 2026-12-15 · 대회 문서 titleI18n 과 다름)", () => {
    expect(LANDING_MATCHES[2].title.en).toBe("A Comeback After 13 Years! BESTIE 'Love Options' Cover Dance Championship 48");
    expect(LANDING_MATCHES[2].title.es).toBe("¡Regreso tras 13 años! Campeonato de Cover Dance 'Love Options' de BESTIE 48");
    expect(LANDING_MATCHES[2].title.ko).toBe("13년 만의 역주행! 베스티 '연애의 조건' 커버 댄스 최강전 48");
  });

  it("그림 폴더 — m7 · m6 · m5 · m2 · m4 · 그림 5장이 모두 public/ 에 있다", () => {
    const dirs = LANDING_MATCHES.map((m) => /^\/landing\/(m\d)\//.exec(m.art.fA)?.[1]);
    expect(dirs).toEqual(["m7", "m6", "m5", "m2", "m4"]);
    LANDING_MATCHES.forEach((m, i) => {
      const srcs = Object.values(m.art).filter((v): v is string => typeof v === "string");
      expect(srcs).toHaveLength(5);
      for (const src of srcs) {
        expect(src.startsWith(`/landing/${dirs[i]}/`), src).toBe(true);
        expect(existsSync(path.join(ROOT, "public", src)), src).toBe(true);
      }
    });
  });

  it.each([["'체포하겠어' 커버", 0], ["라이징 스타", 1]] as const)("%s 그림 크기 — 엔트리 · 배경 880×690 · 스크린 960×540", (_name, i) => {
    const { fA, fB, bA, bB, s } = LANDING_MATCHES[i].art;
    for (const src of [fA, fB, bA, bB]) expect(imageSize(path.join(ROOT, "public", src)), src).toEqual([880, 690]);
    expect(imageSize(path.join(ROOT, "public", s))).toEqual([960, 540]);
  });

  it("그림 자리 값은 시안 재료 geo.json 과 같다('체포하겠어' · 라이징 스타 · 베스티는 같은 값)", () => {
    const geo = Object.fromEntries(LANDING_MATCHES.flatMap((m) => [[`${m.order}A`, m.geo.A], [`${m.order}B`, m.geo.B]]));
    expect(geo).toEqual({
      "1A": { w: 880, l: -80, t: -260 },
      "1B": { w: 880, l: -80, t: -260 },
      "2A": { w: 880, l: -80, t: -260 },
      "2B": { w: 880, l: -80, t: -260 },
      "3A": { w: 880, l: -80, t: -260 },
      "3B": { w: 880, l: -80, t: -260 },
      "4A": { w: 720, l: 0, t: -94 },
      "4B": { w: 720, l: 0, t: -110 },
      "5A": { w: 848, l: -63, t: -212 },
      "5B": { w: 890, l: -94, t: -210 },
    });
  });

  it("배경 빛은 색 토큰 — '체포하겠어' 커버는 새 토큰 --landing-glow-7(터쿼이즈 · 대표 2027-01-02) · 토큰이 globals.css 에 있다", () => {
    expect(LANDING_MATCHES.map((m) => m.glow)).toEqual([
      "var(--landing-glow-7)",
      "var(--landing-glow-6)",
      "var(--landing-glow-5)",
      "var(--landing-glow-2)",
      "var(--landing-glow-4)",
    ]);
    const css = readFileSync(path.join(ROOT, "app/globals.css"), "utf8");
    for (const m of LANDING_MATCHES) expect(css).toContain(`${/^var\((--landing-glow-[1-7])\)$/.exec(m.glow)?.[1]}:`);
    expect(css).toMatch(/--landing-glow-4: #[0-9A-F]{6};\n\s*--landing-glow-5: #062A74;.*\n\s*--landing-glow-6: #9E0B2C;.*\n\s*--landing-glow-7: #[0-9A-F]{6};/);
  });

  it("그림 5벌 모두 가림막을 쓰는 그림이다(baked 꺼짐)", () => {
    for (const m of LANDING_MATCHES) expect(m.art.baked ?? false).toBe(false);
  });

  it("한 바퀴 = 5 × 8초 = 40초", () => {
    expect(cycleS(LANDING_MATCHES.length)).toBe(40);
  });
});
