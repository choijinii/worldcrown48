/**
 * SLOGAN-1 (쪽지 D-185 · 대표 확정 2026-12-29 · 2027-03-29 까지 고정) — 구호 · 탭 제목 · 미리보기 글을
 * 글자 단위로 고정한다. 흔들리면 승인받지 않은 글자가 나간 것이다.
 */
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/lib/i18n/messages";
import {
  SLOGAN,
  TAB_TITLE,
  META_DESCRIPTION,
  landingMetadata,
  langFromSearchParams,
} from "@/lib/landing/slogan";

const LANGS = ["ko", "en", "es"] as const;

describe("구호 글자 — 대표 확정본 그대로", () => {
  it("구호", () => {
    expect(SLOGAN).toEqual({
      ko: "최애를 고르는 아레나! 월드크라운48!",
      en: "Pick your fave! WorldCrown48!",
      es: "¡Elige tu favorito! ¡WorldCrown48!",
    });
  });

  it("랜딩 큰 제목(MESSAGES landing.intro.tagline) = 구호", () => {
    expect(MESSAGES["landing.intro.tagline"]).toEqual(SLOGAN);
  });

  it("탭 제목 = 구호 그대로(SLOGAN-1b · 대표 2026-12-30 — 앞뒤를 바꾸지 않는다)", () => {
    expect(TAB_TITLE).toEqual({
      ko: "최애를 고르는 아레나! 월드크라운48!",
      en: "Pick your fave! WorldCrown48!",
      es: "¡Elige tu favorito! ¡WorldCrown48!",
    });
  });

  it("미리보기 글(대표 승인 2026-12-29)", () => {
    expect(META_DESCRIPTION).toEqual({
      ko: "최애를 고르는 아레나! 월드크라운48! 전 세계 팬과 함께 엔트리 48개 가운데 하나를 골라 Champion에게 왕관을 씌우세요.",
      en: "Pick your fave! WorldCrown48! The global fan arena — crown your Champion.",
      es: "¡Elige tu favorito! ¡WorldCrown48! La arena global de fans: corona a tu Champion.",
    });
  });

  it.each(LANGS)("미리보기 글은 구호로 시작한다 (%s)", (lang) => {
    expect(META_DESCRIPTION[lang].startsWith(SLOGAN[lang])).toBe(true);
  });
});

describe("landingMetadata — 탭 제목 · meta · og · twitter", () => {
  it.each(LANGS)("%s", (lang) => {
    const m = landingMetadata(lang, "https://worldcrown48.com/");
    expect(m.title).toBe(TAB_TITLE[lang]);
    expect(m.description).toBe(META_DESCRIPTION[lang]);
    expect(m.openGraph?.description).toBe(META_DESCRIPTION[lang]);
    expect(m.twitter?.description).toBe(META_DESCRIPTION[lang]);
  });

  // SLOGAN-1b (대표 2026-12-30) — og:title · twitter:title 도 언어별 구호. 옛 한국어 제목이 세 언어에 다 나갔었다.
  it.each([
    ["ko", "최애를 고르는 아레나! 월드크라운48!"],
    ["en", "Pick your fave! WorldCrown48!"],
    ["es", "¡Elige tu favorito! ¡WorldCrown48!"],
  ] as const)("og:title · twitter:title = 구호 (%s)", (lang, want) => {
    const m = landingMetadata(lang, "https://worldcrown48.com/");
    expect((m.openGraph as Record<string, unknown>).title).toBe(want);
    expect((m.twitter as Record<string, unknown>).title).toBe(want);
    expect(JSON.stringify(m)).not.toContain("전 세계 팬들의 선택이 모이는 곳");
  });

  it("og 의 다른 칸(주소 · 그림 · 사이트 이름)은 그대로", () => {
    const m = landingMetadata("en", "https://worldcrown48.com/launch");
    const og = m.openGraph as Record<string, unknown>;
    expect(og.url).toBe("https://worldcrown48.com/launch");
    expect(og.siteName).toBe("WorldCrown48");
    expect(og.images).toEqual([{ url: "/og.jpg", width: 1200, height: 630 }]);
    expect((m.twitter as Record<string, unknown>).card).toBe("summary_large_image");
  });
});

describe("langFromSearchParams — ?lang= 만 본다, 없으면 영어", () => {
  it.each([
    [{ lang: "ko" }, "ko"],
    [{ lang: "en" }, "en"],
    [{ lang: "es" }, "es"],
    [{}, "en"],
    [undefined, "en"],
    [{ lang: "fr" }, "en"],
    [{ lang: ["es", "ko"] }, "es"],
  ] as const)("%j → %s", (sp, want) => {
    expect(langFromSearchParams(sp as never)).toBe(want);
  });
});
