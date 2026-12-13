/**
 * pageActivation — 팬이 이 페이지를 한 번이라도 눌렀는가 (STAGE-FIX-1 · 대표 2026-12-11).
 *
 * 브라우저는 소리 있는 자동 재생을 사용자의 누름 뒤에만 허용한다. `navigator.userActivation` 이 있으면
 * 그 값을, 없는 브라우저(옛 사파리)는 문서에서 처음 본 누름을 기억해 쓴다. 브라우저 전용.
 */

let seen = false;
let listening = false;

/** 화면이 뜰 때 한 번 불러 둔다 — 그 뒤의 누름을 기억한다. 여러 번 불러도 한 번만 건다. */
export function watchPageActivation(): void {
  if (listening || typeof document === "undefined") return;
  listening = true;
  const mark = () => {
    seen = true;
  };
  for (const type of ["pointerdown", "keydown", "touchend"]) {
    document.addEventListener(type, mark, { capture: true, passive: true });
  }
}

export function hasPageActivation(): boolean {
  if (typeof navigator === "undefined") return false;
  watchPageActivation();
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
    .userActivation;
  return ua ? ua.hasBeenActive : seen;
}
