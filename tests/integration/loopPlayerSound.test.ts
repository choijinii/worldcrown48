/**
 * STAGE-FIX-1 — LoopPlayer 소리 조종 통합 시험 (대표 2026-12-11 · 지시서 §4 · §11).
 *
 * 가짜 플레이어에 조종기를 붙여, 소리 속성이 꺼진 자리(The Lab 검수기)와 켜진 자리(무대)에서
 * IFrame API 에 무엇을 부르는지 본다. 화면이 바뀔 때 소리가 남지 않는지도 여기서 본다.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildPlayerVars } from "@/lib/embed/loopRange";
import {
  UNMUTE_GRACE_MS,
  createSoundController,
  silenceAndDestroy,
} from "@/lib/embed/client/soundController";

const PLAYING = 1;
const PAUSED = 2;

function fakePlayer(opts: { blockMode?: "pause" | "stay-muted" } = {}) {
  const p = {
    muted: true,
    stateCode: PLAYING,
    calls: [] as string[],
    mute() {
      p.calls.push("mute");
      p.muted = true;
    },
    unMute() {
      p.calls.push("unMute");
      if (opts.blockMode === "pause") {
        p.muted = false;
        p.stateCode = PAUSED;
      } else if (opts.blockMode !== "stay-muted") {
        p.muted = false;
      }
    },
    isMuted: () => p.muted,
    getPlayerState: () => p.stateCode,
    playVideo() {
      p.calls.push("playVideo");
      p.stateCode = PLAYING;
    },
    destroy() {
      p.calls.push("destroy");
    },
  };
  return p;
}

function setup(o: {
  sound: boolean;
  activated?: boolean;
  fanMuted?: boolean;
  blockMode?: "pause" | "stay-muted";
}) {
  const player = fakePlayer({ blockMode: o.blockMode });
  const env = { now: 0, activated: o.activated ?? true, fanMuted: o.fanMuted ?? false };
  const onFanMuteChange = vi.fn((muted: boolean) => {
    env.fanMuted = muted;
  });
  const c = createSoundController({
    player,
    sound: o.sound,
    fanMuted: () => env.fanMuted,
    activated: () => env.activated,
    pausedState: PAUSED,
    now: () => env.now,
    onFanMuteChange,
  });
  const count = (name: string) => player.calls.filter((x) => x === name).length;
  return { player, env, c, onFanMuteChange, count };
}

describe("시작 값 — 어느 자리든 무음으로 시작한다", () => {
  it("buildPlayerVars 는 mute: 1 · autoplay: 1", () => {
    const vars = buildPlayerVars({ startSec: 42, endSec: 102 });
    expect(vars.mute).toBe(1);
    expect(vars.autoplay).toBe(1);
  });
});

describe("소리 속성 꺼짐 — The Lab 검수기", () => {
  it("재생이 시작돼도 unMute 를 부르지 않는다", () => {
    const { c, env, count, onFanMuteChange } = setup({ sound: false });
    c.onPlaying();
    env.now = 5000;
    c.tick();
    expect(count("unMute")).toBe(0);
    expect(c.state()).toBe("muted");
    expect(onFanMuteChange).not.toHaveBeenCalled();
  });
});

describe("소리 속성 켜짐 — 무대", () => {
  it("누름이 있었으면 재생이 시작될 때 unMute 한 번", () => {
    const { c, count } = setup({ sound: true });
    c.onPlaying();
    c.onPlaying();
    expect(count("unMute")).toBe(1);
    expect(c.state()).toBe("on");
  });

  it("누름이 없으면 무음 그대로 — 누름이 생기면 그때 켠다", () => {
    const { c, env, count } = setup({ sound: true, activated: false });
    c.onPlaying();
    c.tick();
    expect(count("unMute")).toBe(0);
    expect(c.state()).toBe("muted");
    env.activated = true;
    c.tick();
    expect(count("unMute")).toBe(1);
    expect(c.state()).toBe("on");
  });

  it("브라우저가 막아 멈추면 무음으로 다시 재생한다 — 팬이 끈 것으로 적지 않는다", () => {
    const { c, env, player, count, onFanMuteChange } = setup({ sound: true, blockMode: "pause" });
    c.onPlaying();
    env.now = 250;
    c.tick();
    expect(player.muted).toBe(true);
    expect(player.stateCode).toBe(PLAYING);
    expect(count("playVideo")).toBe(1);
    expect(onFanMuteChange).not.toHaveBeenCalled();
    // 막힌 플레이어는 다시 켜지 않는다 — 켰다 멈췄다를 되풀이하지 않게.
    c.onPlaying();
    env.now = 5000;
    c.tick();
    expect(count("unMute")).toBe(1);
    expect(c.state()).toBe("muted");
  });

  it("브라우저가 막아 여전히 무음이면 무음으로 계속 돈다", () => {
    const { c, env, player, count, onFanMuteChange } = setup({ sound: true, blockMode: "stay-muted" });
    c.onPlaying();
    env.now = 250;
    c.tick();
    expect(player.stateCode).toBe(PLAYING);
    expect(onFanMuteChange).not.toHaveBeenCalled();
    env.now = 5000;
    c.tick();
    expect(count("unMute")).toBe(1);
    expect(onFanMuteChange).not.toHaveBeenCalled();
  });

  it("소리가 난 뒤 팬이 끄면 '팬이 끔'을 알린다 — 한 번만", () => {
    const { c, env, player, onFanMuteChange, count } = setup({ sound: true });
    c.onPlaying();
    env.now = UNMUTE_GRACE_MS + 100;
    c.tick();
    player.muted = true; // 팬이 플레이어의 스피커 버튼을 누름
    env.now += 250;
    c.tick();
    env.now += 250;
    c.tick();
    expect(onFanMuteChange).toHaveBeenCalledTimes(1);
    expect(onFanMuteChange).toHaveBeenCalledWith(true);
    expect(count("unMute")).toBe(1); // 다시 켜지 않는다
  });

  it("팬이 끈 판이면 켜지 않는다 — 팬이 다시 켜면 그것을 알린다", () => {
    const { c, env, player, onFanMuteChange, count } = setup({ sound: true, fanMuted: true });
    c.onPlaying();
    c.tick();
    expect(count("unMute")).toBe(0);
    player.muted = false; // 팬이 플레이어에서 다시 켬
    env.now = 250;
    c.tick();
    expect(onFanMuteChange).toHaveBeenCalledWith(false);
    expect(c.state()).toBe("on");
  });

  it("유예가 지난 뒤 팬이 일시정지하면 다시 재생하지 않는다", () => {
    const { c, env, player, count } = setup({ sound: true });
    c.onPlaying();
    env.now = UNMUTE_GRACE_MS + 100;
    c.tick();
    player.stateCode = PAUSED;
    env.now += 250;
    c.tick();
    expect(count("playVideo")).toBe(0);
    expect(player.stateCode).toBe(PAUSED);
  });
});

describe("화면이 바뀌면 소리가 남지 않는다 (지시서 §4)", () => {
  it("플레이어를 없앨 때 mute → destroy 순서", () => {
    const player = fakePlayer();
    player.muted = false;
    silenceAndDestroy(player);
    expect(player.calls).toEqual(["mute", "destroy"]);
  });

  it("mute 가 던져도 destroy 는 부른다", () => {
    const destroy = vi.fn();
    silenceAndDestroy({
      mute: () => {
        throw new Error("iframe gone");
      },
      destroy,
    });
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("없는 플레이어는 조용히 지나간다", () => {
    expect(() => silenceAndDestroy(null)).not.toThrow();
  });
});

describe("붙이는 자리 — 무대만 소리를 켠다", () => {
  const read = (rel: string) => readFileSync(path.resolve(__dirname, "../..", rel), "utf8");
  const loopPlayerTag = (src: string) => src.slice(src.indexOf("<LoopPlayer"), src.indexOf("/>", src.indexOf("<LoopPlayer")));

  it("무대(StageSide)의 LoopPlayer 는 sound 를 켠다", () => {
    expect(loopPlayerTag(read("components/arena/StageSide.tsx"))).toMatch(/\n\s+sound\n/);
  });

  it("The Lab 검수기(SlotVideoTuner)의 LoopPlayer 에는 sound 가 없다", () => {
    expect(loopPlayerTag(read("components/admin/lab/SlotVideoTuner.tsx"))).not.toMatch(/\bsound\b/);
  });

  it("LoopPlayer 의 sound 기본값은 꺼짐 · 없앨 때는 silenceAndDestroy", () => {
    const src = read("components/embed/LoopPlayer.tsx");
    expect(src).toMatch(/sound = false/);
    expect(src).toMatch(/silenceAndDestroy\(playerRef\.current\)/);
    expect(src).not.toMatch(/playerRef\.current\?\.destroy/);
  });

  it("라운드 전환 안내 · 완주 화면은 무대를 그리지 않는 갈래다 — 플레이어가 통째로 사라진다", () => {
    const page = read("app/arena/[tournamentId]/page.tsx");
    const surface = (name: string) => {
      const from = page.indexOf(`data-arena-surface="${name}"`);
      const next = page.indexOf("data-arena-surface=", from + 1);
      expect(from).toBeGreaterThan(-1);
      return page.slice(from, next === -1 ? undefined : next);
    };
    for (const name of ["transition", "champion"]) {
      expect(surface(name)).not.toMatch(/<(SplitStage|FinalStage|StageBox|LoopPlayer)\b/);
    }
    // 무대 갈래는 그 뒤에 온다 — 앞 갈래에서 return 하면 무대는 그려지지 않는다.
    expect(page.indexOf('data-arena-surface="transition"')).toBeLessThan(page.indexOf("<FinalStage"));
    expect(page.indexOf('data-arena-surface="champion"')).toBeLessThan(page.indexOf("<FinalStage"));
  });

  it("칸은 재생 중일 때만 플레이어를 그린다 — 포커스가 옮겨 가면 앞 칸 플레이어는 사라진다", () => {
    expect(read("components/arena/StageSide.tsx")).toMatch(/\{playing && media \? \(/);
  });
});
