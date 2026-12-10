/**
 * /news — 뉴스룸 홈 (NEWS-4 PR 2 · 원장 D-136 · 옛 ND-1 목록을 바꿈). 머리 정보만 서버에서 —
 * 화면은 <NewsroomHome> 클라이언트 부품이 공개 자료를 읽어 그린다.
 */
import type { Metadata } from "next";
import { NewsroomHome } from "@/components/news/newsroom/NewsroomHome";

export const metadata: Metadata = {
  title: "Newsroom · WorldCrown48",
  description:
    "WorldCrown48 뉴스룸 — 팬이 만드는 Tournament 소식. News, made by fans.",
};

export default function NewsIndexPage(): JSX.Element {
  return <NewsroomHome />;
}
