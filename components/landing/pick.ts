/**
 * 랜딩 페이지 [참가하기] 공통 동작 (LANDING-1 §4-4) — 1번 · 2번 장면이 함께 쓴다.
 *
 *   pickMode "arena"  → 그 대회의 매치 무대 `/arena/{tournamentId}` (원장 D-129 — 랜딩 페이지만 D-71의 예외)
 *   pickMode "scroll" → 런칭 전 커튼 때문에 무대에 못 들어간다 — 같은 화면의 신청 박스로 부드럽게 내려간다
 */
import type { MouseEvent } from "react";
import { track } from "@/lib/analytics";
import type { LandingMatch } from "@/lib/landing/matches";
import type { PickMode } from "@/lib/landing/phase";
import type { LandingVariant } from "@/lib/landing/variant";

export interface PickTarget {
  variant: LandingVariant;
  pickMode: PickMode;
  /** pickMode 가 "scroll" 일 때 내려갈 박스의 id. 박스가 없으면 null. */
  anchor: string | null;
}

export function pickHref(target: PickTarget, m: LandingMatch): string {
  return target.pickMode === "arena" ? `/arena/${m.tournamentId}` : `#${target.anchor ?? ""}`;
}

export function onPick(e: MouseEvent<HTMLAnchorElement>, target: PickTarget, m: LandingMatch): void {
  void track("landing_pick", { variant: target.variant, order: m.order, tournament_id: m.tournamentId });
  if (target.pickMode !== "scroll" || !target.anchor) return;
  const box = document.getElementById(target.anchor);
  if (!box) return;
  e.preventDefault();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
}
