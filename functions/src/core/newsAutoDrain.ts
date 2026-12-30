/**
 * newsAutoDrain — 대기 줄 꺼내기의 판단 (NEWS-4 PR 4a · 원장 D-137). 주입식 deps · Firestore 무의존.
 *
 * 하루 자동 초안 한도에서 넘친 일(news_auto_queue — "무엇을 만들지"만 적혀 있다)을 다음 날 00:05 KST 에 가치 순서대로
 * 먼저 만든다. 재료(차트 · 대회 · 외신)는 만드는 순간에 다시 읽는다 — 하루 묵은 숫자로 쓰지 않는다.
 *
 *   written  만들었다 → 줄에서 지운다
 *   gone     만들 일이 사라졌다(이미 있음 · 숨긴 대회 · 독주가 끝남 · 꺼진 기사거리) → 줄에서 지운다(기록만)
 *   deferred 오늘 자리가 다 찼다 → 거기서 멈춘다(나머지는 줄에 남아 다음 날)
 *   실패      줄에 남기고 다음 일로(다음 날 다시)
 * 크론 어댑터 = functions/src/scheduleNewsAutoQueue.ts.
 */
import { sortByValue, type AutoQueueItem } from "./newsAutoQuota";

export type QueuedDoc = AutoQueueItem & { id: string };
export type QueuedOutcome = "written" | "deferred" | "gone";

export interface DrainDeps {
  listQueue: () => Promise<QueuedDoc[]>;
  remove: (id: string) => Promise<void>;
  /** 한 칸 만들기 — 안에서 오늘 자리를 잡는다(자리가 없으면 "deferred"). */
  run: (item: QueuedDoc) => Promise<QueuedOutcome>;
  logInfo: (message: string) => void;
  logError: (message: string, err?: unknown) => void;
  /** 함수 제한 시간이 가까우면 true — 새 일을 시작하지 않는다(만들다 잘리면 자리만 쓰고 초안이 없다). */
  outOfTime?: () => boolean;
}

export async function drainAutoQueue(deps: DrainDeps): Promise<{ written: string[]; gone: string[]; left: number }> {
  const queue = sortByValue(await deps.listQueue());
  const written: string[] = [];
  const gone: string[] = [];
  for (const item of queue) {
    if (deps.outOfTime?.()) {
      deps.logInfo(`newsAutoQueue: time budget reached before ${item.id} — rest stays queued`);
      break;
    }
    let outcome: QueuedOutcome;
    try {
      outcome = await deps.run(item);
    } catch (err) {
      deps.logError(`newsAutoQueue: ${item.id} failed — stays queued`, err);
      continue;
    }
    if (outcome === "deferred") {
      deps.logInfo(`newsAutoQueue: daily limit reached at ${item.id} — rest stays queued`);
      break;
    }
    await deps.remove(item.id);
    (outcome === "written" ? written : gone).push(item.id);
    if (outcome === "gone") deps.logInfo(`newsAutoQueue: ${item.id} no longer needed — removed`);
  }
  return { written, gone, left: queue.length - written.length - gone.length };
}

/** 종류마다의 실행기(지금의 자동 초안 길 그대로 · 문은 "자리만 잡는" 문). 돌려주는 글자는 그 실행기의 결과 그대로. */
export interface QueueRunners {
  open: (tournamentId: string) => Promise<string>;
  result: (tournamentId: string) => Promise<string>;
  /** 대회 하나짜리 주간(WEEKLY-1) — queuedAt = 줄 선 시각(ms). */
  weekly: (tournamentId: string, queuedAt: number) => Promise<string>;
  press: (category: string) => Promise<string>;
  interim: (kind: "streak" | "runaway", tournamentId: string) => Promise<string>;
  planning: (planningId: string) => Promise<string>;
}

async function dispatch(item: QueuedDoc, r: QueueRunners): Promise<string> {
  switch (item.kind) {
    case "open":
      return item.tournamentId ? r.open(item.tournamentId) : "gone";
    case "result":
      return item.tournamentId ? r.result(item.tournamentId) : "gone";
    case "weekly":
      // 대회 이름이 없는 옛 줄(여러 대회를 섞던 때)은 만들지 않는다.
      return item.tournamentId ? r.weekly(item.tournamentId, item.queuedAt ?? 0) : "gone";
    case "press":
      return item.category ? r.press(item.category) : "gone";
    case "streak":
    case "runaway":
      return item.tournamentId ? r.interim(item.kind, item.tournamentId) : "gone";
    case "editorial":
    case "feature":
      return item.planningId ? r.planning(item.planningId) : "gone";
    default:
      return "gone";
  }
}

/** 한 칸 → written · deferred · gone. 외신의 실패(error · limit)는 던져서 줄에 남긴다. */
export async function runQueued(item: QueuedDoc, runners: QueueRunners): Promise<QueuedOutcome> {
  const raw = await dispatch(item, runners);
  if (raw === "written" || raw === "created") return "written";
  if (raw === "deferred") return "deferred";
  if (raw === "error" || raw === "limit") throw new Error(`queued ${item.id}: ${raw}`);
  return "gone";
}
