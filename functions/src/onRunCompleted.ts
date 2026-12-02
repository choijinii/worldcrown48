/**
 * onRunCompleted — 라커룸 완주 수 (LOCKER-1 PR B · 대표 결정 2026-12-01).
 *
 * roundProgress/{판 id} 가 complete false → true 로 바뀔 때(크라운 카드 트리거와 같은 순간) 한 트랜잭션에서:
 *   users/{uid}/completedRunLog/{판 id} 표지가 없으면 만들고 · users/{uid}.completedRuns +1 ·
 *   문턱(100 · 1,000)을 처음 넘으면 badges.{id}.earnedAt.
 * 트리거는 두 번 올 수 있다 → 표지가 있으면 아무것도 하지 않는다. 크라운 카드 그리기 성공과 상관없이 센다.
 * 익명 계정(옮겨지지 않은 게스트 판)은 세지 않는다 — users 문서도 만들지 않는다(원장 D-41).
 * 로그인 뒤 linkSessionVote 가 구글 uid 로 다시 완주시킨 판은 이 트리거가 그 uid 로 센다.
 */
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "./admin";
import { isAnonymousAccount, shouldCountCompletion, type RoundProgressLike } from "./core/runCountCore";
import { countRunInTx } from "./core/runCountStore";

export const onRunCompleted = onDocumentUpdated("roundProgress/{progressId}", async (event) => {
  const before = event.data?.before.data() as RoundProgressLike | undefined;
  const after = event.data?.after.data() as RoundProgressLike | undefined;
  if (!shouldCountCompletion(before, after)) return;
  const uid = after!.userId as string;
  const progressId = event.params.progressId;

  const account = await adminAuth.getUser(uid).catch(() => null);
  if (isAnonymousAccount(account)) return;

  const counted = await countRunInTx(adminDb, uid, progressId, after!.tournamentId as string, FieldValue);
  if (counted) logger.info("onRunCompleted: counted", { progressId });
});
