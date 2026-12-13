/**
 * soundController — LoopPlayer 의 소리 조종 (STAGE-FIX-1 · 대표 2026-12-11).
 *
 * 영상은 언제나 무음으로 시작한다(반드시 돌게). 소리를 바라는 자리(무대)에서만, 재생이 시작된 뒤
 * `shouldTurnSoundOn` 이 참이면 `unMute()` 한다. 그 뒤:
 *   · 유예(UNMUTE_GRACE_MS) 안에 멈추면 — 브라우저가 막은 것. 무음으로 다시 재생한다.
 *   · 유예가 끝났는데 여전히 무음이면 — 브라우저가 막은 것. 무음으로 계속 돈다.
 *   · 소리가 난 뒤 무음이 되면 — 팬이 끈 것. 그 판 동안 기억하라고 알린다.
 *   · 팬이 다시 켜면 — 그것도 알린다.
 * 막힌 플레이어는 다시 켜지 않는다(켰다 멈췄다를 되풀이하지 않게).
 *
 * 브라우저 API 를 직접 읽지 않는다 — 누름 여부 · 시계 · 플레이어를 받아 쓴다(통합 시험 대상).
 */
import { judgeUnmute, shouldTurnSoundOn } from "@/lib/arena/stageSound";

/** 소리를 켠 뒤 브라우저의 반응을 기다리는 시간. 유튜브 플레이어의 상태는 조금 늦게 온다. */
export const UNMUTE_GRACE_MS = 1500;

interface SoundPlayer {
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getPlayerState(): number;
  playVideo(): void;
}

export interface SoundController {
  /** 재생 상태(PLAYING)가 올 때마다. */
  onPlaying(): void;
  /** LoopPlayer 의 주기(250ms)에서. */
  tick(): void;
  /** 지금 실제로 소리가 나는가 — 플레이어의 `isMuted()` 그대로. */
  state(): "on" | "muted";
}

export function createSoundController(o: {
  player: SoundPlayer;
  /** 소리 속성 — 무대만 참. */
  sound: boolean;
  fanMuted: () => boolean;
  activated: () => boolean;
  /** YT.PlayerState.PAUSED */
  pausedState: number;
  now?: () => number;
  onFanMuteChange?: (muted: boolean) => void;
}): SoundController {
  const now = o.now ?? (() => Date.now());
  let played = false;
  /** 소리를 켠 시각 — 한 플레이어에서 한 번만 켠다. */
  let unmutedAt: number | null = null;
  /** 켠 뒤 브라우저의 반응을 기다리는 중. */
  let pending = false;
  let blocked = false;
  /** 소리가 나는 것을 확인했다 — 이 뒤의 무음은 팬이 끈 것이다. */
  let heard = false;

  const muted = (): boolean => {
    try {
      return o.player.isMuted() !== false;
    } catch {
      return true;
    }
  };

  function tryTurnOn(): void {
    if (!played || blocked || unmutedAt !== null) return;
    if (!shouldTurnSoundOn({ wanted: o.sound, activated: o.activated(), fanMuted: o.fanMuted() })) {
      return;
    }
    o.player.unMute();
    unmutedAt = now();
    pending = true;
  }

  function block(): void {
    pending = false;
    blocked = true;
    heard = false;
    o.player.mute();
    o.player.playVideo();
  }

  return {
    onPlaying() {
      if (!o.sound) return;
      played = true;
      tryTurnOn();
    },
    tick() {
      if (!o.sound) return;
      tryTurnOn();
      const isMuted = muted();
      if (pending && unmutedAt !== null) {
        const paused = o.player.getPlayerState() === o.pausedState;
        if (paused) return block();
        if (now() - unmutedAt < UNMUTE_GRACE_MS) return;
        pending = false;
        if (judgeUnmute({ paused, muted: isMuted }) === "blocked") return block();
        heard = true;
        return;
      }
      if (heard && isMuted) {
        heard = false;
        o.onFanMuteChange?.(true);
      } else if (!heard && !isMuted) {
        heard = true;
        if (o.fanMuted()) o.onFanMuteChange?.(false);
      }
    },
    state() {
      return o.sound && !muted() ? "on" : "muted";
    },
  };
}

/**
 * 플레이어를 없앤다 — 먼저 소리를 끄고 없앤다. 포커스가 다른 칸으로 옮겨 가거나 화면이 바뀔 때
 * (다음 매치 · 라운드 전환 안내 · 완주 화면) 앞 플레이어의 소리가 남지 않게 한다.
 */
export function silenceAndDestroy(
  player: { mute?: () => void; destroy?: () => void } | null | undefined,
): void {
  if (!player) return;
  try {
    player.mute?.();
  } catch {
    // 이미 사라진 iframe — 없애기만 한다.
  }
  try {
    player.destroy?.();
  } catch {
    // 두 번 없애도 조용히.
  }
}
