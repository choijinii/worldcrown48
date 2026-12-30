import type { Metadata } from "next";
import { landingMetadata, langFromSearchParams } from "@/lib/landing/slogan";
import LandingPage, { type LandingSearchParams } from "@/components/landing/LandingPage";

/**
 * `/` — 랜딩 페이지 (LANDING-1 · 대표 결정 2026-12-04~06: 런칭 뒤 첫 화면은 피치가 아니라 랜딩 페이지, 기한 없이).
 *
 * 런칭 전에는 커튼(middleware)이 방문자를 `/launch` 로 보내고, 그곳도 같은 랜딩 페이지를 그린다.
 * 대회 목록 피치는 `/pitch` 로 옮겼다. 구성은 <LandingPage> — 이 파일은 얇은 길목이다.
 * 탭 제목 · 소개 글 = 사이트 구호(SLOGAN-1 · lib/landing/slogan.ts).
 */
// SLOGAN-1 (쪽지 D-185) — 탭 제목 · 미리보기는 사이트 구호로 시작한다. 언어는 주소의 ?lang= (없으면 영어).
export function generateMetadata({ searchParams }: { searchParams: LandingSearchParams }): Metadata {
  return landingMetadata(langFromSearchParams(searchParams), "https://worldcrown48.com");
}

export default function Home({ searchParams }: { searchParams: LandingSearchParams }) {
  return <LandingPage searchParams={searchParams} />;
}
