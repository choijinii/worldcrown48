/**
 * Tournament 초안 — `tournamentDrafts/{draftId}` 의 모양 (EDITOR-FIX-1).
 *
 * 초안 = 아직 발행하지 않은 편집 내용. 발행(publish)이 성공하면 같은 writeBatch 에서
 * 지워진다. 발행된 대회(`tournaments`)와 **다른 컬렉션**이다 — `status: "draft"` 로
 * 섞으면 대회 목록·차트·사이트맵 쿼리가 초안을 주워 갈 수 있다.
 *
 * 관리자 전용 가정을 데이터에 넣지 않는다: 주인은 `hostUid` 하나뿐이고, 같은 모양을
 * MVP2 의 유저 대회 만들기가 그대로 쓴다. 접근 문(The Lab)만 지금 관리자 화면이다.
 *
 * 일시 상태(바쁨 표시·할당량 미리보기·소싱 배지)는 싣지 않는다.
 */
import type { ContestantDraft, ContestantImageSource, NameLookupMark } from "@/lib/lab/tournamentDoc";
import { ENTRY_IMAGE_ORIGINS, type EmbedOrientation, type EntryImageOrigin } from "@/lib/media/mediaSlot";
import { EMPTY_PICK, type PairPick } from "@/lib/thumbnail/pick";
import { DEFAULT_ENTRY_UNIT, ENTRY_UNITS, type EntryUnit } from "@/lib/types/tournament";
import { resolveMediaKind, type MediaKind } from "@/lib/lab/mediaKind";
import { aiBriefForSave, isAiBriefEmpty, readAiBrief, type AiBrief } from "@/lib/lab/aiBrief";
import { readImageNotFound, readRuleFlags, readSourcingStates, sourcingForSave, type RuleFlag } from "@/lib/lab/slotMarks";
import type { SourcingStates } from "@/lib/lab/sourcingDraft";

export const DRAFTS_COLLECTION = "tournamentDrafts";
export const DRAFT_SCHEMA_VERSION = 1;

/** 문서에 있을 수 있는 칸 전부 — firestore.rules 의 hasOnly 와 같은 목록이다. */
export const DRAFT_FIELDS = [
  "hostUid",
  "schemaVersion",
  "step",
  "title",
  "category",
  "description",
  "keywords",
  "campaignSlug",
  "deadlineMs",
  "contestants",
  "thumbnailPair",
  "entryUnit",
  "mediaKind",
  "aiBrief",
  // LAB-FIX-5 §3-2 · §3-8 — 칸 표시(조건 검사 · 찾기 상태 · 이미지 못 찾은 칸). 비면 칸을 만들지 않는다.
  "ruleFlags",
  "sourcing",
  "imageNotFound",
  "updatedAt",
] as const;

export interface DraftEditorState {
  step: 1 | 2;
  title: string;
  category: string;
  description: string;
  keywords: string[];
  campaignSlug: string;
  deadlineMs: number;
  contestants: ContestantDraft[];
  /** THUMB-1 대표 매치 — 그리드 칸 번호(0~47)와 위치 값. 게시 때 contestant id 로 바뀐다. */
  thumbnailPair: PairPick;
  /** ENTRY-UNIT-1 엔트리 단위(원장 D-73). 옛 초안엔 없다 — 읽을 때 개인으로 채운다. */
  entryUnit: EntryUnit;
  /**
   * LAB-FIX-3 추가분(원장 D-90) 대회 종류 — 처음 누른 생성 버튼이 정한다. null = 미정(아직 생성 버튼을
   * 누르지 않음). 옛 초안엔 칸이 없다 — 읽을 때 칸에서 추론한다(lib/lab/mediaKind).
   */
  mediaKind: MediaKind | null;
  /** LAB-FIX-4 "AI에게 알려 줄 내용" 세 줄. 옛 초안엔 없다 — 읽을 때 빈 묶음. */
  aiBrief: AiBrief;
  /** LAB-FIX-5 §3-2 — 조건 검사 표시(그때의 이름과 함께 · lib/lab/slotMarks). */
  ruleFlags?: RuleFlag[];
  /** LAB-FIX-5 §3-8 — 영상 · 이미지 찾기 상태. 새로고침해도 "제안 · 손볼 칸" 숫자가 남는다. */
  sourcing?: SourcingStates;
  /** LAB-FIX-5 §3-8 — 이미지를 못 찾은 칸(0부터). */
  imageNotFound?: number[];
}

/** 목록에 보여 줄 한 줄. */
export interface DraftSummary {
  id: string;
  title: string;
  updatedAtMs: number;
}

function stripUndefined<T extends object>(o: T): T {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined),
  ) as T;
}

/** 저장할 칸(hostUid·updatedAt 은 저장소가 붙인다). */
export function toDraftFields(s: DraftEditorState): Record<string, unknown> {
  return {
    schemaVersion: DRAFT_SCHEMA_VERSION,
    step: s.step,
    title: s.title,
    category: s.category,
    description: s.description,
    keywords: [...s.keywords],
    campaignSlug: s.campaignSlug,
    deadlineMs: s.deadlineMs,
    contestants: s.contestants.map((c) =>
      stripUndefined({ ...c, ...(c.imageSource ? { imageSource: stripUndefined({ ...c.imageSource }) } : {}) }),
    ),
    thumbnailPair: { ...s.thumbnailPair },
    // ENTRY-UNIT-1: 팀일 때만 싣는다. 개인(기본값)은 칸을 빼고 저장한다 — 읽을 때 빠진 칸 =
    // 개인이므로 뜻은 같고, 규칙이 배포되기 전(firestore.rules 는 main 병합 뒤에만 배포된다)
    // 에도 개인 초안 저장이 막히지 않는다. 팀→개인으로 되돌리면 통째 덮어쓰기라 칸이 사라진다.
    ...(s.entryUnit !== DEFAULT_ENTRY_UNIT ? { entryUnit: s.entryUnit } : {}),
    // D-90: 정해졌을 때만 싣는다(미정 = 칸 없음).
    ...(s.mediaKind ? { mediaKind: s.mediaKind } : {}),
    // LAB-FIX-4: 세 줄 중 하나라도 글자가 있을 때만 싣는다(비면 칸 없음 = 옛 모양).
    ...(aiBriefForSave(s.aiBrief) ? { aiBrief: { ...s.aiBrief } } : {}),
    ...(s.ruleFlags?.length ? { ruleFlags: s.ruleFlags.map((f) => ({ slot: f.slot, name: f.name, reason: f.reason })) } : {}),
    ...(s.sourcing && Object.keys(s.sourcing).length ? { sourcing: sourcingForSave(s.sourcing) } : {}),
    ...(s.imageNotFound?.length ? { imageNotFound: [...s.imageNotFound] } : {}),
  };
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;
const optStr = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

/** IMAGE-1 — 모르는 origin 이면 칸 전체를 버린다. 출처 주소는 문자열일 때만. */
function toImageSource(v: unknown): ContestantImageSource | undefined {
  if (!v || typeof v !== "object") return undefined;
  const r = v as Record<string, unknown>;
  if (!(ENTRY_IMAGE_ORIGINS as readonly unknown[]).includes(r.origin)) return undefined;
  return stripUndefined({
    origin: r.origin as EntryImageOrigin,
    sourceUrl: optStr(r.sourceUrl),
    sourcePage: optStr(r.sourcePage),
  });
}

function toContestant(raw: unknown): ContestantDraft {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const orientation =
    r.videoOrientation === "landscape" || r.videoOrientation === "portrait"
      ? (r.videoOrientation as EmbedOrientation)
      : undefined;
  return stripUndefined({
    name: str(r.name),
    nationality: str(r.nationality),
    affiliation: str(r.affiliation),
    imageSearchKeyword: str(r.imageSearchKeyword),
    videoId: typeof r.videoId === "string" ? r.videoId : undefined,
    videoStartSec: num(r.videoStartSec),
    videoEndSec: num(r.videoEndSec),
    videoSourceUrl: typeof r.videoSourceUrl === "string" ? r.videoSourceUrl : undefined,
    videoOrientation: orientation,
    videoFocusY: num(r.videoFocusY),
    videoTitle: optStr(r.videoTitle),
    videoChannel: optStr(r.videoChannel),
    imageUrl: optStr(r.imageUrl),
    imageThumbUrl: optStr(r.imageThumbUrl),
    imageStoragePath: optStr(r.imageStoragePath),
    imageSource: toImageSource(r.imageSource),
    imageWidth: num(r.imageWidth),
    imageHeight: num(r.imageHeight),
    imageAddedAt: num(r.imageAddedAt),
    imageFocusY: num(r.imageFocusY),
    // LAB-FIX-3 (D-89) — 손 넣기 표시 · 주소 기억. 모양이 다르면 버린다(옛 초안엔 없다).
    manualVideo: r.manualVideo === true ? true : undefined,
    manualVideoUrl: optStr(r.manualVideoUrl),
    manualImageUrl: optStr(r.manualImageUrl),
    // ENTRY-NAME 화면 PR A (D-170) — 이름 출처 · 찾은 영어 · 찾기 표시. 모양이 다르면 버린다.
    nameSource: r.nameSource === "ai" || r.nameSource === "paste" || r.nameSource === "manual" ? r.nameSource : undefined,
    officialEn: optStr(r.officialEn),
    nameLookup: toNameLookup(r.nameLookup),
  });
}

function toNameLookup(v: unknown): NameLookupMark | undefined {
  if (!v || typeof v !== "object") return undefined;
  const r = v as Record<string, unknown>;
  if (r.status === "found") return stripUndefined({ status: "found" as const, aiName: optStr(r.aiName) });
  if (r.status === "check" && (r.reason === "not-found" || r.reason === "mismatch" || r.reason === "kept-name")) {
    return { status: "check", reason: r.reason };
  }
  return undefined;
}

const SLOT_COUNT = 48;

function toPick(raw: unknown): PairPick {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const slot = (v: unknown) =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) < SLOT_COUNT ? (v as number) : null;
  const pos = (v: unknown) =>
    typeof v === "number" && v >= 0 && v <= 100 ? v : null;
  return {
    a: slot(r.a),
    b: slot(r.b),
    aPos: pos(r.aPos),
    bPos: pos(r.bPos),
    next: r.next === "b" ? "b" : EMPTY_PICK.next,
  };
}

/** 문서 → 편집기 상태. 초안이 아니면 null. 빠진 칸은 기본값(옛 문서 대비). */
export function fromDraftDoc(data: unknown): DraftEditorState | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (typeof d.hostUid !== "string") return null;
  const contestants = Array.isArray(d.contestants) ? d.contestants.map(toContestant) : [];
  return {
    step: d.step === 2 ? 2 : 1,
    title: str(d.title),
    category: str(d.category),
    description: str(d.description),
    keywords: Array.isArray(d.keywords)
      ? d.keywords.filter((k): k is string => typeof k === "string")
      : [],
    campaignSlug: str(d.campaignSlug),
    deadlineMs: num(d.deadlineMs) ?? 0,
    contestants,
    thumbnailPair: toPick(d.thumbnailPair),
    entryUnit: toEntryUnit(d.entryUnit),
    mediaKind: resolveMediaKind(d.mediaKind, contestants),
    aiBrief: readAiBrief(d.aiBrief),
    // 칸 표시 셋은 있을 때만 싣는다 — 옛 초안을 불러온 상태가 예전과 같은 모양이다(빈 값 = 없음).
    ...slotMarksFromDoc(d),
  };
}

function slotMarksFromDoc(d: Record<string, unknown>): Pick<DraftEditorState, "ruleFlags" | "sourcing" | "imageNotFound"> {
  const ruleFlags = readRuleFlags(d.ruleFlags);
  const sourcing = readSourcingStates(d.sourcing);
  const imageNotFound = readImageNotFound(d.imageNotFound);
  return {
    ...(ruleFlags.length ? { ruleFlags } : {}),
    ...(Object.keys(sourcing).length ? { sourcing } : {}),
    ...(imageNotFound.length ? { imageNotFound } : {}),
  };
}

/** 모르는 값·빠진 칸(옛 초안)은 개인. */
function toEntryUnit(v: unknown): EntryUnit {
  return typeof v === "string" && (ENTRY_UNITS as readonly string[]).includes(v)
    ? (v as EntryUnit)
    : DEFAULT_ENTRY_UNIT;
}

function contestantTouched(c: ContestantDraft): boolean {
  return (
    [c.name, c.nationality, c.affiliation, c.imageSearchKeyword].some((x) => x.trim() !== "") ||
    Boolean(c.videoId) ||
    Boolean(c.imageUrl)
  );
}

/**
 * 아무것도 입력하지 않은 상태 — 이때는 초안을 만들지 않는다(빈 초안이 목록을 채우지
 * 않게). 단계·마감은 기본값이 늘 있으므로 세지 않는다.
 */
export function isDraftBlank(s: DraftEditorState): boolean {
  return (
    s.title.trim() === "" &&
    s.category === "" &&
    s.description.trim() === "" &&
    s.keywords.length === 0 &&
    s.campaignSlug === "" &&
    // ENTRY-UNIT-1: 단위를 팀으로 바꾼 것도 입력이다(기본값 개인은 세지 않는다).
    s.entryUnit === DEFAULT_ENTRY_UNIT &&
    isAiBriefEmpty(s.aiBrief) &&
    !s.contestants.some(contestantTouched)
  );
}

export type DraftPhase = "loading" | "choose" | "edit";

/**
 * 열 때 불러온 초안 목록이 도착했을 때의 화면. **아직 불러오는 중일 때만** 정한다 —
 * 그사이 [새로 시작]을 눌렀으면 늦게 온 목록이 쓰던 편집기를 빼앗으면 안 된다.
 */
export function phaseAfterDraftList(current: DraftPhase, draftCount: number): DraftPhase {
  if (current !== "loading") return current;
  return draftCount > 0 ? "choose" : "edit";
}

/** 가장 최근에 저장한 초안이 위로. 쿼리에 orderBy 를 걸지 않는다(복합 색인 불필요). */
export function sortDraftsByUpdated<T extends { updatedAtMs: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

/**
 * 편집 중 [초안 목록] 펼치기 목록의 줄 (LAB-FIX-2 §3-5) — 최근 저장 순, 지금 초안 줄은 `current`
 * (표시만 하고 [열기]를 끈다). 지금 초안이 아직 저장 전이면(`currentId` null) 모두 열 수 있다.
 */
export function draftMenuRows<T extends DraftSummary>(
  list: readonly T[],
  currentId: string | null,
): Array<T & { current: boolean }> {
  return sortDraftsByUpdated([...list]).map((d) => ({ ...d, current: d.id === currentId }));
}
