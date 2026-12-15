/**
 * ENTRY-VIDEO-1 — 관리자 [영상 바꾸기] 창의 판정(순수) + 승인 문구 6개 글자 그대로.
 */
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/lib/i18n/messages";
import { showVideoChange, videoChangeBlock, canSaveVideoChange, VIDEO_CHANGE_COPY } from "@/lib/lab/videoChange";
import type { TakedownRow } from "@/lib/lab/takedown";
import type { LinkVerdict } from "@/lib/embed/verdict";

const NEW_ID = "5TwNQx-2SuA";
const OLD_ID = "QfxdhrQCYtA";
const row = (state: TakedownRow["state"]): TakedownRow => ({ id: "c1", order: 36, name: "Wolf'Lo", state, host: "", date: "", reason: "", videoId: "QfxdhrQCYtA" });
const verdict = (over: Partial<LinkVerdict> = {}): LinkVerdict => ({
  videoId: NEW_ID,
  exists: true,
  embeddable: true,
  regionBlockedIn: [],
  regionAllowedOnly: [],
  ageRestricted: false,
  isLive: false,
  durationSec: 179,
  title: "t",
  channelTitle: "c",
  thumbnailUrl: "",
  status: "pass",
  reasons: [],
  ...over,
});

describe("showVideoChange — 줄마다 [영상 바꾸기]", () => {
  it("영상 대회의 영상 있는 줄에만", () => {
    expect(showVideoChange("video", row("can"))).toBe(true);
  });
  it("내린 줄 · 영상 없는 줄 · 이미지 대회에는 없다", () => {
    expect(showVideoChange("video", row("down"))).toBe(false);
    expect(showVideoChange("video", row("none"))).toBe(false);
    expect(showVideoChange("image", row("can"))).toBe(false);
  });
});

describe("videoChangeBlock — 저장을 막는 이유", () => {
  const ok = { url: `https://www.youtube.com/watch?v=${NEW_ID}&t=60s`, currentVideoId: OLD_ID, verdict: verdict(), playerError: null };
  it("문제없으면 null", () => {
    expect(videoChangeBlock(ok)).toBeNull();
  });
  it("빈 칸은 막지만 안내는 없다(empty)", () => {
    expect(videoChangeBlock({ ...ok, url: "  " })).toBe("empty");
  });
  it("유튜브 영상 주소가 아니면 bad_url", () => {
    expect(videoChangeBlock({ ...ok, url: "https://vimeo.com/1" })).toBe("bad_url");
    expect(videoChangeBlock({ ...ok, url: "https://www.youtube.com/@TheChoomofficial" })).toBe("bad_url");
  });
  it("지금과 같은 영상이면 same(안내 없이 잠금)", () => {
    expect(videoChangeBlock({ ...ok, url: `https://youtu.be/${OLD_ID}` })).toBe("same");
  });
  it("판정이 아직 없으면 checking", () => {
    expect(videoChangeBlock({ ...ok, verdict: null })).toBe("checking");
  });
  it("판정이 다른 영상 것이면(늦게 도착) checking", () => {
    expect(videoChangeBlock({ ...ok, verdict: verdict({ videoId: "WCjMqgqZ-nY" }) })).toBe("checking");
  });
  it("서버 판정 빨강 · 없는 영상 → not_playable", () => {
    expect(videoChangeBlock({ ...ok, verdict: verdict({ status: "blocked", embeddable: false, reasons: ["not-embeddable"] }) })).toBe("not_playable");
    expect(videoChangeBlock({ ...ok, verdict: verdict({ exists: false, status: "blocked", reasons: ["not-found"] }) })).toBe("not_playable");
  });
  it("플레이어 오류 100 · 101 · 150 → not_playable (우리 사이트 안에서 재생 안 됨)", () => {
    for (const code of [100, 101, 150]) expect(videoChangeBlock({ ...ok, playerError: code })).toBe("not_playable");
  });
  it("플레이어 일시 오류(5)는 막지 않는다", () => {
    expect(videoChangeBlock({ ...ok, playerError: 5 })).toBeNull();
  });
  it("노랑(지역 차단)은 막지 않는다 — 서버와 같은 판정", () => {
    expect(videoChangeBlock({ ...ok, verdict: verdict({ status: "warn", reasons: ["region-blocked"] }) })).toBeNull();
  });
});

describe("canSaveVideoChange", () => {
  it("막는 이유가 없을 때만 — 사유는 누를 때 따로 확인(내리기와 같음)", () => {
    expect(canSaveVideoChange(null)).toBe(true);
    for (const b of ["empty", "bad_url", "same", "checking", "not_playable"] as const) expect(canSaveVideoChange(b)).toBe(false);
  });
});

describe("승인 문구 6개(대표 2026-12-15 21:22) — 글자 그대로 · 관리자 화면 한국어 전용", () => {
  const approved = {
    button: "영상 바꾸기",
    urlLabel: "새 유튜브 영상 주소",
    reasonLabel: "바꾸는 사유 (필수)",
    blocked: "이 영상은 사이트 안에서 재생할 수 없어요. 다른 영상을 넣어 주세요.",
    save: "이 영상으로 저장",
    done: "영상을 바꿨어요. 기록과 순위는 그대로예요.",
  } as const;
  it.each(Object.entries(approved))("%s", (slot, text) => {
    const key = VIDEO_CHANGE_COPY[slot as keyof typeof approved];
    expect(MESSAGES[key]).toEqual({ ko: text, en: text, es: text });
  });
  it("그 밖의 글자는 이미 쓰는 승인 글자를 다시 쓴다", () => {
    expect(VIDEO_CHANGE_COPY.badUrl).toBe("lab.embed.reason.noVideoId");
    expect(VIDEO_CHANGE_COPY.reasonRequired).toBe("lab.takedown.reasonRequired");
    expect(VIDEO_CHANGE_COPY.cancel).toBe("lab.list.deleteCancel");
    expect(VIDEO_CHANGE_COPY.checkFail).toBe("lab.embed.error.failed");
    expect(VIDEO_CHANGE_COPY.saveFail).toBe("lab.toast.publishFail");
  });
});
