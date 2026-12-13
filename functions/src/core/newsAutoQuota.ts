/**
 * newsAutoQuota — 하루 자동 초안 한도와 대기 줄의 판단 (NEWS-4 PR 4a · 원장 D-137). 순수 모듈.
 *
 *   자동 초안 전체 하루 10건(처음 값 · 설정창에서 바꿈 — config/newsAuto { max }).
 *   넘치는 초안은 버리지 않고 대기 줄(news_auto_queue)에 "무엇을 만들지"만 적는다 → 다음 날 가치 순서대로 먼저 만든다.
 *   가치 순서 = 마감과 최종 크라운 → 주간 차트 → 개막 → 외신 종합 → 장기 1위 · 1위 독주 → 사설 · 기획
 *   (같은 종류끼리는 참여가 많은 대회가 위 — 차트 기록의 대회 전체 참여 횟수로 잰다).
 *   세는 것: 자동 초안 여섯 종류 + 사설 · 기획 [초안 만들기]. 세지 않는 것: 다시 쓰기 · [템플릿 다시 적용] · 외신 손 생성.
 * 이 숫자가 정하지 않는 것: 발행 건수 · 발행 순서 · 기사 길이(발행은 늘 대표).
 */
export const AUTO_DRAFT_MAX_DEFAULT = 10;
export const AUTO_DRAFT_MAX_CEIL = 50;
export const NEWS_AUTO_DOC = "config/newsAuto";
export const NEWS_AUTO_USAGE = "news_auto_usage";
export const NEWS_AUTO_QUEUE = "news_auto_queue";

export const AUTO_KINDS = ["result", "weekly", "open", "press", "streak", "runaway", "editorial", "feature"] as const;
export type AutoKind = (typeof AUTO_KINDS)[number];

const RANK: Record<AutoKind, number> = { result: 0, weekly: 1, open: 2, press: 3, streak: 4, runaway: 4, editorial: 5, feature: 5 };

/** 대기 줄 한 칸 — "무엇을 만들지"만. 재료(차트 · 대회)는 만드는 순간에 다시 읽는다. */
export interface AutoQueueItem {
  kind: AutoKind;
  tournamentId?: string;
  /** 외신 종합의 분야. */
  category?: string;
  /** 사설 · 기획 대화(news_planning) id. */
  planningId?: string;
  /** 같은 종류 안의 순서 — 대회 전체 참여 횟수(모르면 0). */
  fans?: number;
  queuedAt?: number;
}

/**
 * 자동 초안의 문 — AI 를 부르기 바로 전에 부른다. true = 오늘 자리를 잡았다(만든다) ·
 * false = 자리가 없다(만들지 않는다 — 문이 대기 줄에 적어 둔다).
 */
export type AutoGate = (item: AutoQueueItem) => Promise<boolean>;

export function autoKindRank(kind: AutoKind): number {
  return RANK[kind];
}

export function isAutoKind(v: unknown): v is AutoKind {
  return typeof v === "string" && (AUTO_KINDS as readonly string[]).includes(v);
}

export function slotOpen(count: number, max: number): boolean {
  return count < max;
}

export function isValidAutoMax(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= AUTO_DRAFT_MAX_CEIL;
}

/** config/newsAuto → 한도. 없거나 틀리면 처음 값. */
export function autoMaxFrom(data: unknown): number {
  const max = (data as { max?: unknown } | null | undefined)?.max;
  return isValidAutoMax(max) ? max : AUTO_DRAFT_MAX_DEFAULT;
}

/** 같은 일이 대기 줄에 두 번 들어가지 않게 — 문서 이름 = 종류 + 대회 · 분야 · 기획 대화. */
export function queueId(item: AutoQueueItem): string {
  return `${item.kind}_${item.tournamentId ?? item.category ?? item.planningId ?? "all"}`;
}

/** 가치 순서(새 목록). 종류 → 참여 많은 순 → 먼저 줄 선 순 → 이름(늘 같은 결과). */
export function sortByValue<T extends AutoQueueItem>(items: readonly T[]): T[] {
  return [...items].sort(
    (a, b) =>
      RANK[a.kind] - RANK[b.kind] ||
      (b.fans ?? 0) - (a.fans ?? 0) ||
      (a.queuedAt ?? 0) - (b.queuedAt ?? 0) ||
      queueId(a).localeCompare(queueId(b)),
  );
}
