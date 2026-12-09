/**
 * WORLD PRESS 열(홈 NEWS ROOM 셋째 열)의 자료 — 이 함수 하나로만 읽는다 (PITCH-2 추가 지시 ① · D-79 후보 바뀜).
 *
 * 셋째 열 = 뉴스 AI TIO 가 여러 매체 보도를 재료로 직접 쓴 **우리 기사**(매체 이름 자리 = "TIOZ").
 * PRESS-1 PR 3(지시서 3-11 · 결정 D) — 발행된 외신 종합 기사(`origin: cron_press`) 최신 3장 · 분야 탭으로 거름
 * (전체 탭 = 모든 분야) · 카드 그림 = 기사 사진(작은 사본 먼저). 카드에는 안내 글 · 사진 표기를 붙이지 않는다.
 * 외신 기사는 LATEST · HOT 에는 나오지 않는다(lib/pitch/home.ts — PR 2a).
 * 다른 곳에서 이 열의 자료를 직접 읽지 않는다. 뉴스 모음 업체(TheNewsAPI 등) 연결은 만들지 않는다(대표 11/18).
 *
 * 색인: `news` (status ↑ · origin ↑ · publishedAt ↓) — firestore.indexes.json.
 */
import { collection, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import { toMs } from "@/lib/news/articleRecord";
import { isPressArticle, sameCategory } from "@/lib/news/articleCrumb";
import type { LocalizedText } from "@/lib/news/articleDoc";
import type { HomeArticle } from "./home";

/** 카드의 매체 이름 자리 글자 — 대표가 정한 매체 이름(11/18 21:10) · 3언어 공통. 새 화면 문구가 아니다. */
export const WORLD_PRESS_MEDIA_NAME = "TIOZ";

/** 한 열의 카드 수. */
export const WORLD_PRESS_LIMIT = 3;
/** 탭으로 거른 뒤에도 3장이 남도록 넉넉히 읽는다(분야 둘 · 하루 한 건씩). */
const READ_LIMIT = 30;

const text = (v: unknown): LocalizedText => {
  const x = (v ?? {}) as Partial<LocalizedText>;
  return { ko: x.ko ?? "", en: x.en ?? "", es: x.es ?? "" };
};
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** 읽어 온 기사(최신 먼저)에서 이 열에 놓을 카드를 고른다 — 순수. `cat` = 분야 탭의 카테고리 id(없으면 전체). */
export function selectWorldPress(rows: readonly { id: string; data: Record<string, unknown> }[], cat: string | null): HomeArticle[] {
  const out: HomeArticle[] = [];
  for (const { id, data: x } of rows) {
    if (x.status !== "published" || !isPressArticle({ origin: str(x.origin) })) continue;
    const category = str(x.category);
    if (cat && !sameCategory(category, cat)) continue;
    const photo = (x.photo ?? null) as { url?: unknown; thumbUrl?: unknown } | null;
    out.push({
      slug: str(x.slug) ?? id,
      title: text(x.title),
      subhead: text(x.subhead),
      publishedAtMs: toMs(x.publishedAt),
      tournamentId: null,
      thumb: str(photo?.thumbUrl) ?? str(photo?.url),
      category,
      isPress: true,
    });
    if (out.length === WORLD_PRESS_LIMIT) break;
  }
  return out;
}

export async function loadWorldPress(cat: string | null): Promise<HomeArticle[]> {
  try {
    const snap = await getDocs(
      query(
        collection(getDb(), "news"),
        where("status", "==", "published"),
        where("origin", "==", "cron_press"),
        orderBy("publishedAt", "desc"),
        limit(READ_LIMIT),
      ),
    );
    return selectWorldPress(
      snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> })),
      cat,
    );
  } catch {
    // 읽지 못하면 열은 "기사 없음" 모양(홈 전체를 실패로 만들지 않는다).
    return [];
  }
}
