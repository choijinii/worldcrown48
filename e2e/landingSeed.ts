/**
 * LANDING-DEADLINE-1 — 랜딩 대표 매치 5개의 대회를 에뮬레이터에 심는다(엔트리 48개씩 · 영상 대회).
 * 기본은 모두 진행 중(마감 7일 뒤). `closedOrders` 의 매치는 마감이 1시간 전, `hiddenOrders` 는 숨김(status hidden).
 */
import * as admin from "firebase-admin";
import { db, seedVideoTournament } from "./emulator/helpers";
import { LANDING_MATCHES } from "../lib/landing/matches";

export async function seedLandingTournaments(opts: { closedOrders?: number[]; hiddenOrders?: number[] } = {}): Promise<void> {
  for (const m of LANDING_MATCHES) {
    await seedVideoTournament(m.tournamentId);
    const patch: Record<string, unknown> = { title: m.title.ko, titleI18n: m.title, featured: false, e2e: true };
    if (opts.closedOrders?.includes(m.order)) patch.tournamentDeadline = admin.firestore.Timestamp.fromMillis(Date.now() - 3_600_000);
    if (opts.hiddenOrders?.includes(m.order)) patch.status = "hidden";
    await db().collection("tournaments").doc(m.tournamentId).update(patch);
  }
}
