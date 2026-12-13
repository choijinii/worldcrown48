/**
 * STAGE-FIX-1 — 무대 소리 판단 (대표 2026-12-11 · 지시서 §4).
 *
 * 소리는 "페이지에 누름이 있었고 · 팬이 이 판에서 끄지 않았을 때"만 켠다.
 * 팬이 플레이어에서 소리를 끄면 그 판 동안 다음 매치에서도 무음을 지킨다.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  isFanMuted,
  judgeUnmute,
  resetStageSoundMemory,
  setFanMuted,
  shouldTurnSoundOn,
  stageSoundKey,
} from "@/lib/arena/stageSound";

describe("shouldTurnSoundOn", () => {
  it("누름이 있었고 팬이 끄지 않았으면 켠다", () => {
    expect(shouldTurnSoundOn({ wanted: true, activated: true, fanMuted: false })).toBe(true);
  });
  it("누름이 없으면 켜지 않는다 — 브라우저가 막는다", () => {
    expect(shouldTurnSoundOn({ wanted: true, activated: false, fanMuted: false })).toBe(false);
  });
  it("팬이 껐으면 켜지 않는다", () => {
    expect(shouldTurnSoundOn({ wanted: true, activated: true, fanMuted: true })).toBe(false);
  });
  it("소리를 바라지 않는 자리(The Lab 검수기)는 언제나 무음", () => {
    expect(shouldTurnSoundOn({ wanted: false, activated: true, fanMuted: false })).toBe(false);
  });
});

describe("judgeUnmute — 소리를 켠 뒤 브라우저가 막았는가", () => {
  it("돌고 있고 소리가 난다 = ok", () => {
    expect(judgeUnmute({ paused: false, muted: false })).toBe("ok");
  });
  it("멈췄다 = 막힘", () => {
    expect(judgeUnmute({ paused: true, muted: false })).toBe("blocked");
  });
  it("여전히 무음 = 막힘", () => {
    expect(judgeUnmute({ paused: false, muted: true })).toBe("blocked");
    expect(judgeUnmute({ paused: true, muted: true })).toBe("blocked");
  });
});

describe("팬이 끔 기억 — 그 판 동안", () => {
  beforeEach(() => resetStageSoundMemory());
  const run1 = stageSoundKey("t1", 1);
  const run2 = stageSoundKey("t1", 2);

  it("판 번호가 없으면 key 가 없다", () => {
    expect(stageSoundKey("t1", undefined)).toBeNull();
    expect(stageSoundKey("t1", null)).toBeNull();
    expect(run1).not.toBe(run2);
  });

  it("처음에는 끔이 아니다", () => {
    expect(isFanMuted(run1)).toBe(false);
  });

  it("팬이 끄면 같은 판의 다음 매치에서도 끔", () => {
    setFanMuted(run1, true);
    expect(isFanMuted(run1)).toBe(true);
    expect(isFanMuted(stageSoundKey("t1", 1))).toBe(true);
  });

  it("팬이 다시 켜면 지워진다", () => {
    setFanMuted(run1, true);
    setFanMuted(run1, false);
    expect(isFanMuted(run1)).toBe(false);
  });

  it("다음 판 · 다른 대회에서는 끔이 아니다", () => {
    setFanMuted(run1, true);
    expect(isFanMuted(run2)).toBe(false);
    expect(isFanMuted(stageSoundKey("t2", 1))).toBe(false);
  });

  it("다른 판에서 켬 신호가 와도 앞 판의 끔은 그대로다", () => {
    setFanMuted(run1, true);
    setFanMuted(run2, false);
    expect(isFanMuted(run1)).toBe(true);
  });

  it("key 가 없으면 기억하지 않는다", () => {
    setFanMuted(null, true);
    expect(isFanMuted(null)).toBe(false);
  });
});
