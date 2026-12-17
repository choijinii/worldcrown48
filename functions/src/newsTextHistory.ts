/**
 * onNewsTextHistory — 저장 기록 트리거 (NEWS-8 PR 2 ③ · 원장 D-162). 판단은 core/newsTextHistoryCore.
 *
 * news/{slug} 의 글(제목 · 부제 · 본문 세 언어)이 바뀌면 바뀌기 직전 글을 news/{slug}/textHistory/{자동 id} 에 남긴다
 * (편집기 [저장] · [템플릿 다시 적용] · [제안대로 고치기] 등 어느 길이든). 기사마다 최근 20번 · 기사가 지워지면 기록도 지운다.
 * 서버만 쓴다 · 관리자만 읽는다(firestore.rules). AI 를 부르지 않는다.
 */
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { logger } from "firebase-functions";
import { adminDb } from "./admin";
import { recordTextHistoryCore } from "./core/newsTextHistoryCore";
import { TEXT_HISTORY_SUB } from "./_news/textHistory";

const sub = (slug: string) => adminDb.collection("news").doc(slug).collection(TEXT_HISTORY_SUB);

export const onNewsTextHistory = onDocumentWritten({ document: "news/{slug}" }, async (event) => {
  const slug = event.params.slug;
  const before = event.data?.before?.exists ? (event.data.before.data() as Record<string, unknown>) : null;
  const after = event.data?.after?.exists ? (event.data.after.data() as Record<string, unknown>) : null;
  try {
    await recordTextHistoryCore(slug, before, after, {
      // 기록 시각 = 그 글이 바뀐 문서 쓰기 시각(updateTime). 트리거가 도는 시각은 차례가 뒤바뀔 수 있고,
      // event.time 은 에뮬레이터에서 초 단위라 같은 초의 저장끼리 차례가 섞인다(2026-12-15 실측).
      now: () => event.data?.after?.updateTime?.toMillis() ?? Date.now(),
      add: async (s, data) => {
        await sub(s).add(data);
      },
      listIdsNewestFirst: async (s) => (await sub(s).orderBy("savedAtMs", "desc").select().get()).docs.map((d) => d.id),
      remove: async (s, ids) => {
        const batch = adminDb.batch();
        for (const id of ids) batch.delete(sub(s).doc(id));
        await batch.commit();
      },
    });
  } catch (e) {
    logger.error(`onNewsTextHistory: ${slug} — record failed`, e);
  }
});
