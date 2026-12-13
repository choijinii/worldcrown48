/**
 * GET /api/news/sections — 발행 기사가 있는 뉴스 분류 목록 (DRAWER-FIX-1 · 대표 2026-12-12 · 원장 D-151).
 *
 * 서랍(☰)이 열릴 때 이 작은 목록을 받아 분류 줄을 링크로 켠다. 계산 · 캐시 시간 = lib/news/liveSections.
 * 읽기는 사이트맵과 같다(비로그인 · 규칙이 허락한 발행 기사만). 새 저장 칸 · 규칙 변경 없음.
 * 읽기에 실패하면 503 + 빈 목록 — 캐시하지 않는다(실패가 캐시 시간 동안 굳지 않게). 서랍은 흐린 줄로 둔다.
 */
import { NextResponse } from "next/server";
import { liveSectionsCacheControl, liveSectionsFrom } from "@/lib/news/liveSections";
import { readPublishedArticles } from "@/lib/seo/sitemapData";

export const dynamic = "force-dynamic";

/** Firestore 가 응답하지 않을 때 서랍 요청을 붙잡고 있지 않도록 하는 한도. */
const READ_TIMEOUT_MS = 5000;

export async function GET(): Promise<NextResponse> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const articles = await Promise.race([
      readPublishedArticles(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), READ_TIMEOUT_MS);
      }),
    ]);
    return NextResponse.json(
      { sections: liveSectionsFrom(articles) },
      { headers: { "Cache-Control": liveSectionsCacheControl() } },
    );
  } catch {
    return NextResponse.json({ sections: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    if (timer) clearTimeout(timer);
  }
}
