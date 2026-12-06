import type { Metadata } from "next";
import LandingPage, { type LandingSearchParams } from "@/components/landing/LandingPage";

/**
 * `/` — 랜딩 페이지 (LANDING-1 · 대표 결정 2026-12-04~06: 런칭 뒤 첫 화면은 피치가 아니라 랜딩 페이지, 기한 없이).
 *
 * 런칭 전에는 커튼(middleware)이 방문자를 `/launch` 로 보내고, 그곳도 같은 랜딩 페이지를 그린다.
 * 대회 목록 피치는 `/pitch` 로 옮겼다. 구성은 <LandingPage> — 이 파일은 얇은 길목이다.
 * 페이지 소개 글은 옛 첫 화면(/launch)의 것을 그대로 쓴다(새 대외 문구를 짓지 않는다).
 */
export const metadata: Metadata = {
  title: "WorldCrown48 — Who Rules the World?",
  description:
    "WorldCrown48 — the global fan arena. A WorldCrown48 tournament is open. Pick who you love. Crown your Champion.",
};

export default function Home({ searchParams }: { searchParams: LandingSearchParams }) {
  return <LandingPage searchParams={searchParams} />;
}
