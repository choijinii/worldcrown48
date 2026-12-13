/**
 * deskDoc — 뉴스데스크 문서 편집기(NEWS-4 PR 4b · 원장 D-137 · 캔버스 ④)의 순수 판단. 화면 부품은 이것만 부른다.
 *
 *   queueCounts     대기함 카드의 빨강 n · 노랑 n (빨강 = 풀지 않은 경고 · 노랑 = 남은 노랑)
 *   splitQueue      보통 목록 = 버린 것(archived) 빼고 · 보관함 = 버린 것만
 *   blockLabels     문단 꼬리표 — 리드 · 훅 / 데이터(첫 문단) / 킥(마지막 문단) / 클로저
 *   figureSlots     그림 조각 자리 — 첫 그림 조각 = 둘째 그림 · 두 번째 = 셋째 그림(첫 그림은 기사 사진)
 *   proofAt         노랑을 걸린 자리(제목 · 부제 · 문단) 바로 아래에 — 보는 언어 것만
 *   proofElsewhere  다른 언어 판 · 자리를 못 찾는 노랑(놓치지 않게 위에 모은다)
 *   reapplyState    [템플릿 다시 적용] n/3 — 초안 · 3번 전 · 저장 안 한 고침이 없을 때만
 *   publishLabel    발행 단추 글자 — 노랑이 남으면 "발행 — 노랑 n 남음"
 *   templateNameKey "템플릿: {이름}" 의 이름
 */
import { TEMPLATE_REAPPLY_MAX, type ArticleBlock, type Lang } from "./articleDoc";
import type { ArticleProofItem, ArticleRecord } from "./articleRecord";
import { openProofItems, openWarnings, queueSectionLabelKey } from "./deskState";
import { sectionOf } from "./newsSection";

export function queueCounts(r: Pick<ArticleRecord, "checkWarnings" | "clearedWarnings" | "proofItems">): { red: number; yellow: number } {
  return { red: openWarnings(r).length, yellow: openProofItems(r).length };
}

export function splitQueue(records: ArticleRecord[], archive: boolean): ArticleRecord[] {
  return records.filter((r) => (r.status === "archived") === archive);
}
export function archiveCount(records: ArticleRecord[]): number {
  return records.filter((r) => r.status === "archived").length;
}

export type BlockLabel = "lead" | "data" | "kick" | "closer";
export function blockLabels(blocks: ArticleBlock[]): (BlockLabel | null)[] {
  const paras = blocks.map((b, i) => (b.type === "paragraph" ? i : -1)).filter((i) => i >= 0);
  const first = paras[0];
  const last = paras.length >= 2 ? paras[paras.length - 1] : -1;
  return blocks.map((b, i) => {
    if (b.type === "lead") return "lead";
    if (b.type === "closer") return "closer";
    if (i === first) return "data";
    if (i === last) return "kick";
    return null;
  });
}

export type FigureSlot = "second" | "third";
export function figureSlots(blocks: ArticleBlock[]): { slots: (FigureSlot | null)[]; thirdNotice: boolean } {
  let n = 0;
  const slots = blocks.map((b) => {
    if (b.type !== "infographic") return null;
    n += 1;
    return n === 1 ? ("second" as const) : n === 2 ? ("third" as const) : null;
  });
  return { slots, thirdNotice: n === 1 };
}

export function proofAt(items: ArticleProofItem[], lang: Lang, field: string): ArticleProofItem[] {
  return items.filter((i) => i.state === "open" && i.lang === lang && i.field === field);
}

/** 보는 판의 자리에 그릴 수 없는 남은 노랑 — 다른 언어 판 것 · 문단 번호가 본문 밖인 것. */
export function proofElsewhere(items: ArticleProofItem[], lang: Lang, blockCount = Number.POSITIVE_INFINITY): ArticleProofItem[] {
  return items.filter((i) => {
    if (i.state !== "open") return false;
    if (i.lang !== lang) return true;
    if (i.field === "title" || i.field === "subhead") return false;
    const m = /^body\.(\d+)$/.exec(i.field);
    return !m || Number(m[1]) >= blockCount;
  });
}

export function reapplyState(r: Pick<ArticleRecord, "status" | "templateApplyCount">, dirty: boolean): { n: number; disabled: boolean } {
  const n = r.templateApplyCount ?? 0;
  return { n, disabled: r.status !== "draft" || n >= TEMPLATE_REAPPLY_MAX || dirty };
}

export function publishLabel(r: Pick<ArticleRecord, "proofItems">): { key: "newsdesk.publish" | "newsdesk.publish.yellowLeft"; n: number } {
  const n = openProofItems(r).length;
  return { key: n > 0 ? "newsdesk.publish.yellowLeft" : "newsdesk.publish", n };
}

export function templateNameKey(r: { template?: string | null; origin?: string | null }) {
  if (sectionOf(r) === "world") return "newsdesk.template.press" as const;
  return queueSectionLabelKey(r);
}
