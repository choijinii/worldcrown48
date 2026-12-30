import type { Metadata } from "next";
import LandingPage, { type LandingSearchParams } from "@/components/landing/LandingPage";
import { landingMetadata, langFromSearchParams } from "@/lib/landing/slogan";

/**
 * `/launch` — 런칭 전 커튼이 방문자를 보내는 곳. `/` 와 같은 랜딩 페이지를 그린다 (LANDING-1).
 *
 * 런칭 전: 사전 등록 + 2차 베타 신청 박스 둘(사전 등록은 기존 registerWaitlist 그대로).
 * 런칭 뒤: `/` 와 같은 런칭 뒤판(2차 베타 박스 하나) — 대표 주소는 `/`(layout.tsx 의 canonical).
 * 옛 Launch Pad(A-0 — 왕관 히어로 · 그림 · 추천 대회 · SNS 링크 · 맨 아래 배너)는 이 랜딩 페이지로 바뀌었다.
 * 배너 자리는 두지 않는다(결정 B — 원장 D-21 의 예외).
 */
// SLOGAN-1 (쪽지 D-185) — 탭 제목 · 미리보기는 사이트 구호. 언어는 주소의 ?lang= (없으면 영어).
// 대표 주소(canonical)는 layout.tsx 가 `/` 로 알린다.
export function generateMetadata({ searchParams }: { searchParams: LandingSearchParams }): Metadata {
  return landingMetadata(langFromSearchParams(searchParams), "https://worldcrown48.com/launch");
}

export default function LaunchPage({ searchParams }: { searchParams: LandingSearchParams }) {
  return <LandingPage searchParams={searchParams} onLaunchPath />;
}
