/**
 * ENTER-FIX-1 (대표 2026-12-27) — 끝낸 대회에 **다른 곳에서 다시 들어오면** 새 판 첫 매치로.
 *
 * 가르는 것은 둘이다.
 *   · "방금 이 화면에서 끝냈다" — 판이 끝나는 순간 페이지는 마운트된 채다. 들어옴 판정은 마운트 뒤
 *     **첫 불러오기 한 번**에만 하므로, 끝난 뒤의 다시 읽기는 모드가 없어 카드가 그대로다.
 *   · "완주 화면에서 새로고침" — 새 문서가 열리며 첫 불러오기를 다시 하지만 카드는 남아야 한다.
 *     그래서 문서 불러오기 종류가 reload 이고, 그 문서가 바로 이 아레나 주소로 열렸고, 이 문서에서
 *     아레나가 처음 마운트될 때만 "새로고침"으로 본다. 다른 페이지를 새로고침한 뒤 메뉴로 들어오면
 *     문서 주소가 달라 "다시 들어옴"이다.
 *
 * 새 판을 여는 변환은 [다시 참여](`startNextRun`)와 같은 함수 하나다 — 판 수는 여기서 세지 않는다
 * (첫 선택 때 서버 `onVote` 가 센다). 들어왔다가 고르지 않고 나가면 판 수는 그대로다.
 *
 * ⚠️ 상대 경로 import 만 — activeRun 과 같은 폴더 관례.
 */
import type { ActiveRunState, ArenaRunScreen } from "./activeRun";

/** 첫 불러오기의 들어옴 모드. 없으면(undefined) 들어옴이 아닌 다시 읽기다. */
export type EntryMode = "fresh" | "refresh";

export interface ReloadFacts {
  /** `PerformanceNavigationTiming.type` — 모르면 null. */
  navType: string | null;
  /** 이 문서가 처음 열린 주소의 path. */
  documentPath: string;
  /** 지금 주소의 path. */
  currentPath: string;
  /** 이 문서(탭의 한 번 불러오기)에서 아레나 페이지가 처음 마운트되는가. */
  firstArenaMount: boolean;
}

const trimSlash = (p: string): string => (p.length > 1 ? p.replace(/\/+$/, "") : p);

export function isReloadOfThisPage(f: ReloadFacts): boolean {
  return (
    f.navType === "reload" &&
    f.firstArenaMount &&
    trimSlash(f.documentPath) === trimSlash(f.currentPath)
  );
}

export function entryAction(input: {
  mode: EntryMode | undefined;
  screen: ArenaRunScreen;
  canPlayAgain: boolean;
}): "new_run" | "as_is" {
  return input.mode === "fresh" && input.screen === "complete" && input.canPlayAgain
    ? "new_run"
    : "as_is";
}

/** [다시 참여]와 들어옴이 함께 쓰는 "다음 판으로" — 새 판을 열 수 없으면 null. */
export function advanceToNextRun(run: ActiveRunState | null): ActiveRunState | null {
  if (!run?.canPlayAgain) return null;
  return { ...run, displayRunIndex: run.nextRunIndex, screen: "play", canPlayAgain: false };
}

// ── 브라우저 쪽 사실 모으기 ─────────────────────────────────────────────
// 이 모듈은 문서 하나(탭의 한 번 불러오기)에 한 번 실행된다 — 페이지 이동(메뉴 · 링크)으로는 다시 실행되지 않는다.
let arenaMountedInThisDocument = false;

// ENTER-FIX-1b 후속 — 언어를 바꾸면 주소의 ?lang= 만 바뀌는데도 아레나 화면이 다시 마운트된다. 같은 주소에서
// 나갔다가 같은 주소로 다시 마운트되는 것은 "다른 곳에서 다시 들어옴"이 아니다 — 완주 화면이면 카드가 그대로다.
// 나가는 순간(화면 정리 때)의 주소를 본다: 메뉴 · 링크로 다른 페이지에 가면 그때 주소는 이미 그 페이지다.
let arenaLeftOnPath: string | null = null;

/** 아레나 화면이 정리될 때 부른다 — 그 화면의 주소와 정리 순간의 주소가 같으면 쪽지를 남긴다. */
export function noteArenaUnmount(pagePath: string, pathAtUnmount: string): void {
  arenaLeftOnPath = trimSlash(pagePath) === trimSlash(pathAtUnmount) ? trimSlash(pagePath) : null;
}

/** 이 마운트가 같은 주소로의 다시 마운트(언어 바꾸기)인가 — 쪽지를 지우지 않고 읽기만 한다. */
export function peekSamePageRemount(currentPath: string): boolean {
  return arenaLeftOnPath !== null && arenaLeftOnPath === trimSlash(currentPath);
}

/** 마운트한 뒤 쪽지를 지운다 — 그다음 마운트(메뉴로 다시 들어옴)에 남지 않게. */
export function clearArenaUnmountNote(): void {
  arenaLeftOnPath = null;
}

/**
 * 아레나 페이지 마운트 뒤 첫 불러오기 직전에 한 번 부른다. 서버(window 없음)에서는 "fresh".
 * `samePageRemount` = 같은 주소로 다시 마운트(언어 바꾸기) → 새로고침처럼 화면 그대로("refresh").
 */
export function readEntryMode(currentPath: string, samePageRemount = false): EntryMode {
  const firstArenaMount = !arenaMountedInThisDocument;
  arenaMountedInThisDocument = true;
  if (samePageRemount) return "refresh";
  if (typeof window === "undefined" || typeof performance === "undefined") return "fresh";
  let navType: string | null = null;
  let documentPath = "";
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav) {
      navType = nav.type;
      documentPath = new URL(nav.name).pathname;
    }
  } catch {
    // 모르면 "다시 들어옴" — 새로고침으로 잘못 보아 끝난 카드를 다시 보이는 것이 원래 고장이다.
  }
  return isReloadOfThisPage({ navType, documentPath, currentPath, firstArenaMount }) ? "refresh" : "fresh";
}
