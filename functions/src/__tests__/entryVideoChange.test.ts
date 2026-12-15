/**
 * ENTRY-VIDEO-1 — 영상만 바꾸기 판정(순수).
 *
 * 잡으려는 사고: 내린 엔트리가 이 길로 되살아나는 것 · 이미지 대회 그림 자리에 영상이 들어가는 것 ·
 * 재생이 막힌 영상이 저장되는 것 · 재검사가 붙인 "사라짐" 표시가 새 영상에 남아 썸네일이 이니셜로 나오는 것.
 */
import { describe, expect, it } from "vitest";
import {
  ENTRY_VIDEO_CHANGE_ERROR_CODES as CODES,
  parseChangeUrl,
  planVideoChange,
} from "../core/entryVideoChange";
import type { LinkVerdict } from "../_embed/verdict";

const NOW = 1_797_340_000_000;
const NEW_ID = "5TwNQx-2SuA";
const OLD_ID = "QfxdhrQCYtA";

const verdict = (over: Partial<LinkVerdict> = {}): LinkVerdict => ({
  videoId: NEW_ID,
  exists: true,
  embeddable: true,
  regionBlockedIn: [],
  regionAllowedOnly: [],
  ageRestricted: false,
  isLive: false,
  durationSec: 179,
  title: "[스우파2] 메가 크루 미션 대중 평가 l 울플러(Wolf'Lo)",
  channelTitle: "The CHOOM",
  thumbnailUrl: "",
  status: "pass",
  reasons: [],
  ...over,
});

const contestant = (media: Record<string, unknown> = {}) => ({
  tournamentId: "t1",
  name: "Wolf'Lo",
  order: 35,
  media: {
    type: "embed",
    embed: {
      videoId: OLD_ID,
      start: 60,
      end: 75,
      sourceUrl: `https://www.youtube.com/watch?v=${OLD_ID}&t=60s`,
      status: { embeddable: true, status: "warn", reasons: ["region-blocked"], checkedAt: 1 },
      gone: true,
    },
    ...media,
  },
});

const input = (over: Record<string, unknown> = {}) => ({
  tournamentId: "t1",
  contestantId: "c1",
  reason: "  올린 계정이 닫혀 영상이 사라짐  ",
  byUid: "admin",
  nowMs: NOW,
  tournament: { mediaKind: "video" } as Record<string, unknown> | null,
  contestant: contestant() as Record<string, unknown> | null,
  videoId: NEW_ID,
  startSec: 60,
  verdict: verdict(),
  ...over,
});

describe("parseChangeUrl", () => {
  it("watch 주소의 t= 를 시작 초로", () => {
    expect(parseChangeUrl(`https://www.youtube.com/watch?v=${NEW_ID}&t=60s`)).toEqual({ ok: true, videoId: NEW_ID, startSec: 60 });
  });
  it("시작 시각이 없으면 0초", () => {
    expect(parseChangeUrl(`https://youtu.be/${NEW_ID}`)).toEqual({ ok: true, videoId: NEW_ID, startSec: 0 });
  });
  it("유튜브가 아닌 주소 · 빈 값 · 글자 아님은 거절", () => {
    expect(parseChangeUrl("https://vimeo.com/123").ok).toBe(false);
    expect(parseChangeUrl("https://www.youtube.com/@TheChoomofficial").ok).toBe(false);
    expect(parseChangeUrl("").ok).toBe(false);
    expect(parseChangeUrl(42).ok).toBe(false);
  });
});

describe("planVideoChange", () => {
  it("성공 — 새 embed(구간 60~75 · 원본 주소) · 기록(옛 · 새 번호 · 사유 다듬음)", () => {
    const p = planVideoChange(input());
    expect(p).toEqual({
      ok: true,
      embed: {
        videoId: NEW_ID,
        start: 60,
        end: 75,
        sourceUrl: `https://www.youtube.com/watch?v=${NEW_ID}&t=60s`,
        status: { embeddable: true, status: "pass", reasons: [], checkedAt: NOW },
      },
      record: {
        tournamentId: "t1",
        contestantId: "c1",
        name: "Wolf'Lo",
        oldVideoId: OLD_ID,
        oldSourceUrl: `https://www.youtube.com/watch?v=${OLD_ID}&t=60s`,
        newVideoId: NEW_ID,
        newSourceUrl: `https://www.youtube.com/watch?v=${NEW_ID}&t=60s`,
        start: 60,
        end: 75,
        reason: "올린 계정이 닫혀 영상이 사라짐",
        byUid: "admin",
        atMs: NOW,
      },
    });
  });

  it("재검사가 붙인 gone · 옛 status 는 새 embed 에 남지 않는다", () => {
    const p = planVideoChange(input());
    if (!p.ok) throw new Error("expected ok");
    expect(p.embed).not.toHaveProperty("gone");
    expect(p.embed.status.reasons).toEqual([]);
  });

  it("시작 시각이 영상 길이보다 뒤면 마지막 15초", () => {
    const p = planVideoChange(input({ startSec: 600 }));
    if (!p.ok) throw new Error("expected ok");
    expect([p.embed.start, p.embed.end]).toEqual([164, 179]);
  });

  it("시작 시각 0 이면 원본 주소에 t= 없음", () => {
    const p = planVideoChange(input({ startSec: 0 }));
    if (!p.ok) throw new Error("expected ok");
    expect(p.embed.sourceUrl).toBe(`https://www.youtube.com/watch?v=${NEW_ID}`);
    expect([p.embed.start, p.embed.end]).toEqual([0, 15]);
  });

  it("노랑(지역 차단 등)은 통과 — 편집기 검수기와 같은 판정", () => {
    const p = planVideoChange(input({ verdict: verdict({ status: "warn", reasons: ["region-blocked"] }) }));
    expect(p.ok).toBe(true);
  });

  it.each([
    ["없는 대회", { tournament: null }, CODES.NOT_FOUND],
    ["없는 엔트리", { contestant: null }, CODES.NOT_FOUND],
    ["다른 대회 엔트리", { contestant: { ...contestant(), tournamentId: "t2" } }, CODES.WRONG_TOURNAMENT],
    ["이미지 대회", { tournament: { mediaKind: "image" } }, CODES.IMAGE_TOURNAMENT],
    ["내린 엔트리", { contestant: { ...contestant(), media: { type: "embed", takedown: { at: 1 } } } }, CODES.TAKEN_DOWN],
    ["사유 없음", { reason: "   " }, CODES.REASON_REQUIRED],
    ["사유 301자", { reason: "가".repeat(301) }, CODES.REASON_REQUIRED],
    ["지금과 같은 영상", { videoId: OLD_ID, verdict: verdict({ videoId: OLD_ID }) }, CODES.SAME_VIDEO],
    ["재생 불가(임베드 꺼짐)", { verdict: verdict({ status: "blocked", reasons: ["not-embeddable"], embeddable: false }) }, CODES.NOT_PLAYABLE],
    ["없는 영상", { verdict: verdict({ exists: false, status: "blocked", reasons: ["not-found"] }) }, CODES.NOT_PLAYABLE],
  ])("거절 — %s", (_label, over, code) => {
    expect(planVideoChange(input(over as Record<string, unknown>))).toEqual({ ok: false, code });
  });

  it("mediaKind 없는 옛 대회는 영상 대회로 본다", () => {
    expect(planVideoChange(input({ tournament: {} })).ok).toBe(true);
  });
});
