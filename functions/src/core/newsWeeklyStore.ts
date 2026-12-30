/**
 * newsWeeklyStore — 주간 차트 초안이 읽는 Firestore 자리 셋 (WEEKLY-1). 판단은 core/newsWeeklyPick · core/newsDraftRunners.
 * db 를 받아서 만든다 — 에뮬레이터 통합 시험(tests/rules/news-weekly.store.test.ts)이 같은 코드를 돌린다.
 */
import type { Firestore } from "firebase-admin/firestore";
import type { WeeklyDeps } from "./newsDraftRunners";

export function makeWeeklyStore(db: Firestore): Pick<WeeklyDeps, "loadActiveTournaments" | "loadRankingCaches" | "loadWeeklyArticles"> {
  const all = async (q: FirebaseFirestore.Query) => (await q.get()).docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
  return {
    loadActiveTournaments: () => all(db.collection("tournaments").where("status", "==", "active")),
    loadRankingCaches: () => all(db.collection("ranking_cache")),
    loadWeeklyArticles: async () =>
      (await db.collection("news").where("origin", "==", "cron_weekly").select("tournamentId").get()).docs.map((d) => {
        const tid = d.get("tournamentId") as unknown;
        // 문서 이름 = slug(writeNewsDraft).
        return { slug: d.id, ...(typeof tid === "string" && tid ? { tournamentId: tid } : {}) };
      }),
  };
}
