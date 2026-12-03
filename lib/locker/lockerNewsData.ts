/**
 * lockerNewsData — 라커룸 3칸 뉴스가 읽는 공개 데이터(LOCKER-1 PR C · 브라우저).
 *
 * 아레나 홈(lib/arenaHome/arenaHomeData)과 같은 쿼리 두 개: 공개 기사 최신 60(기존 색인 news status+publishedAt)
 * + 진행 중 대회(status active · 공개 읽기) → 대회 id → 카테고리 지도. 외신 기사는 기사에 적힌 category.
 * 고르기는 순수 함수 pickLockerNews. 읽기 실패면 빈 목록(칸은 "뉴스 없음").
 */
import { collection, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import { toMs } from "@/lib/news/articleRecord";
import type { LocalizedBlocks, LocalizedText } from "@/lib/news/articleDoc";
import type { LockerArticle } from "./lockerNews";

const ARTICLE_LIMIT = 60;

function heroThumb(body: unknown): string | null {
  const b = (body ?? {}) as Partial<LocalizedBlocks>;
  for (const l of ["ko", "en", "es"] as const) {
    const hero = b[l]?.find((x) => x.type === "hero");
    if (hero && hero.type === "hero" && hero.imageUrl) return hero.imageUrl;
  }
  return null;
}

export async function loadLockerNews(): Promise<{ articles: LockerArticle[]; categoryOf: Record<string, string> }> {
  const db = getDb();
  const [nSnap, tSnap] = await Promise.all([
    getDocs(query(collection(db, "news"), where("status", "==", "published"), orderBy("publishedAt", "desc"), limit(ARTICLE_LIMIT))).catch(() => null),
    getDocs(query(collection(db, "tournaments"), where("status", "==", "active"))).catch(() => null),
  ]);
  const categoryOf: Record<string, string> = {};
  for (const d of tSnap?.docs ?? []) {
    const c = (d.data() as { category?: unknown }).category;
    if (typeof c === "string" && c) categoryOf[d.id] = c;
  }
  const articles: LockerArticle[] = (nSnap?.docs ?? []).map((d) => {
    const x = d.data() as Record<string, unknown>;
    const title = (x.title ?? {}) as Partial<LocalizedText>;
    return {
      slug: typeof x.slug === "string" && x.slug ? x.slug : d.id,
      title: { ko: title.ko ?? "", en: title.en ?? "", es: title.es ?? "" },
      publishedAtMs: toMs(x.publishedAt),
      tournamentId: typeof x.tournamentId === "string" && x.tournamentId ? x.tournamentId : null,
      thumb: heroThumb(x.body),
      category: typeof x.category === "string" && x.category ? x.category : null,
    };
  });
  return { articles, categoryOf };
}
