/**
 * joinBeta2 — 로그인한 계정의 메일로 2차 베타 신청을 확인 · 저장하는 콜러블 (BETA-GATE-3 · 2026-12-10 대표).
 *
 *   request.data:  { mode?: "check" | "join", utm?, lang? }   — 메일은 받지 않는다(로그인 토큰의 메일을 쓴다)
 *   returns:       mode "check" → { status: "applied" | "none" }           (아무것도 쓰지 않는다)
 *                  mode "join"  → { status: "registered" | "duplicate" }   (registerBeta2 와 같은 저장 + 통과 명단)
 *   errors:        unauthenticated     로그인 없음 · 익명 계정 · 확인된 메일 없음
 *                  resource-exhausted  같은 계정에서 너무 잦음
 *
 * [설문 참여하기]를 누른 분이 베타 신청을 했는지 화면이 알 길은 이 함수뿐이다 — 브라우저는 신청 명단을 읽지 못한다(firestore.rules).
 * 메일을 로그에 남기지 않는다.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { createUidRateLimiter } from "./core/uidRateLimit";
import {
  Beta2AuthError,
  beta2AccountEmail,
  isBeta2Applicant,
  joinBeta2Core,
  type Beta2Auth,
} from "./core/beta2Core";

/** 화면이 설문 단추를 그릴 때마다 한 번 확인한다 — 여러 화면을 오가도 넉넉한 값. */
const limiter = createUidRateLimiter(30, 60_000);

export type JoinBeta2Result = { status: "applied" | "none" | "registered" | "duplicate" };

export const joinBeta2 = onCall(
  {
    cors: ALLOWED_ORIGINS,
    // 콜러블은 공개 호출이어야 한다(hashIp 403 사고) — 확인은 아래 request.auth.
    invoker: "public",
    timeoutSeconds: 20,
  },
  async (req): Promise<JoinBeta2Result> => {
    const auth = req.auth as Beta2Auth | undefined;
    const data = (req.data ?? {}) as Record<string, unknown>;
    try {
      const email = beta2AccountEmail(auth);
      if (!limiter.check(auth!.uid, Date.now())) throw new HttpsError("resource-exhausted", "rate-limited");
      if (data.mode !== "join") {
        return { status: (await isBeta2Applicant(adminDb, email)) ? "applied" : "none" };
      }
      return await joinBeta2Core(adminDb, auth, data, {
        serverTime: () => FieldValue.serverTimestamp(),
        arrayUnion: (...values) => FieldValue.arrayUnion(...values),
        onAllowlistError: (err) =>
          logger.error("joinBeta2: allowlist add failed", { message: (err as Error)?.message }),
      });
    } catch (err) {
      if (err instanceof HttpsError) throw err;
      if (err instanceof Beta2AuthError) throw new HttpsError("unauthenticated", "sign-in-required");
      logger.error("joinBeta2: failed", { message: (err as Error)?.message });
      throw new HttpsError("internal", "save-failed");
    }
  },
);
