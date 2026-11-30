/**
 * 로그인 뒤 프로필 알약 색 — LOCKER-1 시안 2p(2026-11-29 · 지시서 §3)가 원장 D-76 의 연한 노랑 알약을 바꿨다.
 *
 * 정해진 모양: 알약 바탕 = 회색(--color-profile-pill · #E6EAF0) · 이름 = 진한 남색(--color-profile-name · #241754) ·
 * 사진 없으면 원 = --color-profile-dot(#D4DCE3) + 첫 글자(진한 남색). 메뉴바(UserAvatar)와 라커룸 프로필이 같은 부품
 * (components/locker/ProfilePill)을 쓴다. 대비 4.5 이상(바탕 · 원 둘 다).
 * 잡으려는 사고(2026-11-04): 메뉴바 위에서 이름이 읽히지 않는 색 조합.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");
const read = (p: string) => readFileSync(path.join(ROOT, p), "utf8");

/** 토큰 값 — var(--다른토큰) 이면 따라간다. */
function tokenHex(css: string, name: string): string {
  const m = css.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`token ${name} not found`);
  const v = m[1].trim();
  const ref = v.match(/^var\((--[a-z0-9-]+)\)$/);
  return ref ? tokenHex(css, ref[1]) : v;
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("프로필 알약 = 회색 바탕 + 진한 남색 이름(시안 2p)", () => {
  const css = read("app/globals.css");
  const pill = read("components/locker/profilePill.module.css");

  it("토큰 값이 시안과 같다", () => {
    expect(tokenHex(css, "--color-profile-pill").toUpperCase()).toBe("#E6EAF0");
    expect(tokenHex(css, "--color-profile-dot").toUpperCase()).toBe("#D4DCE3");
    expect(tokenHex(css, "--color-profile-name").toUpperCase()).toBe("#241754");
  });

  it("알약 부품이 토큰을 쓴다(바탕 · 원 · 이름)", () => {
    expect(pill).toMatch(/background:\s*var\(--color-profile-pill\)/);
    expect(pill).toMatch(/background:\s*var\(--color-profile-dot\)/);
    expect(pill).toMatch(/color:\s*var\(--color-profile-name\)/);
  });

  it("메뉴바 알약(UserAvatar)이 같은 부품을 쓴다 — 노랑 알약은 없다", () => {
    const src = read("components/auth/UserAvatar.tsx");
    expect(src).toMatch(/<ProfilePill[^>]*size="nav"/);
    expect(src).not.toMatch(/--color-aura/);
  });

  it("이름 글자 대비 4.5 이상(바탕 · 원 둘 다)", () => {
    const name = tokenHex(css, "--color-profile-name");
    expect(contrast(tokenHex(css, "--color-profile-pill"), name)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokenHex(css, "--color-profile-dot"), name)).toBeGreaterThanOrEqual(4.5);
  });
});
