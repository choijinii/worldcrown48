/**
 * GET /api/categories/live — 공개(live) 카테고리 id 목록 (CELEB-1A · 대표 2026-12-27).
 *
 * 서랍(☰)이 열릴 때 받아 CELEB 줄을 보일지 정한다. 계산 · 캐시 시간 = lib/taxonomy/liveCategories.
 * 읽기는 비로그인 공개 읽기(규칙이 허락한 categories). 새 저장 칸 · 규칙 변경 없음.
 * 읽기에 실패하면 503 + 빈 목록 — 캐시하지 않는다(실패가 캐시 시간 동안 굳지 않게).
 */
import { NextResponse } from "next/server";
import { liveCategoriesCacheControl, liveCategoryIds } from "@/lib/taxonomy/liveCategories";
import { readCategories } from "@/lib/taxonomy/loadCategories";

export const dynamic = "force-dynamic";

/** Firestore 가 응답하지 않을 때 서랍 요청을 붙잡고 있지 않도록 하는 한도. */
const READ_TIMEOUT_MS = 5000;

export async function GET(): Promise<NextResponse> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const cats = await Promise.race([
      readCategories(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), READ_TIMEOUT_MS);
      }),
    ]);
    return NextResponse.json({ live: liveCategoryIds(cats) }, { headers: { "Cache-Control": liveCategoriesCacheControl() } });
  } catch {
    return NextResponse.json({ live: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    if (timer) clearTimeout(timer);
  }
}
