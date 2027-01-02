/**
 * onNewsCheck — 기사를 저장하면 서버가 생성 뒤 검사(빨강)와 노랑 검사(NEWS-3 결정 Q · 한국어 판만 · AI — NEWS-10)를 다시 돌려 적는다
 * (NEWS-2 · 결정 J · 대표 2026-11-27).
 *
 * 관리자는 뉴스데스크에서 제목 · 부제 · 본문을 브라우저로 바로 저장한다(saveArticleFields). 그 길이 어디든 이 트리거가 뒤따른다.
 * 글이 검사한 글(checkedText)과 같으면 아무것도 쓰지 않는다 — 조회 수 칸 저장 · 이 트리거 자신의 쓰기는 그냥 지나간다.
 * 발행된 기사는 상태를 건드리지 않는다(내리지 않음) — 경고만 적는다. 외신 초안(cron_press) · 백지 초안도 처음 만들어질 때 여기서 검사된다.
 * 사이에 더 새 저장이 끼면(문서 시각이 다르면) 쓰지 않는다 — 그 저장의 트리거가 다시 검사한다.
 */
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { logger } from "firebase-functions";
import { adminDb } from "./admin";
import { recheckPatch } from "./core/newsCheckState";
import { missingBodyPhotoIds } from "./core/bodyPhotoLookup";
import { runProofCheck } from "./core/newsProofCore";
import { newsDraftAiOff } from "./core/newsAiSwitch";
import { articlePersonEntries, loadCrownLocked } from "./newsShared";
import { proofDeps } from "./newsProof";

export const onNewsCheck = onDocumentWritten({ document: "news/{slug}", secrets: ["ANTHROPIC_API_KEY"] }, async (event) => {
  const after = event.data?.after;
  if (!after?.exists) return;
  const data = after.data() as Record<string, unknown>;
  const apiKey = newsDraftAiOff(process.env) ? undefined : process.env.ANTHROPIC_API_KEY;
  // NEWS-10(원장 D-168) — 저장 때는 번역하지 않는다(그림 · 요약 띠 글자 번역도 — 번역은 [발행] 때 publishNewsArticle 이 한 번).
  // 빨강(코드 검사) — 글이 검사한 글과 다를 때만.
  // NEWS-11 — 본문 폴더 사진 가운데 내린 것(기록 없음)은 빨강 rule "photo".
  // NEWS-10 — 발행 전(초안 · 내린 기사)은 한국어 판만 본다: 옛 번역이 [발행]을 잠그지 않게(번역은 발행 때 새로 하고 그때 세 판을 본다).
  const patch = recheckPatch({ ...data, slug: event.params.slug }, await missingBodyPhotoIds(data.body), { koOnly: data.status !== "published", crownLocked: await loadCrownLocked(), personEntries: await articlePersonEntries(data) });
  // 노랑(NEWS-3 결정 Q · AI) — 한국어 판이 바뀌었을 때만(NEWS-10) · 하루 상한 · 시험 서버(AI 꺼짐)에서는 노랑 없이 지나감.
  let proof = null;
  try {
    proof = await runProofCheck(data, proofDeps(apiKey));
  } catch (err) {
    logger.error("onNewsCheck: proof failed", { slug: event.params.slug, message: (err as Error)?.message });
  }
  if (!patch && !proof) return;
  try {
    await adminDb.doc(`news/${event.params.slug}`).update({ ...(patch ?? {}), ...(proof ?? {}) }, { lastUpdateTime: after.updateTime });
    logger.info("onNewsCheck: rechecked", {
      slug: event.params.slug,
      warnings: patch?.checkWarnings.length,
      blocked: patch?.checkBlocked,
      proofOpen: proof?.proofItems.filter((i) => i.state === "open").length,
      proofStatus: proof?.proofStatus,
    });
  } catch (err) {
    // 더 새 저장이 끼었거나(precondition) 문서가 지워짐 — 그쪽 트리거가 맡는다.
    logger.warn("onNewsCheck: skipped write", { slug: event.params.slug, message: (err as Error)?.message });
  }
});
