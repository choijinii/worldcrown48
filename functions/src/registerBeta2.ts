/**
 * registerBeta2 — 2차 베타 신청 콜러블 (LANDING-1 §4-8 · 랜딩 페이지의 2차 베타 박스).
 *
 * registerWaitlist 와 같은 얇은 어댑터: 속도 제한 → registerBeta2Core(정규화 · 형식 · 중복 · 통과 명단에 더하기 — BETA-GATE-2).
 *
 *   request.data:  { email, utm?: {source,medium,campaign,content,term}, lang?: "ko"|"en"|"es" }
 *   returns:       { status: "registered" | "duplicate" }
 *   errors:        invalid-argument   메일 형식이 틀림
 *                  resource-exhausted 같은 IP 에서 너무 잦음
 *
 * **로그인 없이 부른다** — 랜딩 페이지를 열거나 신청하는 일로 익명 계정을 만들지 않는다(원장 D-41).
 * 남용 막기는 IP 로: hashIp 와 같은 소금(IP_HASH_SALT)으로 해시한 값을 키로 인스턴스 메모리 속도 제한을 건다
 * (사전등록과 같은 값 — 같은 연결당 1분 10번 · 원장 D-58). IP 원문 · 해시 어느 것도 저장하지 않는다.
 *
 * 주소를 로그에 남기지 않는다.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import * as crypto from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { createUidRateLimiter } from "./core/uidRateLimit";
import { registerBeta2Core } from "./core/beta2Core";
import {
  WAITLIST_RATE_LIMIT,
  WAITLIST_RATE_WINDOW_MS,
  WaitlistInputError,
  type RegisterResult,
} from "./core/waitlistCore";

const IP_HASH_SALT = defineSecret("IP_HASH_SALT");

const limiter = createUidRateLimiter(WAITLIST_RATE_LIMIT, WAITLIST_RATE_WINDOW_MS);

export const registerBeta2 = onCall(
  {
    secrets: [IP_HASH_SALT],
    cors: ALLOWED_ORIGINS,
    // 로그인 전 화면에서 부른다 — 공개 호출(hashIp 403 사고: 공개 권한이 빠지면 CORS 오류처럼 보인다).
    invoker: "public",
    timeoutSeconds: 20,
  },
  async (req): Promise<RegisterResult> => {
    const ip = req.rawRequest?.ip ?? "";
    if (ip) {
      const key = crypto.createHash("sha256").update(IP_HASH_SALT.value() ?? "").update(ip).digest("hex");
      if (!limiter.check(key, Date.now())) {
        throw new HttpsError("resource-exhausted", "rate-limited");
      }
    }

    try {
      return await registerBeta2Core(adminDb, (req.data ?? {}) as Record<string, unknown>, {
        serverTime: () => FieldValue.serverTimestamp(),
        // BETA-GATE-2 — 신청이 저장되면 통과 명단(config/betaAllowlist)에도 더한다. 실패해도 신청은 성공이다.
        arrayUnion: (...values) => FieldValue.arrayUnion(...values),
        onAllowlistError: (err) =>
          logger.error("registerBeta2: allowlist add failed", { message: (err as Error)?.message }),
      });
    } catch (err) {
      if (err instanceof WaitlistInputError) throw new HttpsError("invalid-argument", "invalid-email");
      logger.error("registerBeta2: save failed", { message: (err as Error)?.message });
      throw new HttpsError("internal", "save-failed");
    }
  },
);
