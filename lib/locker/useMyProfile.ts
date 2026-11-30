"use client";

/**
 * useMyProfile — 로그인한 팬의 라커룸 프로필(users/{uid}) 구독 + 줄인 사진 주소 (LOCKER-1 PR A).
 * 메뉴바 알약과 라커룸이 같이 쓴다. 익명 · 로그인 안 함이면 아무것도 읽지 않는다(문서를 만들지도 않는다).
 */
import { useEffect, useState } from "react";
import { useAuthStore } from "@/lib/authStore";
import type { UserProfileDoc } from "@/lib/locker/profile";
import { avatarDownloadUrl, subscribeProfile } from "@/lib/locker/userProfileClient";

function stampKey(v: unknown): string {
  if (v && typeof v === "object" && "toMillis" in v && typeof (v as { toMillis: () => number }).toMillis === "function") {
    return String((v as { toMillis: () => number }).toMillis());
  }
  return v == null ? "" : String(v);
}

export function useMyProfile(): { profile: UserProfileDoc | null; avatarUrl: string | null; ready: boolean } {
  const user = useAuthStore((s) => s.user);
  const uid = user && !user.isAnonymous ? user.uid : null;
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [ready, setReady] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    setProfile(null);
    setReady(false);
    if (!uid) return;
    return subscribeProfile(
      uid,
      (p) => {
        setProfile(p);
        setReady(true);
      },
      () => setReady(true),
    );
  }, [uid]);

  const path = profile?.avatarPath;
  const stamp = stampKey(profile?.avatarUpdatedAt);
  useEffect(() => {
    let cancelled = false;
    if (!path) {
      setAvatarUrl(null);
      return;
    }
    void avatarDownloadUrl(path).then((url) => {
      if (!cancelled) setAvatarUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [path, stamp]);

  return { profile, avatarUrl, ready };
}
