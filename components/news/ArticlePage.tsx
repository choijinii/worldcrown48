"use client";

/**
 * 기사 페이지 `/news/[slug]` 의 겉 틀 (NEWS-4 PR 3 · 원장 D-136 · 캔버스 ②).
 * 공통 머리(지금 분류 = 금색 밑줄) → [왼쪽] 기사 카드(ArticleView) · [오른쪽] 공통 칸 + 세로 배너 → 인기 토너먼트.
 * 분야 탭은 뉴스룸 홈의 그 분야(`/news?cat=`)로 간다.
 */
import type { ArticleRecord } from "@/lib/news/articleRecord";
import { sectionOf } from "@/lib/news/newsSection";
import { newsroomHref } from "@/lib/news/newsroom";
import { ArticleView } from "./ArticleView";
import { NewsShell, useAreaOf } from "./newsroom/NewsShell";
import { useNewsroomData } from "./newsroom/useNewsroomData";

export function ArticlePage({ article }: { article: ArticleRecord }): JSX.Element {
  const data = useNewsroomData();
  const areaOf = useAreaOf(data);
  return (
    <NewsShell
      testId="news-article"
      data={data}
      section={sectionOf(article)}
      cat={null}
      areaHref={(cat, lang) => newsroomHref({ cat, q: "", lang })}
    >
      <ArticleView article={article} area={areaOf(article)} />
    </NewsShell>
  );
}
