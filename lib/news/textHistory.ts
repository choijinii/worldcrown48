/**
 * textHistory — 저장 기록 (NEWS-8 PR 2 ③ · 원장 D-162).
 *
 * [저장](과 서버가 같은 문서의 글을 바꾸는 길 — [템플릿 다시 적용] 등)마다 바꾸기 직전 글(제목 · 부제 · 본문 세 언어)을
 * 서버가 news/{slug}/textHistory 에 남긴다. 기사마다 최근 TEXT_HISTORY_MAX 번 · 서버만 쓰고 관리자만 읽는다.
 * 사진 · 출처 · 근거 · 발행 전 검사 칸은 기록 대상이 아니다(글만).
 * import 없는 순수 TS — functions/scripts/copy-news.mjs 가 함수 쪽으로 복사한다(단일 진실 = 이 파일).
 */

/** 기사마다 남기는 최근 저장 수(넘으면 가장 오래된 것부터 지운다). 이 수가 정하지 않는 것: 발행 기사 고친 판의 보관 · 버린 초안 보관함. */
export const TEXT_HISTORY_MAX = 20;

/** news/{slug} 아래 기록 자리(하위 컬렉션 이름). */
export const TEXT_HISTORY_SUB = "textHistory";

export interface HistoryText {
  title: unknown;
  subhead: unknown;
  body: unknown;
}

const TEXT_KEYS = ["title", "subhead", "body"] as const;

/** 문서에서 글 칸만(없으면 null). */
export function textOf(doc: Record<string, unknown> | null | undefined): HistoryText {
  return { title: doc?.title ?? null, subhead: doc?.subhead ?? null, body: doc?.body ?? null };
}

/** 키 차례와 관계없이 같은 값인지 — Firestore 는 지도 칸의 키 차례를 지키지 않는다. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

/** 제목 · 부제 · 본문(세 언어) 중 하나라도 바뀌었는가. */
export function textChanged(before: Record<string, unknown> | null | undefined, after: Record<string, unknown> | null | undefined): boolean {
  return TEXT_KEYS.some((k) => stable(before?.[k]) !== stable(after?.[k]));
}

/** 최신이 앞인 기록 id 목록에서 지울 것(상한 뒤). */
export function historyOverflow(idsNewestFirst: readonly string[]): string[] {
  return idsNewestFirst.slice(TEXT_HISTORY_MAX);
}

const stampFmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 목록 한 줄의 시각 — "2026-12-15 10:31 KST". */
export function formatHistoryStamp(ms: number): string {
  return `${stampFmt.format(new Date(ms))} KST`;
}

type Lang3 = "ko" | "en" | "es";
const LANG3: Lang3[] = ["ko", "en", "es"];

/** 편집기가 쓰는 기록 한 건(글 칸은 세 언어 모두 채워 둔다 — 빠진 언어는 빈 글 · 빈 본문). */
export interface HistoryEntry<Block = unknown> {
  id: string;
  savedAtMs: number;
  title: Record<Lang3, string>;
  subhead: Record<Lang3, string>;
  body: Record<Lang3, Block[]>;
}

/** Firestore 기록 문서 → 편집기 기록 한 건. 모양이 틀린 칸은 비운다(편집기가 깨지지 않게). */
export function historyEntryFrom(id: string, data: Record<string, unknown> | null | undefined): HistoryEntry {
  const text = (v: unknown) => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return Object.fromEntries(LANG3.map((l) => [l, typeof o[l] === "string" ? (o[l] as string) : ""])) as Record<Lang3, string>;
  };
  const b = (data?.body && typeof data.body === "object" ? data.body : {}) as Record<string, unknown>;
  return {
    id,
    savedAtMs: typeof data?.savedAtMs === "number" ? data.savedAtMs : 0,
    title: text(data?.title),
    subhead: text(data?.subhead),
    body: Object.fromEntries(LANG3.map((l) => [l, Array.isArray(b[l]) ? (b[l] as unknown[]) : []])) as Record<Lang3, unknown[]>,
  };
}
