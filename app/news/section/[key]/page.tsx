/**
 * /news/section/[key] — 뉴스 분류 목록 (NEWS-4 PR 3 · 원장 D-134 · D-136 · 캔버스 ③).
 * 분류 키는 7개뿐(`NEWS_SECTIONS`) — 모르는 키는 404. 기사가 없는 분류는 화면이 안내 한 줄을 보인다.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionList } from "@/components/news/newsroom/SectionList";
import { MESSAGES } from "@/lib/i18n/messages";
import { isNewsSection } from "@/lib/news/newsSection";

export function generateMetadata({ params }: { params: { key: string } }): Metadata {
  if (!isNewsSection(params.key)) return { title: "Newsroom · WorldCrown48", robots: { index: false } };
  return { title: `${MESSAGES[`news.section.${params.key}`].en} · Newsroom · WorldCrown48` };
}

export default function NewsSectionPage({ params }: { params: { key: string } }): JSX.Element {
  if (!isNewsSection(params.key)) notFound();
  return <SectionList section={params.key} />;
}
