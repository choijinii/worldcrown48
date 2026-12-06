import type { Metadata } from "next";
import PitchPage from "@/components/pitch/PitchPage";

/**
 * `/pitch` — The Pitch (Domain 1), 대회 목록.
 *
 * LANDING-1 (대표 확정 2026-12-06): 첫 화면 `/` 가 랜딩 페이지가 되면서 피치를 이 주소로 옮겼다.
 * 화면 안쪽은 그대로 — <PitchPage> 를 그대로 그린다. 가는 길은 메뉴바의 The Pitch.
 */
export const metadata: Metadata = {
  title: "WorldCrown48 — Who Wears the Ultimate Crown?",
  description:
    "The Pitch — WorldCrown48's trending tournament feed. 48 contestants, one crown. Pick who you love and crown your Champion.",
  alternates: { canonical: "https://www.worldcrown48.com/pitch" },
  openGraph: {
    title: "전 세계 팬들의 선택이 모이는 곳",
    description: "A global fan arena where every pick counts toward crowning one Champion.",
    url: "https://www.worldcrown48.com/pitch",
    siteName: "WorldCrown48",
    type: "website",
    images: [{ url: "/og.jpg", width: 1200, height: 630 }],
  },
};

export default function Pitch() {
  return <PitchPage />;
}
