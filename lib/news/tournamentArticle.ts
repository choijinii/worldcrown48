/**
 * ENTER-FIX-1 §2-B (대표 2026-12-27) — 완주 화면 [Newsroom] 이 갈 곳.
 *
 * 이 대회를 다룬 **발행된 기사 중 가장 최근 것** → `/news/{slug}`. 그 기사에 지금 언어 판(제목)이 없거나,
 * 기사가 없거나, 읽기가 실패하면 뉴스룸 홈 `/news`. 버튼은 언제나 눌린다 — 읽기 전에도 `/news` 다.
 *
 * 읽기는 `status == published && tournamentId == X` 같음 조건 둘뿐이라 새 복합 색인이 필요 없다(정렬은 여기서).
 * 규칙(`match /news/{slug}`)은 발행된 기사만 읽게 하므로 조건에 status 가 반드시 들어가야 한다.
 */
import { collection, getDocs, query, where } from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import { toArticleRecord } from "./articleRecord";

export const NEWSROOM_HOME = "/news";

type Lang = "ko" | "en" | "es";

export interface TournamentArticleRow {
  slug: string;
  publishedAtMs: number | null;
  title: Record<Lang, string>;
}

export function latestArticleHref(rows: TournamentArticleRow[], lang: Lang): string {
  if (rows.length === 0) return NEWSROOM_HOME;
  const latest = [...rows].sort((a, b) => (b.publishedAtMs ?? -1) - (a.publishedAtMs ?? -1))[0];
  if (!latest.title[lang]?.trim()) return NEWSROOM_HOME;
  return `/news/${encodeURIComponent(latest.slug)}`;
}

/** 이 대회의 발행된 기사 목록 — 실패하면 빈 목록(버튼은 뉴스룸 홈으로). */
export async function fetchTournamentArticles(tournamentId: string): Promise<TournamentArticleRow[]> {
  try {
    const snap = await getDocs(
      query(
        collection(getDb(), "news"),
        where("status", "==", "published"),
        where("tournamentId", "==", tournamentId),
      ),
    );
    return snap.docs.map((d) => {
      const a = toArticleRecord(d.id, d.data());
      // 주소 /news/{slug} 는 문서 id 로 읽는다(getArticleBySlug) — 칸이 아니라 id 를 쓴다.
      return { slug: d.id, publishedAtMs: a.publishedAtMs, title: a.title };
    });
  } catch {
    return [];
  }
}
