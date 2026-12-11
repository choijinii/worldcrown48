/**
 * stageSound — 매치 무대의 소리 판단 (STAGE-FIX-1 · 대표 2026-12-11).
 *
 * 무대 영상은 무음으로 먼저 돌고, "페이지에 누름이 있었고 · 팬이 이 판에서 소리를 끄지 않았을 때"만
 * 소리를 켠다. 소리 있는 자동 재생은 브라우저가 사용자의 누름 뒤에만 허용하기 때문이다.
 * 팬이 플레이어에서 소리를 끄면 그 판(대회 + 판 번호) 동안 다음 매치에서도 무음을 지킨다.
 *
 * 순수 판단 + 모듈 안 기억 하나. 브라우저 저장소는 쓰지 않는다 — 새로 고치면 기억은 사라진다.
 */

export function shouldTurnSoundOn(input: {
  /** 이 자리가 소리를 바라는가 — 무대만 참. The Lab 검수기는 거짓. */
  wanted: boolean;
  /** 팬이 이 페이지를 한 번이라도 눌렀는가. */
  activated: boolean;
  /** 팬이 이 판에서 소리를 껐는가. */
  fanMuted: boolean;
}): boolean {
  return input.wanted && input.activated && !input.fanMuted;
}

export type UnmuteOutcome = "ok" | "blocked";

/** 소리를 켠 뒤의 플레이어 — 멈췄거나 여전히 무음이면 브라우저가 막은 것이다. */
export function judgeUnmute(input: { paused: boolean; muted: boolean }): UnmuteOutcome {
  return input.paused || input.muted ? "blocked" : "ok";
}

/** 판 하나를 가리키는 이름. 판 번호를 아직 모르면 null — 그동안은 기억하지 않는다. */
export function stageSoundKey(
  tournamentId: string,
  runIndex: number | null | undefined,
): string | null {
  return typeof runIndex === "number" && runIndex > 0 ? `${tournamentId}:${runIndex}` : null;
}

/** 팬이 소리를 끈 판 — 하나만 기억한다. */
let mutedRunKey: string | null = null;

export function isFanMuted(key: string | null | undefined): boolean {
  return typeof key === "string" && mutedRunKey === key;
}

export function setFanMuted(key: string | null | undefined, muted: boolean): void {
  if (typeof key !== "string") return;
  if (muted) mutedRunKey = key;
  else if (mutedRunKey === key) mutedRunKey = null;
}

/** 시험용. */
export function resetStageSoundMemory(): void {
  mutedRunKey = null;
}
