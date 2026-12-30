/**
 * SLOGAN-1 (쪽지 D-185 · 대표 확정 2026-12-29 · 2027-03-29 까지 고정) — 사이트 구호 한 곳.
 *
 * 구호 = 월크48 소개 한 줄. 랜딩 큰 제목(MESSAGES `landing.intro.tagline`) · 탭 제목 · 검색 · 공유 미리보기 글
 * (meta description · og:description · twitter:description)이 여기 글자를 쓴다. 글자는 대표 승인 없이 바꾸지 않는다.
 *
 * 언어: 랜딩 화면의 언어는 브라우저에서 정해진다(lib/i18n.tsx). 서버가 만드는 탭 제목 · 미리보기는 주소의
 * `?lang=` 만 볼 수 있다 → 없으면 영어.
 */
import type { Metadata } from "next";
import type { Lang } from "@/lib/cookieConsent";

type ByLang = Readonly<Record<Lang, string>>;

export const SLOGAN: ByLang = {
  ko: "최애를 고르는 아레나! 월드크라운48!",
  en: "Pick your fave! WorldCrown48!",
  es: "¡Elige tu favorito! ¡WorldCrown48!",
};

/** 탭 제목 = 구호 그대로(SLOGAN-1b · 대표 2026-12-30 — 이름을 앞으로 빼지 않는다). */
export const TAB_TITLE: ByLang = SLOGAN;

/** 검색 · 공유 미리보기 글 — meta · og · twitter 세 곳에 같은 글(대표 승인 2026-12-29). */
export const META_DESCRIPTION: ByLang = {
  ko: "최애를 고르는 아레나! 월드크라운48! 전 세계 팬과 함께 엔트리 48개 가운데 하나를 골라 Champion에게 왕관을 씌우세요.",
  en: "Pick your fave! WorldCrown48! The global fan arena — crown your Champion.",
  es: "¡Elige tu favorito! ¡WorldCrown48! La arena global de fans: corona a tu Champion.",
};

export function langFromSearchParams(
  searchParams?: Record<string, string | string[] | undefined>,
): Lang {
  const raw = searchParams?.lang;
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v === "ko" || v === "es" || v === "en" ? v : "en";
}

/**
 * 랜딩 페이지(`/` · `/launch`)의 탭 제목 · 미리보기. 제목 세 곳(탭 · og · twitter) = 구호(SLOGAN-1b).
 * og 의 다른 칸(그림 · 사이트 이름)은 예전 그대로다 —
 * 페이지 메타는 레이아웃의 openGraph 를 통째로 덮으므로 여기서 다 적는다.
 */
export function landingMetadata(lang: Lang, url: string): Metadata {
  return {
    title: TAB_TITLE[lang],
    description: META_DESCRIPTION[lang],
    openGraph: {
      title: SLOGAN[lang],
      description: META_DESCRIPTION[lang],
      url,
      siteName: "WorldCrown48",
      type: "website",
      images: [{ url: "/og.jpg", width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: SLOGAN[lang],
      description: META_DESCRIPTION[lang],
    },
  };
}
