/**
 * UserAvatar — signed-in Navbar slot.
 *
 * Renders the avatar trigger + owns the dropdown and the delete-account
 * modal flags. Lives where SignInButton used to live; Navbar swaps between
 * the two based on auth state.
 *
 * Visual contract (LOCKER-1 시안 2p — 원장 D-76 의 연한 노랑 알약을 바꿈):
 *   - 프로필 알약 높이 36(휴대폰 30) · 사진 원 높이 그대로 + 이름(components/locker/ProfilePill).
 *   - 알약 바탕 --color-profile-pill · 이름 --color-profile-name · 사진 없으면 원 --color-profile-dot
 *     + 첫 글자(값은 app/globals.css). 로그인 전 "로그인" 알약은 진한 노랑 그대로.
 *   - 이름 = 라커룸 표시 이름 → 구글 이름 → 이메일(lib/locker/profile pillView).
 *   - displayName label is truncated to 24 chars with a CSS ellipsis.
 */

"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { User } from "firebase/auth";
import { UserDropdown } from "./UserDropdown";
import { DeleteAccountModal } from "./DeleteAccountModal";
import { ProfilePill } from "@/components/locker/ProfilePill";
import { pillView } from "@/lib/locker/profile";
import { useMyProfile } from "@/lib/locker/useMyProfile";

interface UserAvatarProps {
  user: User;
}

const DISPLAY_NAME_MAX = 24;

export function UserAvatar({ user }: UserAvatarProps): JSX.Element {
  const { lang } = useI18n();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { profile, avatarUrl } = useMyProfile();

  const view = pillView({ user, profile, avatarUrl, lang });
  const rawName = view.name;
  const display =
    rawName.length > DISPLAY_NAME_MAX
      ? rawName.slice(0, DISPLAY_NAME_MAX - 1) + "…"
      : rawName;

  return (
    <div className="user-avatar" style={{ position: "relative" }}>
      <button
        type="button"
        data-testid="user-avatar"
        onClick={() => setDropdownOpen((o) => !o)}
        aria-expanded={dropdownOpen}
        aria-haspopup="menu"
        aria-label={`Open user menu for ${rawName}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          padding: 0,
          border: 0,
          borderRadius: 999,
          background: "transparent",
          cursor: "pointer",
          maxWidth: 240,
        }}
      >
        <ProfilePill name={display} photo={view.photo} initial={view.initial} size="nav" />
      </button>

      {dropdownOpen ? (
        <UserDropdown
          user={user}
          onClose={() => setDropdownOpen(false)}
          onRequestDelete={() => setDeleteOpen(true)}
        />
      ) : null}

      <DeleteAccountModal
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
