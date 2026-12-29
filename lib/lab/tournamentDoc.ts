/**
 * Firestore payload builders for Publish (Domain 2 · The Lab, Step 3).
 *
 * Pure functions that turn operator input into the exact document shapes from
 * 부록 A. They own the write-time invariants (status='active', currentRound=1,
 * featured=false, exactly 48 contestants with 1-based order) so the component
 * just spreads `createdAt: serverTimestamp()` and commits a writeBatch.
 *
 * `createdAt` and `id` are intentionally NOT set here — serverTimestamp() and
 * doc ids are Firestore-side concerns the caller stamps, keeping these
 * functions deterministic and node-env testable.
 */
import { isValidCategory } from "@/lib/lab/categories";
import { validateTitle } from "@/lib/lab/titleValidation";
import { validateKeywords } from "@/lib/lab/keywordsValidation";
import { validateDeadline } from "@/lib/lab/deadlineValidation";
import { validateCampaignSlug } from "@/lib/lab/campaignSlugValidation";
import { LOOP_SECONDS } from "@/lib/embed/constants";
import type { MediaKind } from "@/lib/lab/mediaKind";
import { aiBriefForSave, type AiBrief } from "@/lib/lab/aiBrief";
import type { ContestantMedia, EmbedOrientation, EntryImage, EntryImageOrigin } from "@/lib/media/mediaSlot";
import {
  ENTRY_UNITS,
  TOTAL_CONTESTANTS,
  type Category,
  type EntryUnit,
  type Contestant,
  type LocalizedText,
  type Tournament,
} from "@/lib/types/tournament";

export interface TournamentInput {
  /** Flat original title (validated ≤50). Kept for back-compat reads. */
  title: string;
  /** Additive 3-language title (original in the source slot + translations). */
  titleI18n: LocalizedText;
  /** 3-language participant blurb (empty strings when the host skips it). */
  description: LocalizedText;
  /** Raw keyword chips — normalized + validated here (≥1, ≤12, each ≤30). */
  keywords: string[];
  category: Category;
  hostUid: string;
  /** Chosen deadline as epoch ms — must be strictly in the future. */
  deadlineMs: number;
  /**
   * 캠페인 이름표(선택). 입력칸이 이미 정규화한 값이 오지만 여기서 한 번 더
   * 검증한다 — 규칙 위반 값은 Tournament를 만들지 않는다(utm_campaign 오염 방지).
   */
  campaignSlug?: string;
  /**
   * 엔트리 단위(ENTRY-UNIT-1 · 원장 D-73). 빠지면 개인. 새 문서에는 늘 싣는다 —
   * 나중에 읽는 쪽이 "없음 = 개인" 추측을 할 필요가 2026-10-28 이전 문서뿐이 되게.
   */
  entryUnit?: EntryUnit;
  /** LAB-FIX-3 추가분(원장 D-90) — 대회 종류. 정해졌을 때만 문서에 싣는다(크라운 카드·무대가 쓸 수 있게). */
  mediaKind?: MediaKind;
  /** LAB-FIX-4 "AI에게 알려 줄 내용". 세 줄 중 글자가 있을 때만 문서에 싣는다(팬 화면은 읽지 않는다). */
  aiBrief?: AiBrief;
}

/** A Tournament doc minus the Firestore-owned `id` and `createdAt`. */
export type TournamentDocData = Omit<Tournament, "id" | "createdAt">;

/**
 * Operator-editable Contestant row before order/tournamentId are assigned.
 *
 * LAB-EV-1: the video fields are OPTIONAL and ADDITIVE — 발행 시 기존 `media`
 * 그레일에 실린다(병렬 스키마를 만들지 않는다 — buildContestantDocs).
 *
 * LAB-UX-1 PR-2: `imageUrl` 칸이 사라졌다. 실데이터 528건 중 0건이 채워져 있었고,
 * Contestant의 그림은 이제 전부 영상 썸네일에서 나온다(contestantThumbnail).
 */
export interface ContestantDraft {
  name: string;
  /** ISO 3166-1 alpha-2 (KR·JP…). 표시는 displayRegion이 언어별로 편다. */
  nationality: string;
  /** 소속(그룹·팀·채널) — PR-2 신설. 직책(position)을 대체한다. */
  affiliation: string;
  imageSearchKeyword: string;
  /** 11자 YouTube id — 검수기(LAB-EV-1)가 채운다. */
  videoId?: string;
  /** 루프 시작 초. */
  videoStartSec?: number;
  /** 루프 끝 초 (기본 start+LOOP_SECONDS = 15 · D-12). */
  videoEndSec?: number;
  /** [원본 열기]·출처 칩이 가리키는 watch URL (ADR-EV-3). */
  videoSourceUrl?: string;
  /** ARENA-1 (D-11) — 영상 비율. 비우면 가로. */
  videoOrientation?: EmbedOrientation;
  /** ARENA-1 (D-11) — 세로 영상 잘림 기준 0~100 (비우면 40). */
  videoFocusY?: number;
  /** IMAGE-1 — 검수·소싱 때 받은 영상 제목·채널(이름↔영상 불일치 배지의 재료). */
  videoTitle?: string;
  videoChannel?: string;
  /** IMAGE-1 (D-77) — 그림(우리 Storage 복사본). 발행 때 media.image 로 옮겨진다. */
  imageUrl?: string;
  imageThumbUrl?: string;
  imageStoragePath?: string;
  imageSource?: ContestantImageSource;
  imageWidth?: number;
  imageHeight?: number;
  imageAddedAt?: number;
  /** 무대 16:9 자르기 기준 0~100(비우면 40). */
  imageFocusY?: number;
  /**
   * LAB-FIX-3 (원장 D-89) — 칸의 [영상]으로 손으로 넣은 영상이면 true(수동 칸 판정). 자동 길이 새 영상을
   * 넣으면 빠진다. 초안에만 있다 — 발행 문서(buildContestantDocs)는 이 칸들을 싣지 않는다.
   */
  manualVideo?: boolean;
  /** 칸의 [영상]·[이미지]에 마지막으로 넣은 주소(주소 기억 · 초안에만). */
  manualVideoUrl?: string;
  manualImageUrl?: string;
  /**
   * ENTRY-NAME 화면 PR A (원장 D-170) — 이름이 어디서 왔나. ai = AI 채우기 · paste = 링크 붙여넣기 · manual = 사람이 쓰거나 고침.
   * 없으면(옛 초안) 덮지 않는 쪽(manual)으로 본다. 초안에만 있다.
   */
  nameSource?: NameSource;
  /** 공식 이름 찾기로 찾은 영어 이름(발행 때 nameI18n.en · es). 초안에만 있다. */
  officialEn?: string;
  /** 공식 이름 찾기 결과 표시(배지) — 찾음(바꿨으면 AI가 쓴 이름) · 확인 필요(까닭). 이름을 손으로 고치면 빠진다. */
  nameLookup?: NameLookupMark;
}

export type NameSource = "ai" | "paste" | "manual";
export type NameLookupMark =
  | { status: "found"; aiName?: string }
  | { status: "check"; reason: "not-found" | "mismatch" | "kept-name" };

export interface ContestantImageSource {
  origin: EntryImageOrigin;
  sourceUrl?: string;
  sourcePage?: string;
}

/** A Contestant doc minus the Firestore-owned `id`. */
export type ContestantDocData = Omit<Contestant, "id">;

export function buildTournamentDoc(
  input: TournamentInput,
  validCategoryIds: readonly string[],
  nowMs: number,
): TournamentDocData {
  const title = validateTitle(input.title);
  if (!title.isValid) {
    throw new Error("Tournament 제목이 유효하지 않습니다 (1~50자).");
  }
  // TX-0: category validity is data-driven — the caller passes the ids loaded
  // from the `categories` collection (never a hard-coded tuple). This is the
  // AUTHORITATIVE membership check: a Tournament can only be created with a
  // known category id, so a bad category never becomes a real Tournament.
  if (!isValidCategory(input.category, validCategoryIds)) {
    throw new Error(`유효하지 않은 카테고리: ${String(input.category)}`);
  }
  if (!input.hostUid) {
    throw new Error("hostUid가 필요합니다.");
  }
  const keywords = validateKeywords(input.keywords);
  if (!keywords.isValid) {
    throw new Error("키워드는 1~12개, 각 30자 이하여야 합니다.");
  }
  const deadline = validateDeadline(input.deadlineMs, nowMs);
  if (!deadline.isValid) {
    throw new Error("Tournament Deadline은 미래 시각이어야 합니다.");
  }
  const entryUnit = input.entryUnit ?? "individual";
  if (!ENTRY_UNITS.includes(entryUnit)) {
    throw new Error(`유효하지 않은 엔트리 단위: ${String(input.entryUnit)}`);
  }
  const slug = validateCampaignSlug(input.campaignSlug ?? "");
  if (!slug.isValid) {
    throw new Error("캠페인 이름표는 소문자 영문·숫자·밑줄(_)만 쓸 수 있습니다.");
  }

  return {
    title: title.value,
    titleI18n: input.titleI18n,
    description: input.description,
    keywords: keywords.values,
    category: input.category,
    status: "active",
    hostUid: input.hostUid,
    // Pure/testable value — the caller stamps the real Firestore Timestamp
    // (Timestamp.fromMillis) just as it stamps createdAt: serverTimestamp().
    tournamentDeadline: input.deadlineMs,
    currentRound: 1,
    totalContestants: TOTAL_CONTESTANTS,
    settings: { aiNews: false, multiLang: false, showRanking: true },
    featured: false,
    entryUnit,
    // Firestore rejects undefined — carry the field only when the host set one.
    ...(slug.isEmpty ? {} : { campaignSlug: slug.value }),
    ...(input.mediaKind ? { mediaKind: input.mediaKind } : {}),
    ...(input.aiBrief && aiBriefForSave(input.aiBrief) ? { aiBrief: aiBriefForSave(input.aiBrief) } : {}),
  };
}

/**
 * LAB-EV-1 W6 — 영상이 붙은 draft를 기존 `media` 그레일(ND-1 §3 #12)에 싣는다.
 *
 * 킥은 flat 필드(videoId·videoStartSec…)를 적었지만, 같은 개념의 저장소가 이미
 * `media.embed`로 존재한다(MediaSlot이 그걸 읽어 파사드를 렌더한다). 병렬 스키마를
 * 하나 더 만들면 "검수기는 채웠는데 카드는 못 읽는" 두 진실이 생기므로, **추가만**
 * 한다는 RULE 2에 맞춰 EmbedMedia를 확장해 재사용한다. Contestant를 읽는 기존
 * 코드는 전부 무영향(media 부재 = image).
 */
function imageOf(d: ContestantDraft): EntryImage | undefined {
  if (!d.imageUrl) return undefined;
  const src = d.imageSource;
  return {
    url: d.imageUrl,
    thumbUrl: d.imageThumbUrl ?? d.imageUrl,
    storagePath: d.imageStoragePath ?? "",
    origin: src?.origin ?? "upload",
    width: d.imageWidth ?? 0,
    height: d.imageHeight ?? 0,
    addedAt: d.imageAddedAt ?? 0,
    // Firestore는 undefined를 거부한다 — 있을 때만 싣는다.
    ...(src?.sourceUrl ? { sourceUrl: src.sourceUrl } : {}),
    ...(src?.sourcePage ? { sourcePage: src.sourcePage } : {}),
    ...(typeof d.imageFocusY === "number" ? { focusY: d.imageFocusY } : {}),
  };
}

/** IMAGE-1: 영상이 있으면 type embed(그림도 함께 싣는다), 그림만 있으면 type image. */
function mediaOf(d: ContestantDraft): ContestantMedia | undefined {
  const image = imageOf(d);
  if (!d.videoId) return image ? { type: "image", image } : undefined;
  return {
    ...(image ? { image } : {}),
    type: "embed",
    embed: {
      videoId: d.videoId,
      start: d.videoStartSec ?? 0,
      end: d.videoEndSec ?? (d.videoStartSec ?? 0) + LOOP_SECONDS,
      sourceUrl: d.videoSourceUrl ?? "",
      // ARENA-1 — 운영자가 손댄 경우에만 싣는다(Firestore는 undefined를 거부한다).
      ...(d.videoOrientation ? { orientation: d.videoOrientation } : {}),
      ...(typeof d.videoFocusY === "number" ? { focusY: d.videoFocusY } : {}),
    },
  };
}

/**
 * `nameI18n` (NAME-I18N-1 · 원장 D-61) — 발행 때 AI가 받은 이름 3언어, drafts 와 같은 순서.
 * 넘기지 않으면 필드 자체를 싣지 않는다(옛 호출과 같은 모양). `name`(한글 정본)은 그대로다.
 */
export function buildContestantDocs(
  tournamentId: string,
  hostUid: string,
  drafts: ContestantDraft[],
  nameI18n?: LocalizedText[],
): ContestantDocData[] {
  if (drafts.length !== TOTAL_CONTESTANTS) {
    throw new Error(
      `정확히 ${TOTAL_CONTESTANTS}명이 필요합니다 (받음: ${drafts.length}).`,
    );
  }
  // 길이가 다르면 이름이 다른 사람에게 붙는다 — 발행을 막는 편이 낫다.
  if (nameI18n && nameI18n.length !== drafts.length) {
    throw new Error(`이름 3언어 ${nameI18n.length}개 ≠ 엔트리 ${drafts.length}명.`);
  }
  return drafts.map((d, i) => {
    const media = mediaOf(d);
    return {
      tournamentId,
      hostUid,
      order: i + 1,
      name: d.name,
      nationality: d.nationality ?? "",
      // Firestore는 undefined를 거부한다. 한 칸이라도 undefined면 writeBatch가
      // 통째로 실패해 Tournament가 아예 안 만들어진다 — 빈 문자열로 눌러 둔다.
      affiliation: d.affiliation ?? "",
      imageSearchKeyword: d.imageSearchKeyword ?? "",
      // undefined 필드를 그대로 넘기면 Firestore가 거부한다 — 있을 때만 싣는다.
      ...(media ? { media } : {}),
      ...(nameI18n ? { nameI18n: nameI18n[i] } : {}),
    };
  });
}
