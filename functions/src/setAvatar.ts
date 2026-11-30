/**
 * setAvatar — 라커룸 프로필 사진 (LOCKER-1 PR A · 지시서 §4-2).
 *
 *   { action: "set" }    → 올린 원본 `users/{uid}/avatar-upload` 를 정사각 256×256 JPEG 로 줄여
 *                          `users/{uid}/avatar.jpg` 에 두고 원본을 지운다 · users/{uid}.avatarPath 기록
 *                          → { ok: true } | { ok: false, reason: "not-image" | "no-upload" }
 *   { action: "remove" } → 원본 · 줄인 사진을 지우고 avatarPath 를 비운다 → { ok: true }
 *
 * 구글 로그인(익명 아님) 본인만. avatarPath · avatarUpdatedAt 은 규칙상 서버 전용 칸이라 브라우저가
 * 남의 사진 경로를 적을 수 없다. 실패 이유는 오류가 아니라 값으로 돌려준다(화면이 이전 사진을 그대로 둔다).
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, adminStorage } from "./admin";
import { ALLOWED_ORIGINS } from "./cors";
import { AvatarError, avatarPaths, parseSetAvatarRequest, squareAvatarJpeg } from "./core/avatarCore";

export type SetAvatarResult = { ok: true } | { ok: false; reason: "not-image" | "no-upload" };

export const setAvatar = onCall(
  { cors: ALLOWED_ORIGINS, timeoutSeconds: 30, memory: "512MiB" },
  async (req): Promise<SetAvatarResult> => {
    const auth = req.auth;
    if (!auth || auth.token.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Sign in with Google first.");
    }
    const input = parseSetAvatarRequest(req.data);
    if (!input) throw new HttpsError("invalid-argument", "action must be set or remove.");

    const uid = auth.uid;
    const paths = avatarPaths(uid);
    const bucket = adminStorage.bucket();
    const userRef = adminDb.collection("users").doc(uid);

    if (input.action === "remove") {
      await Promise.all([
        bucket.file(paths.upload).delete({ ignoreNotFound: true }),
        bucket.file(paths.avatar).delete({ ignoreNotFound: true }),
      ]);
      await userRef.set(
        { uid, avatarPath: FieldValue.delete(), avatarUpdatedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      return { ok: true };
    }

    const upload = bucket.file(paths.upload);
    const [exists] = await upload.exists();
    if (!exists) return { ok: false, reason: "no-upload" };

    try {
      const [bytes] = await upload.download();
      const jpeg = await squareAvatarJpeg(bytes);
      await bucket.file(paths.avatar).save(jpeg, {
        resumable: false,
        metadata: { contentType: "image/jpeg", cacheControl: "private,max-age=0" },
      });
      await userRef.set(
        { uid, avatarPath: paths.avatar, avatarUpdatedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      return { ok: true };
    } catch (err) {
      if (err instanceof AvatarError) return { ok: false, reason: err.code };
      logger.error("setAvatar failed", { message: (err as Error).message });
      throw new HttpsError("internal", "Could not save the photo.");
    } finally {
      await upload.delete({ ignoreNotFound: true });
    }
  },
);
