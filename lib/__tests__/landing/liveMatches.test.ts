/**
 * LANDING-DEADLINE-1 유닛 — 랜딩 대표 매치에서 마감 지난 대회 · 공개 아닌 대회를 뺀다(대표 2026-12-27).
 *   마감 판정 = isDeadlinePassed(매치 무대와 같은 기준 · 정각은 아직 열림) · 공개 판정 = isPublicTournament.
 *   문서 없음 · 읽기 권한 없음 = 뺀다 · 그 밖의 실패 = 모른다 → 그대로(모르는 대회를 마감으로 오독하지 않는다).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { LANDING_MATCHES } from "@/lib/landing/matches";
import { loadLandingMatches, selectLiveMatches, type LandingDocState } from "@/lib/landing/liveMatches";

const NOW = Date.UTC(2026, 11, 27, 3, 0, 0);
const HOUR = 3_600_000;
const ids = LANDING_MATCHES.map((m) => m.tournamentId);

const ok = (id: string, over: Record<string, unknown> = {}): LandingDocState => ({
  kind: "ok",
  doc: { id, status: "active", deadlineMs: NOW + HOUR, ...over },
});
/** 5개 모두 진행 중 + 덮어쓰기. */
function states(over: Record<number, LandingDocState> = {}): Record<string, LandingDocState> {
  const out: Record<string, LandingDocState> = {};
  ids.forEach((id, i) => (out[id] = over[i] ?? ok(id)));
  return out;
}
const orders = (list: readonly { order: number }[]) => list.map((m) => m.order);

describe("selectLiveMatches — 판정", () => {
  it("모두 진행 중이면 5개 그대로 · 순서도 그대로", () => {
    expect(orders(selectLiveMatches(LANDING_MATCHES, states(), NOW, "production"))).toEqual([1, 2, 3, 4, 5]);
  });

  it("마감이 지난 대회는 빠진다", () => {
    const s = states({ 1: ok(ids[1], { deadlineMs: NOW - 1 }), 3: ok(ids[3], { deadlineMs: NOW - HOUR }) });
    expect(orders(selectLiveMatches(LANDING_MATCHES, s, NOW, "production"))).toEqual([1, 3, 5]);
  });

  it("마감 시각 정각은 아직 열려 있다(매치 무대와 같은 기준)", () => {
    const s = states({ 0: ok(ids[0], { deadlineMs: NOW }) });
    expect(orders(selectLiveMatches(LANDING_MATCHES, s, NOW, "production"))).toContain(1);
  });

  it("마감이 없는 대회는 빠지지 않는다", () => {
    const s = states({ 2: ok(ids[2], { deadlineMs: null }) });
    expect(orders(selectLiveMatches(LANDING_MATCHES, s, NOW, "production"))).toContain(3);
  });

  it("숨김 대회(status hidden)는 빠진다 — featured 라 읽혀도", () => {
    const s = states({ 4: ok(ids[4], { status: "hidden", featured: true }) });
    expect(orders(selectLiveMatches(LANDING_MATCHES, s, NOW, "production"))).toEqual([1, 2, 3, 4]);
  });

  it("문서가 없거나 읽을 권한이 없으면(비공개) 빠진다", () => {
    const s = states({ 0: { kind: "absent" } });
    expect(orders(selectLiveMatches(LANDING_MATCHES, s, NOW, "production"))).toEqual([2, 3, 4, 5]);
  });

  it("읽기 실패(모름)인 대회는 그대로 둔다", () => {
    const s = states({ 0: { kind: "unknown" } });
    delete s[ids[1]];
    expect(orders(selectLiveMatches(LANDING_MATCHES, s, NOW, "production"))).toEqual([1, 2, 3, 4, 5]);
  });

  it("시험 대회(e2e)는 실서비스에서만 빠진다", () => {
    const s = states({ 2: ok(ids[2], { e2e: true }) });
    expect(orders(selectLiveMatches(LANDING_MATCHES, s, NOW, "production"))).toEqual([1, 2, 4, 5]);
    expect(orders(selectLiveMatches(LANDING_MATCHES, s, NOW, "preview"))).toEqual([1, 2, 3, 4, 5]);
  });

  it("남는 매치가 0개면 빈 목록 — 랜딩은 장면 없이 신청 상자부터(대표 2026-12-27)", () => {
    const s = states({ 0: { kind: "absent" }, 1: { kind: "absent" }, 2: { kind: "absent" }, 3: { kind: "absent" }, 4: { kind: "absent" } });
    expect(orders(selectLiveMatches(LANDING_MATCHES, s, NOW, "production"))).toEqual([]);
  });
});

describe("loadLandingMatches — 서버 읽기", () => {
  afterEach(() => vi.useRealTimers());

  it("읽은 상태로 거른다(4개 마감 → 1개)", async () => {
    const read = async () =>
      states({ 0: ok(ids[0], { deadlineMs: NOW - 1 }), 1: ok(ids[1], { deadlineMs: NOW - 1 }), 3: ok(ids[3], { deadlineMs: NOW - 1 }), 4: ok(ids[4], { deadlineMs: NOW - 1 }) });
    expect(orders(await loadLandingMatches(NOW, read, "production"))).toEqual([3]);
  });

  it("읽기가 통째로 실패하면 5개 그대로", async () => {
    const read = async (): Promise<Record<string, LandingDocState>> => {
      throw new Error("network");
    };
    expect(orders(await loadLandingMatches(NOW, read, "production"))).toEqual([1, 2, 3, 4, 5]);
  });

  it("읽기가 5초를 넘으면 기다리지 않고 5개 그대로", async () => {
    vi.useFakeTimers();
    const read = () => new Promise<Record<string, LandingDocState>>(() => undefined);
    const p = loadLandingMatches(NOW, read, "production");
    await vi.advanceTimersByTimeAsync(5000);
    expect(orders(await p)).toEqual([1, 2, 3, 4, 5]);
  });

  it("대표 매치의 대회 id 5개를 읽어 달라고 한다", async () => {
    const read = vi.fn(async (_ids: string[]) => states());
    await loadLandingMatches(NOW, read, "production");
    expect(read).toHaveBeenCalledWith(ids);
  });
});

describe("landingCacheSeconds — 기억 시간", async () => {
  const { landingCacheSeconds } = await import("@/lib/landing/liveMatchesData");
  it("비었거나 못 읽는 값이면 60초 · 0 이면 기억하지 않음 · 숫자는 그대로", () => {
    expect(landingCacheSeconds(undefined)).toBe(60);
    expect(landingCacheSeconds("")).toBe(60);
    expect(landingCacheSeconds("abc")).toBe(60);
    expect(landingCacheSeconds("-5")).toBe(60);
    expect(landingCacheSeconds("0")).toBe(0);
    expect(landingCacheSeconds("30")).toBe(30);
  });
});
