/**
 * TournamentCreator — the Lab's 5-step create flow container (B-2 개편).
 *
 *   STEP 1: 제목 + 카테고리 + 설명(선택) + 키워드(필수·✨AI) + Deadline → [다음]
 *           (다음 활성 = ①②④⑤ 충족, AI 성공 여부와 무관 — 핵심 AC#1)
 *   STEP 2: 결과물 2버튼([🎬 동영상 생성]·[🖼 이미지 생성]) + 48칸 그리드 → Publish
 *           (writeBatch: Tournament + 48 Contestants, atomic — trap #6)
 *
 * LAB-UX-1(2026-08-23)에서 STEP 2의 **순서를 화면이 갖게** 됐다. 예전에는 부품
 * 버튼 네 개(AI 48명 · 빈칸만 AI · 검수기 · 자동 소싱)가 늘어서 있었고 운영자가
 * 매번 순서를 기억해야 했다. 이제 체인이 그 순서를 소유한다:
 *   🎬 = aiFillContestants → (쿼터 확인) → autoSourceVideos ×N배치 → 검수 배지
 *   🖼 = aiFillContestants → 검수 배지 (search 콜 0)
 * 새 서버 API는 없다(R2) — 기존 콜러블을 클라이언트가 순서대로 부를 뿐이다.
 *
 * All gates/validation are the tested lib (validateTitle, isStep1Ready,
 * buildTournamentDoc …); this component is orchestration + Firebase wiring.
 * title·description are translated once at publish (translateTournamentMeta) and
 * stored additively (title stays the flat original — back-compat). §8 analytics
 * fire at each milestone.
 *
 * EDITOR-FIX-1(2026-10-17): 편집 내용은 서버 초안(`tournamentDrafts`)으로 자동 저장된다
 * — 입력이 멈춘 뒤 DRAFT_SAVE_DELAY_MS · 단계 이동 · AI 호출 직전 · 탭을 떠날 때.
 * 열 때 내 초안이 있으면 [이어서 만들기] 목록이 먼저 뜬다. 발행이 성공하면 같은
 * writeBatch 에서 초안이 지워진다(publishBatch.ts).
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { collection, doc, serverTimestamp, Timestamp } from "firebase/firestore";
import { getDb, getFunctionsInstance } from "@/lib/firebase";
import { useAuthStore } from "@/lib/authStore";
import { showToast } from "@/lib/toast";
import { track } from "@/lib/analytics";
import {
  buildTournamentDoc,
  buildContestantDocs,
  type ContestantDraft,
} from "@/lib/lab/tournamentDoc";
import { isStep1NextReady, isStep1Ready } from "@/lib/lab/step1Ready";
import { effectiveExtra, extraForUnit, extraLabelKey, isExtraOption } from "@/lib/lab/extraInfo";
import { KEYWORDS_MAX, mergeKeywords } from "@/lib/lab/keywordsValidation";
import { presetDeadlineMs, DEFAULT_DEADLINE_DAYS } from "@/lib/lab/deadlineValidation";
import { translateMeta } from "@/lib/lab/translateMeta";
import { translateNames } from "@/lib/lab/translateNames";
import { loadCategories } from "@/lib/taxonomy/loadCategories";
import { categoryIds, type CategoryDoc } from "@/lib/taxonomy/category";
import { DEFAULT_ENTRY_UNIT, TOTAL_CONTESTANTS, type EntryUnit } from "@/lib/types/tournament";
import { EMPTY_AI_BRIEF, aiBriefForSave, applySuggestedBrief, type AiBrief } from "@/lib/lab/aiBrief";
import {
  activeRuleFlags,
  ruleFlagsFromReply,
  rulesCheckEntries,
  shouldCheckRules,
  type RuleFlag,
} from "@/lib/lab/slotMarks";
import {
  applyVideoAssignments,
  clearVideo,
  reframeDraft,
  retimeDraft,
} from "@/lib/lab/videoDraft";
import type { EmbedOrientation } from "@/lib/media/mediaSlot";
import {
  applySourcingResults,
  buildSourcingTargets,
  chainTargets,
  collectExcludedVideoIds,
  dropSourcingStates,
  toSourcingStates,
  type SourcingStates,
} from "@/lib/lab/sourcingDraft";
import {
  autoSourceVideos,
  previewSourcingQuota,
  refreshSlotVideo,
  runSourcingBatches,
  type SourcingQuotaPreview,
} from "@/lib/lab/autoSource";
import { deriveReviewFlags } from "@/lib/lab/reviewFlags";
import {
  applyExtractions,
  blankSlotIndexes,
  type ExtractedContestant,
} from "@/lib/lab/pasteExtract";
import { step2Counters } from "@/lib/lab/step2Counters";
import { applyContestantPatch, namePatchDropsBadge } from "@/lib/lab/nameEdits";
import { applyLookupResults, callLookupOfficialNames, runNameLookup, summarizeLookup } from "@/lib/lab/officialNames";
import { getNameLookupSettings, type NameLookupSettings } from "@/lib/lab/nameLookupSettings";
import { inspectErrorCode, validateYouTubeLinks } from "@/lib/lab/inspectYouTube";
import { extractContestantsFromVideos } from "@/lib/lab/extractContestants";
import { inspectErrorMessage, verdictMessages, type Message } from "@/lib/lab/embedMessages";
import { addManualVideo, removeManualVideo, runManualVideoAdd } from "@/lib/lab/manualMedia";
import { isMediaPublishable, type MediaKind } from "@/lib/lab/mediaKind";
import { sourcingErrorMessage } from "@/lib/lab/sourcingMessages";
import type { SlotAssignment } from "@/lib/embed/parseBatch";
import type { LinkVerdict } from "@/lib/embed/verdict";
import type { SourcingBatchSummary, SourcingTarget } from "@/lib/embed/sourcing/types";
import { useT } from "@/lib/i18n/useT";
import { buildPublishBatch } from "@/lib/lab/publishBatch";
import { publishWithImages } from "@/lib/lab/publishImages";
import { callCleanupEntryImages, callFinalizeEntryImages, callImportEntryImage } from "@/lib/lab/entryImageCalls";
import {
  assignToEmptySlots,
  carryUnnamedImage,
  clearImageFields,
  filledForAssignment,
  uploadStillCurrent,
  ENTRY_IMAGE_CLIENT,
  fieldsFromImport,
  nameCandidate,
  naturalSortFiles,
  slotHasImage,
  type ImageFields,
} from "@/lib/lab/entryImages";
import { deleteEntryImageFiles, uploadEntryImageFile } from "@/lib/lab/uploadEntryImage";
import { mismatchSlots } from "@/lib/lab/nameVideoMismatch";
import { MakingManualDialog } from "./MakingManualDialog";
import { ClearAllDialog } from "./ClearAllDialog";
import { clearAllSlots, clearSlot, slotHasAnything } from "@/lib/lab/slotClear";
import { PublishConfirmDialog } from "./PublishConfirmDialog";
import { scrollToSlot } from "./ContestantGrid";
import { FAIL_KEY, type ImportFailure } from "./ContestantEditor";
import { ImageLinksModal, type ImageLineFailure } from "./ImageLinksModal";
import {
  applyImageResults,
  assignImageLines,
  imageRefreshVisible,
  imageSearchFailureKind,
  imageTargets,
  parseImageLines,
  runImageChunks,
  usedImageUrls,
  type ImageChunkSummary,
  type ImageTarget,
  type SlotImageResult,
} from "@/lib/lab/imageSourcing";
import { callAutoSourceImages } from "@/lib/lab/imageSourceCalls";
import { createDraftAutosaver, type AutosaveStatus } from "@/lib/lab/draftAutosaver";
import { deleteDraft, listMyDrafts, loadDraft, newDraftId, saveDraft } from "@/lib/lab/draftStore";
import {
  isDraftBlank,
  phaseAfterDraftList,
  type DraftEditorState,
  type DraftPhase,
  type DraftSummary,
} from "@/lib/lab/tournamentDraft";
import {
  EMPTY_PICK,
  isPickComplete,
  pairSlotUsable,
  pickSlot,
  prunePick,
  publishPair,
  setPickPos,
  type PairPick,
  type PairSide,
} from "@/lib/thumbnail/pick";
import { isValidVideoId } from "@/lib/embed/youtubeUrl";
import { lab } from "./theme";
import { DraftStatus } from "./DraftStatus";
import { DraftPicker } from "./DraftPicker";
import { DraftMenu } from "./DraftMenu";
import { SourcingQuotaDialog } from "./SourcingQuotaDialog";
import { YouTubeInspectorModal } from "./YouTubeInspectorModal";
import { SlotVideoTuner } from "./SlotVideoTuner";
import { ImageCheckDialog } from "./ImageCheckDialog";
import { TitleInput } from "./TitleInput";
import { CampaignSlugInput } from "./CampaignSlugInput";
import { CategorySelect } from "./CategorySelect";
import { AiBriefPanel } from "./AiBriefPanel";
import { DescriptionInput } from "./DescriptionInput";
import { KeywordChips } from "./KeywordChips";
import { DeadlinePicker } from "./DeadlinePicker";
import { Step2Summary } from "./Step2Summary";
import { ContestantGrid } from "./ContestantGrid";
import { GeneratePanel, type ChainStage } from "./GeneratePanel";
import { PublishButton } from "./PublishButton";
import { PairPanel } from "./PairPanel";
import { TournamentList } from "./TournamentList";
import { NameBudgetField } from "./NameBudgetField";

type AiSuggestion = {
  name: string;
  /** ISO 3166-1 alpha-2 — 서버가 정규화해서 준다(normalizeCountry). */
  nationality: string;
  /** 소속(그룹·팀·채널) — PR-2 신설 필드. */
  affiliation?: string;
  /**
   * @deprecated 옛 계약. **배포 순서 때문에 남겨 둔다**: 프론트는 머지 즉시
   * Vercel로 나가지만 functions는 사람이 따로 배포한다. 그 창 동안 배포된 옛
   * 함수는 `position`으로 답하고, 그때 affiliation이 undefined가 되면
   * Firestore가 undefined를 거부해 **발행이 통째로 실패한다**(E2E가 잡았다).
   */
  position?: string;
  imageSearchKeyword: string;
};

/**
 * 입력이 멈춘 뒤 저장까지 기다리는 시간. 1.5초 — 한 낱말을 치는 사이 쉼(보통 1초 안)
 * 에는 저장하지 않고, 손을 뗀 뒤엔 곧 저장된다. 새로고침으로 잃을 수 있는 입력은
 * 최대 이만큼이다(탭을 떠날 때는 즉시 저장을 한 번 더 시도한다). 한 문서에 1초에
 * 1회 남짓이라는 Firestore 쓰기 권장 속도 안에도 든다.
 */
const DRAFT_SAVE_DELAY_MS = 1500;
/** 공식 이름 찾기가 끝난 뒤 마지막 진행 숫자(48/48)를 보여 두는 시간. */
const PROGRESS_LINGER_MS = 1200;
/** LAB-FIX-6 3-5 — STEP 1 내용 폭. STEP 2(엔트리 칸, 가로 전체)를 출발점으로 1440 폭에서 한 줄 칸이 읽기 좋은 값. */
const STEP1_MAX_WIDTH = 880;

function emptyDraft(): ContestantDraft {
  return {
    name: "",
    nationality: "",
    affiliation: "",
    imageSearchKeyword: "",
  };
}

function toDraft(c: AiSuggestion): ContestantDraft {
  return {
    name: c.name ?? "",
    nationality: c.nationality ?? "",
    // 새 키 우선, 없으면 옛 키, 그래도 없으면 빈 문자열 — 어떤 경우에도
    // undefined를 만들지 않는다(Firestore 거부 → 발행 실패).
    affiliation: c.affiliation ?? c.position ?? "",
    imageSearchKeyword: c.imageSearchKeyword ?? "",
    // ENTRY-NAME 화면 PR A (D-170) — AI 가 쓴 이름. 공식 이름 찾기가 근거로 바꿀 수 있는 칸.
    nameSource: "ai",
  };
}

/** IMAGE-1 PR 2 — 찾은 칸 = "제안" 배지(영상과 같은 뜻). */
function foundStates(results: readonly SlotImageResult[]): SourcingStates {
  const out: SourcingStates = {};
  for (const r of results) if (r.ok) out[r.slot] = { status: "suggested" };
  return out;
}

/** 못 찾은 칸 — 화면 배지는 없고(칸 아래 이유 줄), "손볼 칸"을 셀 때만 쓴다. */
function notFoundStates(results: readonly SlotImageResult[]): SourcingStates {
  const out: SourcingStates = {};
  for (const r of results) if (!r.ok) out[r.slot] = { status: "manual" };
  return out;
}

function withNotFound(states: SourcingStates, notFound: ReadonlySet<number>): SourcingStates {
  if (notFound.size === 0) return states;
  const out: SourcingStates = { ...states };
  notFound.forEach((i) => {
    if (!out[i]) out[i] = { status: "manual" };
  });
  return out;
}

function markNotFound(prev: ReadonlySet<number>, chunk: readonly SlotImageResult[]): ReadonlySet<number> {
  const next = new Set(prev);
  for (const r of chunk) {
    // "세로 400px 이상인 그림을 찾지 못했어요"는 정말 못 찾은 칸에만 — Brave 오류 칸은 문구 16(알림)으로 알린다.
    if (r.ok || r.reason !== "not-found") next.delete(r.slot);
    else next.add(r.slot);
  }
  return next;
}

function withoutSlots(prev: ReadonlySet<number>, slots: readonly number[]): ReadonlySet<number> {
  if (!slots.some((i) => prev.has(i))) return prev;
  const next = new Set(prev);
  for (const i of slots) next.delete(i);
  return next;
}

export function TournamentCreator(): JSX.Element {
  const { t, lang } = useT();
  const uid = useAuthStore((s) => s.user?.uid) ?? "";
  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>("");
  const [categories, setCategories] = useState<CategoryDoc[]>([]);
  const [description, setDescription] = useState("");
  // ENTRY-UNIT-1 (원장 D-73) — 엔트리 48개가 사람인가 그룹인가. AI 채우기가 따른다.
  const [entryUnit, setEntryUnit] = useState<EntryUnit>(DEFAULT_ENTRY_UNIT);
  // LAB-FIX-3 추가분(원장 D-90) — 대회 종류. 처음 누른 생성 버튼이 정하고, 바꾸려면 새로 시작한다.
  const [mediaKind, setMediaKind] = useState<MediaKind | null>(null);
  // LAB-FIX-4 (원장 결정 A) — "AI에게 알려 줄 내용" 세 줄. 세 AI 일이 맨 위 규칙으로 받는다.
  const [aiBrief, setAiBrief] = useState<AiBrief>(EMPTY_AI_BRIEF);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [campaignSlug, setCampaignSlug] = useState("");
  // Stable reference "now" for this create session (presets + gate use it).
  const [nowMs] = useState(() => Date.now());
  const [deadlineMs, setDeadlineMs] = useState(() =>
    presetDeadlineMs(Date.now(), DEFAULT_DEADLINE_DAYS),
  );
  const [contestants, setContestants] = useState<ContestantDraft[]>([]);
  const [filling, setFilling] = useState(false);
  const [keywordBusy, setKeywordBusy] = useState(false);
  const [briefBusy, setBriefBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [listRefresh, setListRefresh] = useState(0);
  // LAB-EV-1: 검수기 모달 + 슬롯 미세조정(열린 슬롯 index, 닫힘이면 null).
  const [inspectorOpen, setInspectorOpen] = useState(false);
  // IMAGE-1 PR 2 — 이미지 검색이 못 찾은 칸(문구 6) · [새 이미지 찾기] 중인 칸 · 주소 여러 줄 창.
  const [imageNotFound, setImageNotFound] = useState<ReadonlySet<number>>(new Set());
  const [imageRefreshingIndex, setImageRefreshingIndex] = useState<number | null>(null);
  const [imageLinksOpen, setImageLinksOpen] = useState(false);
  const [tuningIndex, setTuningIndex] = useState<number | null>(null);
  // IMAGE-1 PR 3 (원장 D-92) — 그림 확인 창이 열린 칸.
  const [checkingImageIndex, setCheckingImageIndex] = useState<number | null>(null);
  // IMAGE-1 — 그림 올리는 중인 칸 · 매뉴얼 창 · 발행 확인창.
  const [busyImage, setBusyImage] = useState<ReadonlySet<number>>(() => new Set());
  const [manualOpen, setManualOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // LAB-FIX-4 결정 C — [모두 비우기] 확인 창.
  const [clearAllOpen, setClearAllOpen] = useState(false);
  // LAB-FIX-4 리뷰 ② — 칸마다 "비운 횟수". [영상] 넣기를 기다리는 사이 ✕ · [모두 비우기]가 눌리면 늦게 온 결과를 버린다.
  const clearEpochRef = useRef<number[]>(Array.from({ length: TOTAL_CONTESTANTS }, () => 0));
  const imageFilesRef = useRef<HTMLInputElement>(null);
  // 리뷰 I-1 — 올리는 중인 칸(렌더를 기다리지 않는 즉시 값)과 최신 칸 목록.
  const reservedSlotsRef = useRef<Set<number>>(new Set());
  const contestantsRef = useRef<ContestantDraft[]>([]);
  // LAB-EV-2: 슬롯별 소싱 배지(제안·수동 필요·실존 의심). 화면 전용 — 발행되지 않는다.
  const [sourcingStates, setSourcingStates] = useState<SourcingStates>({});
  // LAB-FIX-5 §3-2 — 채운 뒤 "고르는 조건" 다시 검사가 표시한 칸(그때의 이름과 함께 · 초안에 저장).
  const [ruleFlags, setRuleFlags] = useState<RuleFlag[]>([]);
  const [rulesChecking, setRulesChecking] = useState(false);
  // 이번 화면에서 검사가 끝났는지 — 요약 글("칸 {n}개를 표시했습니다")은 검사 뒤 · 표시가 남아 있을 때 보인다.
  const [rulesChecked, setRulesChecked] = useState(false);
  // THUMB-1 대표 매치 — 그리드 칸 번호(0~47) 두 개 + 위치 값. 둘 다 골라야 게시된다.
  const [pairPick, setPairPick] = useState<PairPick>(EMPTY_PICK);
  const [refreshingIndex, setRefreshingIndex] = useState<number | null>(null);
  // LAB-UX-1: 결과물 체인([🎬 동영상 생성] = 채우기→소싱→검수). 단계와 진행률은
  // 버튼 하나가 다 보여준다 — 부품 버튼이 사라졌으므로 여기가 유일한 창구다.
  const [chainStage, setChainStage] = useState<ChainStage | null>(null);
  const [sourceProgress, setSourceProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [quotaPreview, setQuotaPreview] = useState<SourcingQuotaPreview | null>(null);
  // 다이얼로그 [소싱 시작]이 눌릴 때 쓸 재료. 확인 창을 사이에 두고 넘어가야 해서
  // state가 아니라 ref다 — 렌더를 한 번 더 돌릴 이유가 없고, 체인 안에서 읽는
  // 값이 화면 상태보다 항상 최신이어야 한다(setContestants는 비동기다).
  const pendingRun = useRef<{ targets: SourcingTarget[]; drafts: ContestantDraft[] } | null>(
    null,
  );
  // ENTRY-NAME 화면 PR A (원장 D-170) — 공식 이름 찾기. AI 채우기가 채운 칸을 체인(영상 · 그림 찾기)이 끝나면 찾는다 —
  // 영상 제목이 붙은 뒤라야 "영상 제목 먼저" 맞대기(D-170 보탬 2)가 돈다.
  const pendingNameLookup = useRef<number[] | null>(null);
  const [nameLookupProgress, setNameLookupProgress] = useState<{ done: number; total: number } | null>(null);
  const [nameLookupSettings, setNameLookupSettings] = useState<NameLookupSettings | null>(null);
  useEffect(() => {
    let alive = true;
    void getNameLookupSettings().then((v) => {
      if (alive && v) setNameLookupSettings(v);
    });
    return () => {
      alive = false;
    };
  }, []);
  // 체인이 끝나면(성공 · 취소 · 실패 모두) 채운 칸을 찾는다.
  useEffect(() => {
    if (chainStage !== null || !pendingNameLookup.current) return;
    const indexes = pendingNameLookup.current;
    pendingNameLookup.current = null;
    void startNameLookup(indexes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainStage]);

  // EDITOR-FIX-1 — 초안. "choose" = 이어서 만들기 목록, "edit" = 편집기.
  const [phase, setPhase] = useState<DraftPhase>("loading");
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [saveStatus, setSaveStatus] = useState<AutosaveStatus | null>(null);
  // 처음 저장할 때 정한다 — 아무것도 안 친 편집기는 문서를 만들지 않는다.
  const draftIdRef = useRef<string | null>(null);
  const uidRef = useRef(uid);
  uidRef.current = uid;
  // 마지막으로 저장을 맡긴 내용. 같은 내용을 다시 쓰지 않는다(초안을 열기만 해도
  // "마지막 저장"이 바뀌면 목록 순서가 거짓말을 한다).
  const lastQueuedRef = useRef<string>("");
  const prevStepRef = useRef(step);
  const [autosaver] = useState(() =>
    createDraftAutosaver<DraftEditorState>({
      delayMs: DRAFT_SAVE_DELAY_MS,
      onStatus: setSaveStatus,
      save: async (state) => {
        const db = getDb();
        if (!draftIdRef.current) draftIdRef.current = newDraftId(db);
        await saveDraft(db, draftIdRef.current, uidRef.current, state);
      },
    }),
  );
  const editorState: DraftEditorState = {
    step,
    title,
    category,
    description,
    keywords,
    campaignSlug,
    deadlineMs,
    contestants,
    thumbnailPair: pairPick,
    entryUnit,
    mediaKind,
    aiBrief,
    // LAB-FIX-5 §3-2 · §3-8 — 새로고침해도 표시와 "제안 · 손볼 칸" 숫자가 남는다.
    ruleFlags,
    sourcing: sourcingStates,
    imageNotFound: Array.from(imageNotFound).sort((a, b) => a - b),
  };

  /**
   * 검수 배지 두 종(중복 의심·이름↔힌트 불일치)은 그리드 상태에서 **파생**된다.
   * 채우기 응답에 실어오지 않는 이유는 reviewFlags.ts 머리주석에 있다 — 운영자가
   * 이름을 고치는 순간 판정이 따라 움직여야 한다.
   */
  const reviewFlags = useMemo(
    () =>
      deriveReviewFlags(
        Array.from({ length: TOTAL_CONTESTANTS }, (_, i) => {
          const d = contestants[i];
          return {
            name: d?.name ?? "",
            affiliation: d?.affiliation ?? "",
            imageSearchKeyword: d?.imageSearchKeyword ?? "",
          };
        }),
        // LAB-FIX-4 §3-4 — 그 외 대회는 이름 + 덧붙이는 정보가 같을 때만 겹침.
        { nameWithExtra: entryUnit === "other" },
      ),
    [contestants, entryUnit],
  );
  // THUMB-1: 대표 매치로 고를 수 있는 칸 = 영상이 있는 칸(썸네일은 영상 포스터다).
  // 고른 칸의 영상이 빠지면 그 쪽을 비운다 — 게시 전에는 자동 대체가 없다(킥 §4-1).
  // IMAGE-1: 그림 엔트리도 고를 수 있다(표지는 600 사본 · 가로로 본다).
  const slotUsable = (slot: number) => pairSlotUsable(contestants[slot]);
  const slotOrientation = (slot: number): EmbedOrientation =>
    isValidVideoId(contestants[slot]?.videoId ?? "") && contestants[slot]?.videoOrientation === "portrait"
      ? "portrait"
      : "landscape";
  useEffect(() => {
    setPairPick((p) => prunePick(p, slotUsable));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- slotUsable 은 contestants 만 본다
  }, [contestants]);

  const activeRules = useMemo(() => activeRuleFlags(ruleFlags, contestants), [ruleFlags, contestants]);
  const counters = step2Counters(
    contestants,
    withNotFound(sourcingStates, imageNotFound),
    reviewFlags,
    TOTAL_CONTESTANTS,
    activeRules,
  );

  // TX-0: categories are DATA — fetch the `categories` collection once (module
  // cached) and drive the dropdown + the data-driven validation from it.
  const validCategoryIds = categoryIds(categories);
  useEffect(() => {
    let alive = true;
    void loadCategories().then((cats) => {
      if (alive) setCategories(cats);
    });
    return () => {
      alive = false;
    };
  }, []);

  // 열 때: 내 초안이 있으면 목록부터.
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    listMyDrafts(getDb(), uid)
      .then((list) => {
        if (!alive) return;
        setDrafts(list);
        setPhase((p) => phaseAfterDraftList(p, list.length));
      })
      .catch(() => {
        if (!alive) return;
        showToast(t("lab.draft.listFail"), "error");
        setPhase((p) => phaseAfterDraftList(p, 0));
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때 한 번
  }, [uid]);

  // 자동 저장 — 내용이 바뀌면 디바운스, 단계가 바뀌면 즉시.
  const editorJson = JSON.stringify(editorState);
  useEffect(() => {
    if (phase !== "edit" || !uid) return;
    const stepChanged = prevStepRef.current !== step;
    prevStepRef.current = step;
    if (editorJson === lastQueuedRef.current) return;
    if (!draftIdRef.current && isDraftBlank(editorState)) return;
    lastQueuedRef.current = editorJson;
    autosaver.schedule(editorState);
    if (stepChanged) void autosaver.flush();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- editorJson 이 editorState 를 대신한다
  }, [editorJson, phase, uid]);

  // 탭을 떠날 때(새로고침·창 닫기·다른 탭) 남은 입력을 바로 보낸다.
  useEffect(() => {
    const flushNow = () => void autosaver.flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flushNow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [autosaver]);

  function applyEditorState(s: DraftEditorState) {
    setStep(s.step);
    prevStepRef.current = s.step;
    setTitle(s.title);
    setCategory(s.category);
    setDescription(s.description);
    setKeywords(s.keywords);
    setCampaignSlug(s.campaignSlug);
    setDeadlineMs(s.deadlineMs);
    setContestants(s.contestants);
    setPairPick(s.thumbnailPair);
    setEntryUnit(s.entryUnit);
    setMediaKind(s.mediaKind);
    setAiBrief(s.aiBrief);
    setSourcingStates(s.sourcing ?? {});
    setImageNotFound(new Set(s.imageNotFound ?? []));
    setRuleFlags(s.ruleFlags ?? []);
    setRulesChecked(false);
    lastQueuedRef.current = JSON.stringify(s);
  }

  function blankEditorState(): DraftEditorState {
    return {
      step: 1,
      title: "",
      category: "",
      description: "",
      keywords: [],
      campaignSlug: "",
      deadlineMs: presetDeadlineMs(Date.now(), DEFAULT_DEADLINE_DAYS),
      contestants: [],
      thumbnailPair: EMPTY_PICK,
      entryUnit: DEFAULT_ENTRY_UNIT,
      mediaKind: null,
      aiBrief: EMPTY_AI_BRIEF,
    };
  }

  async function openDraft(id: string) {
    try {
      const loaded = await loadDraft(getDb(), id);
      if (!loaded) throw new Error("missing");
      await autosaver.stop();
      draftIdRef.current = id;
      applyEditorState(loaded);
      setSaveStatus(null);
      autosaver.resume();
      setPhase("edit");
    } catch {
      showToast(t("lab.draft.openFail"), "error");
    }
  }

  async function startNewDraft() {
    await autosaver.stop();
    draftIdRef.current = null;
    applyEditorState(blankEditorState());
    setSaveStatus(null);
    autosaver.resume();
    setPhase("edit");
  }

  async function removeDraft(id: string) {
    try {
      if (draftIdRef.current === id) {
        await autosaver.stop();
        draftIdRef.current = null;
      }
      await deleteDraft(getDb(), id);
      setDrafts((list) => list.filter((d) => d.id !== id));
    } catch {
      showToast(t("lab.draft.deleteFail"), "error");
    }
  }

  /** [초안 목록] 펼칠 때 — 지금 초안을 먼저 저장하고 목록을 새로 읽는다(LAB-FIX-2 §3-5). */
  async function refreshDraftList() {
    await autosaver.flush();
    try {
      setDrafts(await listMyDrafts(getDb(), uid));
    } catch {
      showToast(t("lab.draft.listFail"), "error");
    }
  }

  /** 펼치기 목록의 [열기] — 지금 초안을 저장한 뒤 고른 초안을 연다. */
  async function openDraftAfterSave(id: string) {
    await autosaver.flush();
    await openDraft(id);
  }

  async function startNewDraftAfterSave() {
    await autosaver.flush();
    await startNewDraft();
  }

  const step1Ready = isStep1Ready({
    title,
    category,
    keywords,
    deadlineMs,
    validCategoryIds,
    nowMs,
  });
  // LAB-FIX-6 3-2 — [다음 →]은 설명까지 있어야. 발행 문(step1Ready)은 설명을 보지 않는다(설명이 빈 옛 초안 보호).
  const step1NextReady = isStep1NextReady({ title, category, keywords, deadlineMs, validCategoryIds, nowMs, description });

  /** LAB-FIX-6 3-4 — 단위를 바꾸면 덧붙이는 정보의 기본값도 따라간다(기본값은 빈 글로 저장). */
  function changeEntryUnit(next: EntryUnit) {
    setEntryUnit(next);
    setAiBrief((b) => ({ ...b, extra: extraForUnit(b.extra, next) }));
  }

  /** STEP 2 엔트리 칸 둘째 줄의 자리 글자 — 고른 목록 항목의 이름(비워 두기면 "소속" 그대로) · 옛 자유 글은 그 글. */
  const extraSlotLabel = (() => {
    const v = effectiveExtra(aiBrief.extra, entryUnit);
    if (!isExtraOption(v)) return v;
    return v === "blank" ? "" : t(extraLabelKey(v));
  })();

  async function generateKeywords() {
    if (keywordBusy || !category) return;
    setKeywordBusy(true);
    // AI 호출 직전 저장 — 응답을 기다리다 새로고침해도 입력은 남는다.
    await autosaver.flush();
    try {
      const callable = httpsCallable<
        { title: string; category: string; description: string },
        { keywords: string[] }
      >(getFunctionsInstance(), "aiSuggestKeywords");
      const res = await callable({
        title: title.trim(),
        category,
        description: description.trim(),
      });
      // Merge into whatever the host already typed (dedupe/cap authoritative).
      // LAB-UX-1: 상한을 여기서 **자른다**. 예전엔 정규화만 하고 잘라내지 않아
      // 재클릭 시 8 + 12 = 20이 그대로 들어갔고 계수기가 "20/12"가 됐다.
      const merged = mergeKeywords(keywords, res.data.keywords);
      setKeywords(merged.values);
      if (merged.dropped > 0) {
        showToast(
          t("lab.keywords.capped", { max: KEYWORDS_MAX, dropped: merged.dropped }),
          "info",
        );
      }
      void track("admin_lab_ai_keywords_success", {
        category,
        keyword_count: merged.values.length,
        dropped: merged.dropped,
      });
    } catch (err) {
      const code = (err as { code?: string }).code ?? "unknown";
      void track("admin_lab_ai_keywords_error", { category, error_code: code });
      // AC#2: AI is a helper, not a gate — the host can still type by hand.
      showToast(t("lab.toast.keywordFail"), "error");
    } finally {
      setKeywordBusy(false);
    }
  }

  /**
   * LAB-FIX-4 [AI에게 제안 받기] — 제목 · 설명 · 카테고리 → 엔트리 단위 + 세 줄 제안. 칸에 채울 뿐이고
   * 운영자가 고치거나 그대로 둔다. 실패하면 알림만(직접 쓸 수 있다 — 키워드 제안과 같은 규칙).
   */
  async function suggestBrief() {
    if (briefBusy || !category || !title.trim()) return;
    setBriefBusy(true);
    await autosaver.flush();
    try {
      const callable = httpsCallable<
        { title: string; category: string; description: string },
        { entryUnit: EntryUnit; entry: string; extra: string; rules: string }
      >(getFunctionsInstance(), "aiSuggestBrief");
      const res = await callable({ title: title.trim(), category, description: description.trim() });
      setEntryUnit(res.data.entryUnit);
      // LAB-FIX-7 — 엔트리 조건 칸은 건드리지 않는다(운영자가 손으로만 적는다).
      setAiBrief((prev) => applySuggestedBrief(prev, res.data, res.data.entryUnit));
      void track("admin_lab_ai_brief_success", { category, entry_unit: res.data.entryUnit });
    } catch (err) {
      const code = (err as { code?: string }).code ?? "unknown";
      void track("admin_lab_ai_brief_error", { category, error_code: code });
      showToast(t("lab.toast.fillFail"), "error");
    } finally {
      setBriefBusy(false);
    }
  }

  function goToStep2() {
    if (!step1NextReady) return;
    void track("admin_lab_step1_submit", {
      category,
      title_length: title.trim().length,
      keyword_count: keywords.length,
    });
    setStep(2);
  }

  /**
   * STEP 2 fill. mode="all" replaces the whole roster; mode="blanks" requests
   * only the empty slots (excluding names already present) and merges into the
   * blanks — filled cells are preserved 100% (AC#3).
   */
  /**
   * 채우기 1회. 돌려주는 `filledIndexes`가 **이번에 새로 채워진 칸**이다 —
   * 빈칸 체인이 그 칸들만 소싱하려면 이 목록이 있어야 한다(안 그러면 이미 영상이
   * 붙은 47칸까지 다시 검색해 하루 쿼터를 통째로 태운다).
   */
  async function fillWithAI(
    mode: "all" | "blanks",
  ): Promise<{ drafts: ContestantDraft[]; filledIndexes: number[] } | null> {
    if (filling) return null;
    const grid =
      contestants.length === TOTAL_CONTESTANTS
        ? contestants
        : Array.from({ length: TOTAL_CONTESTANTS }, (_, i) => contestants[i] ?? emptyDraft());
    const existingNames =
      mode === "blanks"
        ? grid.map((d) => d.name.trim()).filter(Boolean)
        : [];
    if (mode === "blanks" && existingNames.length >= TOTAL_CONTESTANTS) {
      showToast(t("lab.toast.noBlanks"), "info");
      return null;
    }
    setFilling(true);
    await autosaver.flush();
    const started = Date.now();
    try {
      const callable = httpsCallable<
        {
          title: string;
          category: string;
          description: string;
          keywords: string[];
          existing: string[];
          entryUnit: EntryUnit;
          aiBrief?: AiBrief;
        },
        { contestants: AiSuggestion[] }
      >(getFunctionsInstance(), "aiFillContestants");
      const res = await callable({
        title: title.trim(),
        category,
        description: description.trim(),
        keywords,
        existing: existingNames,
        entryUnit,
        // LAB-FIX-4 — 세 줄이 비면 싣지 않는다(서버는 지금과 같은 지시문).
        ...(aiBriefForSave(aiBrief) ? { aiBrief: aiBriefForSave(aiBrief) } : {}),
      });
      const incoming = res.data.contestants.map(toDraft);
      // 체인이 다음 단계(소싱)에서 쓸 명단. setContestants는 비동기라 이 함수가
      // 돌려주는 배열이 유일하게 확실한 최신본이다.
      let applied: ContestantDraft[];
      let touched: number[];

      if (mode === "all") {
        applied = Array.from(
          { length: TOTAL_CONTESTANTS },
          // IMAGE-1 (리뷰 I-3) — 이름 없이 그림만 넣은 칸의 그림은 남긴다.
          (_, i) => carryUnnamedImage(grid[i], incoming[i] ?? emptyDraft()),
        );
        touched = applied.map((d, i) => (d.name.trim() ? i : -1)).filter((i) => i >= 0);
        setContestants(applied);
        // LAB-EV-2 — 인물이 통째로 바뀌었다. 옛 소싱 배지를 남기면 "제안"이라
        // 써 있는 칸에 다른 사람이 앉아 있게 된다.
        setSourcingStates({});
    setImageNotFound(new Set());
      } else {
        // Fill only the empty slots, preserving every named cell (AC#3).
        let k = 0;
        const filledIndexes: number[] = [];
        const merged = grid.map((d, i) => {
          if (d.name.trim() || k >= incoming.length) return d;
          filledIndexes.push(i);
          return carryUnnamedImage(d, incoming[k++]);
        });
        applied = merged;
        touched = filledIndexes;
        setContestants(merged);
        // 새로 채워진 칸만 배지를 떼어낸다 — 손대지 않은 칸의 결과는 유효하다.
        setSourcingStates((states) => dropSourcingStates(states, filledIndexes));
        setImageNotFound((prev) => withoutSlots(prev, filledIndexes));
      }
      void track("admin_lab_ai_fill_success", {
        category,
        mode,
        // LAB-FIX-2 §8 — 팀 대회에서 개인이 추천된 사례를 다시 보게 단위를 남긴다.
        entry_unit: entryUnit,
        duration_ms: Date.now() - started,
        contestant_count: incoming.length,
      });
      // LAB-FIX-5 §3-2 — 고르는 조건이 있을 때만 채운 명단을 조건과 다시 대조한다. 체인(영상 · 이미지 찾기)을
      // 기다리게 하지 않는다 — 검사는 칸을 지우지 않고 표시만 하므로 찾기와 나란히 돌아도 된다.
      if (shouldCheckRules(aiBrief)) void runRulesCheck(applied);
      else setRuleFlags([]);
      setRulesChecked(false);
      pendingNameLookup.current = touched;
      return { drafts: applied, filledIndexes: touched };
    } catch (err) {
      const code = (err as { code?: string }).code ?? "unknown";
      void track("admin_lab_ai_fill_error", { category, mode, error_code: code, entry_unit: entryUnit });
      showToast(t("lab.toast.fillFail"), "error");
      return null;
    } finally {
      setFilling(false);
    }
  }

  /**
   * LAB-FIX-5 §3-2 — 채운 명단을 "고르는 조건"과 다시 대조(checkEntryRules · 두 번째 AI 호출).
   * 걸린 칸은 지우지 않고 표시 + 사유 한 줄(화면 언어). 실패하면 표시 없이 지나간다(채운 칸은 그대로).
   * 응답이 오는 사이 운영자가 이름을 고친 칸은 표시하지 않는다(ruleFlagsFromReply 가 그때의 이름을 남기고,
   * activeRuleFlags 가 지금 이름과 견준다).
   */
  async function runRulesCheck(drafts: readonly ContestantDraft[]) {
    const entries = rulesCheckEntries(drafts);
    if (entries.length === 0) return;
    setRulesChecking(true);
    try {
      const callable = httpsCallable<
        { title: string; category: string; entryUnit: EntryUnit; aiBrief: AiBrief; entries: typeof entries; lang: string },
        { flags: { slot: number; reason: string }[] }
        // 3-3 웹 검색이 붙어 길어진다(함수 180초) — 기본 70초에서 끊지 않게.
      >(getFunctionsInstance(), "checkEntryRules", { timeout: 190_000 });
      const res = await callable({ title: title.trim(), category, entryUnit, aiBrief, entries, lang });
      setRuleFlags(ruleFlagsFromReply(res.data.flags ?? [], drafts));
      setRulesChecked(true);
      void track("admin_lab_rules_check", { category, entry_unit: entryUnit, flagged: res.data.flags?.length ?? 0 });
    } catch (err) {
      void track("admin_lab_rules_check_error", { category, error_code: (err as { code?: string }).code ?? "unknown" });
    } finally {
      setRulesChecking(false);
    }
  }

  /**
   * LAB-EV-1 W4 — 검수 통과분을 슬롯 01..N에 얹는다. 차단 판정은 순수 층
   * (applyVideoAssignments)이 걸러내므로 여기서 다시 검사하지 않는다.
   */
  /**
   * 붙여넣은 링크 1회분을 그리드에 얹는다 (LAB-UX-1 ③).
   *
   * 두 단계다: ① 영상 주입(LAB-EV-1의 기존 계약 그대로) ② 제목에서 읽어낸
   * 인물 채우기 + 배지. ②는 ①의 결과 위에서 돌아야 한다 — 같은 setState 안에서
   * 이어 붙이지 않으면 한쪽이 다른 쪽을 덮는다.
   */
  function applyVideoSlots(
    assignments: SlotAssignment[],
    verdicts: LinkVerdict[],
    extractions: ExtractedContestant[],
  ) {
    let tally = { named: 0, manual: 0 };
    setContestants((prev) => {
      const withVideo = applyVideoAssignments(
        prev,
        assignments,
        verdicts,
        TOTAL_CONTESTANTS,
        emptyDraft,
      );
      // 차단 판정은 주입되지 않았으므로 그 슬롯은 배지도 받지 않는다.
      const injected = assignments.filter((a) =>
        verdicts.some((v) => v.videoId === a.videoId && v.status !== "blocked"),
      );
      const applied = applyExtractions(
        withVideo,
        injected,
        extractions,
        TOTAL_CONTESTANTS,
        emptyDraft,
      );
      tally = applied.tally;
      setSourcingStates((states) => ({ ...states, ...applied.states }));
      return applied.drafts;
    });
    // LAB-FIX-4 결정 D — 종류 미정에서 링크가 한 칸이라도 들어가면 영상 대회로 정해진다([동영상 생성]과 같은 잠금).
    if (assignments.some((a) => verdicts.some((v) => v.videoId === a.videoId && v.status !== "blocked"))) {
      setMediaKind((k) => k ?? "video");
    }
    void track("admin_lab_paste_extract", { named: tally.named, manual: tally.manual });
  }

  /**
   * LAB-EV-2 — 소싱 배치 1회분을 그리드에 얹는다. 배치마다 즉시 반영해야 중간에
   * 쿼터가 끊겨도 앞선 배치의 결과가 남는다(runSourcingBatches의 부분 결과 계약).
   */
  function applySourcingBatch(batch: SourcingBatchSummary) {
    setContestants(
      (prev) =>
        applySourcingResults(prev, batch.results, TOTAL_CONTESTANTS, emptyDraft).drafts,
    );
    setSourcingStates((states) => ({ ...states, ...toSourcingStates(batch.results) }));
  }

  /**
   * [🖼 이미지 생성] — 채우기 → 이미지 찾기(Brave · IMAGE-1 PR 2) → 검수 (원장 D-77 ②).
   *
   * mode "all" = 48칸 · "blanks" = **이번에 채운 칸만** 그림까지(영상 체인과 같은 규칙).
   * 찾은 칸은 "제안" 배지 · 못 찾은 칸은 칸 아래 이유(문구 6). 키가 없으면 이름만 남기고 문구 13,
   * 한도면 찾은 칸은 남기고 문구 14.
   */
  async function generateImages(mode: "all" | "blanks" = "all") {
    if (chainStage) return;
    setChainStage("filling");
    try {
      const filled = await fillWithAI(mode);
      if (!filled) return;
      const targets = imageTargets(filled.drafts, mode === "blanks" ? filled.filledIndexes : undefined);
      setChainStage("sourcing");
      const run = await sourceImages(targets);
      const drafts = applyImageResults(filled.drafts, run.results);
      const flags = deriveReviewFlags(
        drafts.map((d) => ({
          name: d.name,
          affiliation: d.affiliation,
          imageSearchKeyword: d.imageSearchKeyword,
        })),
        { nameWithExtra: entryUnit === "other" },
      );
      const c = step2Counters(drafts, run.states, flags, TOTAL_CONTESTANTS);
      if (run.summary.stopped !== "no-key") {
        showToast(t("lab.generate.imagesDone", { filled: c.filled, found: run.summary.found, todo: c.todo }), "success");
      }
      void track("admin_lab_chain_images", {
        filled: c.filled,
        todo: c.todo,
        found: run.summary.found,
        not_found: run.summary.notFound.length,
        stopped: run.summary.stopped ?? "none",
      });
    } finally {
      setChainStage(null);
    }
  }

  /**
   * 이미지 검색 공용 — 대상 칸을 잡아 두고(손 넣기와 겹치지 않게) 6칸씩 부른다. 묶음마다 바로 얹어
   * 중간에 멈춰도 앞 결과가 남는다. 돌려주는 states 는 끝 알림의 "손볼 칸"을 세는 데 쓴다.
   */
  async function sourceImages(
    targets: ImageTarget[],
    opts: { replace?: boolean } = {},
  ): Promise<{ summary: ImageChunkSummary; results: SlotImageResult[]; states: SourcingStates }> {
    const results: SlotImageResult[] = [];
    if (targets.length === 0) return { summary: { found: 0, notFound: [], searchErrors: [], stopped: null, remaining: 0 }, results, states: {} };
    const draftId = ensureDraftId();
    const held = targets.map((x) => x.slot).filter((slot) => opts.replace || !reservedSlotsRef.current.has(slot));
    const heldSet = new Set(held);
    const mine = targets.filter((x) => heldSet.has(x.slot));
    for (const slot of held) {
      reservedSlotsRef.current.add(slot);
      setBusy(slot, true);
    }
    const release = (slot: number) => {
      if (!heldSet.delete(slot)) return;
      reservedSlotsRef.current.delete(slot);
      setBusy(slot, false);
    };
    try {
      const summary = await runImageChunks(mine, usedImageUrls(contestantsRef.current, opts.replace ? [] : held), {
        call: (slots, excludeUrls) => callAutoSourceImages({ draftId, slots, excludeUrls, keywords }),
        onChunk: (chunk) => {
          for (const r of chunk) release(r.slot);
          // 기다리는 사이 발행했거나 다른 초안으로 갔으면 이 그림은 버린다(파일도 지운다 · PR 1 리뷰 I-2).
          if (!uploadStillCurrent(draftId, draftIdRef.current)) {
            for (const r of chunk) if (r.ok) void deleteEntryImageFiles(r.storagePath);
            return;
          }
          results.push(...chunk);
          setContestants((prev) =>
            applyImageResults(
              Array.from({ length: TOTAL_CONTESTANTS }, (_, i) => prev[i] ?? emptyDraft()),
              chunk,
              opts,
            ),
          );
          setSourcingStates((states) => ({ ...dropSourcingStates(states, chunk.map((r) => r.slot)), ...foundStates(chunk) }));
          setImageNotFound((prev) => markNotFound(prev, chunk));
        },
        onProgress: (done, total) => setSourceProgress({ done, total }),
      });
      if (summary.stopped === "no-key") showToast(t("lab.image.noKey"), "error");
      else if (summary.stopped === "limit") showToast(t("lab.image.limit"), "info");
      else if (summary.stopped === "error") {
        // 이미 찾은 칸은 묶음마다 얹었으므로 그대로 남는다 — 알림만 원인대로(대표 승인 15 · 16).
        const kind = imageSearchFailureKind(summary.error);
        console.warn("[Lab] autoSourceImages failed:", kind, inspectErrorCode(summary.error));
        if (kind === "permission") showToast(t(sourcingErrorMessage("permission-denied").key), "error");
        else showToast(t(kind === "network" ? "lab.image.networkFail" : "lab.image.serverFail"), "error");
      } else if (summary.searchErrors.length > 0) showToast(t("lab.image.serverFail"), "error");
      return { summary, results, states: { ...foundStates(results), ...notFoundStates(results) } };
    } finally {
      Array.from(heldSet).forEach(release);
      setSourceProgress(null);
    }
  }

  /** [이미지만 찾기] — 이름은 그대로 두고, 이름이 있고 그림이 없는 칸만 찾는다. */
  async function findImagesOnly() {
    if (chainStage || mediaKind !== "image") return;
    setChainStage("sourcing");
    try {
      const run = await sourceImages(imageTargets(contestantsRef.current));
      void track("admin_lab_find_images", {
        found: run.summary.found,
        not_found: run.summary.notFound.length,
        stopped: run.summary.stopped ?? "none",
      });
    } finally {
      setChainStage(null);
    }
  }

  /** [새 이미지 찾기] — 그 칸만 다시 검색(검색 1번). 지금 그림의 주소는 제외 목록에 든다. */
  async function refreshSlotImage(index: number) {
    if (imageRefreshingIndex !== null || chainStage) return;
    const c = contestantsRef.current[index];
    const name = (c?.name ?? "").trim();
    if (!c || !name) return;
    const affiliation = (c.affiliation ?? "").trim();
    setImageRefreshingIndex(index);
    try {
      const run = await sourceImages([affiliation ? { slot: index, name, affiliation } : { slot: index, name }], {
        replace: true,
      });
      void track("admin_lab_image_refresh", { found: run.summary.found, stopped: run.summary.stopped ?? "none" });
    } finally {
      setImageRefreshingIndex(null);
    }
  }

  /** [이미지 주소 한꺼번에 넣기] — 그림이 없는 칸부터 칸 순서대로 한 줄씩 PR 1 importEntryImage. */
  async function importImageLines(text: string): Promise<ImageLineFailure[]> {
    const lines = assignImageLines(
      contestantsRef.current.map((d, i) => (reservedSlotsRef.current.has(i) ? { ...d, imageUrl: d.imageUrl || "reserved" } : d)),
      parseImageLines(text),
      TOTAL_CONTESTANTS,
    );
    const failures: ImageLineFailure[] = [];
    // LAB-FIX-4 리뷰 ③ — 실제로 들어간 그림만 센다(예약된 칸 · 다른 초안으로 넘어간 경우의 null 은 성공이 아니다).
    const draftAtStart = draftIdRef.current;
    let added = 0;
    for (const l of lines) {
      const reason = await importUrlToSlot(l.slot, l.url, () => {
        added += 1;
      });
      if (reason) failures.push({ line: l.line, reasonKey: FAIL_KEY[reason] });
    }
    void track("admin_lab_image_lines", { lines: lines.length, failed: failures.length });
    // LAB-FIX-4 — 종류 미정에서 그림이 한 칸이라도 들어가면 이미지 대회로 정해진다.
    if (added > 0 && uploadStillCurrent(draftAtStart ?? "", draftIdRef.current)) setMediaKind((k) => k ?? "image");
    return failures;
  }

  /**
   * 결과물 체인 — 채우기 → (쿼터 확인) → 소싱 → 검수.
   *
   * [🎬 동영상 생성]은 48칸 전부(mode="all"), [빈칸만 AI로 채우기]는 **이번에 채운
   * 칸만**(mode="blanks") 태운다. 원래 빈칸 경로는 채우기에서 끝나서, 새로 들어온
   * 인물에게 영상도 배지도 [새 영상 찾기]도 없는 칸이 남았다 — 복구 수단이 링크
   * 붙여넣기뿐이었다(대표 스모크 2026-08-25).
   *
   * R2: 새 서버 API를 만들지 않는다. 기존 콜러블 두 개(aiFillContestants,
   * autoSourceVideos)를 클라이언트가 **순서대로** 부를 뿐이다. 순서를 화면이
   * 갖는다는 게 이번 재편의 전부다.
   *
   * 확인 창은 채우기 **뒤**에 뜬다(결정 3 유지). 견적이 "몇 칸을 검색하는가"에
   * 달려 있어서, 명단이 없으면 물어볼 수 있는 게 없다.
   */
  async function startVideoChain(mode: "all" | "blanks") {
    if (chainStage) return;
    setChainStage("filling");
    let filled: { drafts: ContestantDraft[]; filledIndexes: number[] } | null = null;
    try {
      filled = await fillWithAI(mode);
    } finally {
      if (!filled) setChainStage(null);
    }
    if (!filled) {
      showToast(t("lab.generate.chainFillFailed"), "error");
      return;
    }
    const drafts = filled.drafts;

    // 빈칸 경로는 **이번에 채운 칸만** 소싱한다 — 규칙은 순수 층에서 잠근다.
    const targets = chainTargets(drafts, mode, filled.filledIndexes);
    if (targets.length === 0) {
      setChainStage(null);
      showToast(t("lab.source.noTargets"), "info");
      return;
    }

    // 견적은 드라이런이라 search 콜을 쓰지 않는다. 실패하면 체인을 멈춘다 —
    // 남은 콜을 모르는 채로 48칸을 태우게 두지 않는다.
    try {
      const preview = await previewSourcingQuota(targets, keywords);
      pendingRun.current = { targets, drafts };
      setQuotaPreview(preview);
    } catch (err) {
      setChainStage(null);
      const code = inspectErrorCode(err);
      // 토스트는 4초 뒤 사라진다. 그것만 남기면 다음 디버거는 "버튼을 눌렀는데
      // 아무 일도 안 일어난다"만 보게 된다 — autoSource.ts의 "실패를 조용히
      // 삼키지 않는다"를 이 경로에도 적용한다.
      if (process.env.NODE_ENV !== "production") {
        console.warn("[Lab] previewSourcingQuota failed:", code, err);
      }
      showToast(t(sourcingErrorMessage(code).key), "error");
      void track("admin_lab_source_preview_error", { error_code: code });
    }
  }

  /** 확인 창 [취소] — 채워진 명단은 그대로 두고 소싱만 접는다. */
  function cancelVideoChain() {
    pendingRun.current = null;
    setQuotaPreview(null);
    setChainStage(null);
  }

  /** 확인 창 [소싱 시작] — 배치를 순차로 돌리고 배치마다 그리드에 얹는다. */
  async function runVideoChain() {
    const run = pendingRun.current;
    pendingRun.current = null;
    setQuotaPreview(null);
    if (!run) {
      setChainStage(null);
      return;
    }

    setChainStage("sourcing");
    const started = Date.now();
    const result = await runSourcingBatches(
      {
        targets: run.targets,
        categoryKeywords: keywords,
        excludeVideoIds: collectExcludedVideoIds(
          run.drafts,
          run.targets.map((x) => x.index),
        ),
      },
      {
        call: autoSourceVideos,
        onBatch: applySourcingBatch,
        onProgress: (done, total) => setSourceProgress({ done, total }),
      },
    );
    setSourceProgress(null);
    setChainStage(null);

    // 부분 결과 계약: 중간에 끊겨도 앞선 배치는 그리드에 남아 있다. 그걸 말해준다.
    if (result.error) {
      const code = inspectErrorCode(result.error);
      showToast(t(sourcingErrorMessage(code).key), "error");
      showToast(t("lab.generate.chainStopped", { remaining: result.remaining }), "info");
      void track("admin_lab_source_error", {
        error_code: code,
        remaining: result.remaining,
        sourced: result.tally.suggested,
      });
    } else if (result.remaining > 0) {
      showToast(t("lab.generate.chainStopped", { remaining: result.remaining }), "info");
    }
    if (result.tally.suggested + result.tally.manual + result.tally.unknownPerson > 0) {
      showToast(
        t("lab.source.done", {
          suggested: result.tally.suggested,
          manual: result.tally.manual,
          unknown: result.tally.unknownPerson,
          searches: result.tally.searchCalls,
        }),
        result.error ? "info" : "success",
      );
    }
    void track("admin_lab_source_run", {
      duration_ms: Date.now() - started,
      targets: run.targets.length,
      suggested: result.tally.suggested,
      manual: result.tally.manual,
      unknown_person: result.tally.unknownPerson,
      cache_hits: result.tally.cacheHits,
      ai_judged: result.tally.aiJudged,
      ambiguous: result.tally.ambiguous,
      search_calls: result.tally.searchCalls,
      units: result.tally.units,
      remaining: result.remaining,
    });
  }

  /** 슬롯 1개 캐시 우회 재검색 — 제안된 영상이 마음에 안 들 때(DoD). */
  async function refreshSlot(index: number) {
    if (refreshingIndex !== null) return;
    const draft = contestants[index];
    const name = (draft?.name ?? "").trim();
    if (!name) return;

    setRefreshingIndex(index);
    try {
      const hint = (draft.imageSearchKeyword ?? "").trim();
      const batch = await refreshSlotVideo({
        targets: [hint ? { index, name, searchHint: hint } : { index, name }],
        categoryKeywords: keywords,
        // 지금 붙어 있는 영상도 회피 목록에 넣는다 — 안 그러면 같은 걸 다시 준다.
        excludeVideoIds: [
          ...collectExcludedVideoIds(contestants, [index]),
          ...(draft.videoId ? [draft.videoId] : []),
        ],
      });
      applySourcingBatch(batch);
      if (batch.results[0]?.status !== "suggested") {
        showToast(t("lab.source.refreshEmpty"), "info");
      }
      void track("admin_lab_source_refresh", {
        status: batch.results[0]?.status ?? "unknown",
        search_calls: batch.spent.searchCalls,
      });
    } catch (err) {
      const code = inspectErrorCode(err);
      showToast(t(sourcingErrorMessage(code).key), "error");
      void track("admin_lab_source_refresh_error", { error_code: code });
    } finally {
      setRefreshingIndex(null);
    }
  }

  function retimeSlot(index: number, startSec: number, durationSec: number | null) {
    setContestants((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      next[index] = retimeDraft(next[index], startSec, durationSec);
      return next;
    });
  }

  function reframeSlot(index: number, patch: { orientation?: EmbedOrientation; focusY?: number }) {
    setContestants((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      next[index] = reframeDraft(next[index], patch);
      return next;
    });
  }

  function removeSlotVideo(index: number) {
    setContestants((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      next[index] = clearVideo(next[index]);
      return next;
    });
    // 영상을 뺐으면 "제안"은 더 이상 참이 아니다(LAB-EV-2).
    setSourcingStates((states) => dropSourcingStates(states, [index]));
    setTuningIndex(null);
  }

  // ── IMAGE-1 (원장 D-77) — 엔트리 그림 ① 파일 48장 · ④ 칸마다 ──────────────────────
  /** 그림 경로에 초안 id 가 들어간다 — 아직 저장 전이면 id 만 먼저 정한다(저장은 자동 저장기가 한다). */
  function ensureDraftId(): string {
    if (!draftIdRef.current) draftIdRef.current = newDraftId(getDb());
    return draftIdRef.current;
  }

  function patchSlot(index: number, patch: (c: ContestantDraft) => ContestantDraft) {
    // 손으로 그림을 넣거나 뺐으면 "못 찾았어요"도 AI 배지("제안")도 더 이상 참이 아니다.
    setImageNotFound((prev) => withoutSlots(prev, [index]));
    setSourcingStates((states) => dropSourcingStates(states, [index]));
    setContestants((prev) => {
      const next = Array.from({ length: TOTAL_CONTESTANTS }, (_, i) => prev[i] ?? emptyDraft());
      next[index] = patch(next[index]);
      return next;
    });
  }

  function setBusy(index: number, on: boolean) {
    setBusyImage((prev) => {
      const next = new Set(prev);
      if (on) next.add(index);
      else next.delete(index);
      return next;
    });
  }

  /** `reserved` = 묶음 배정이 이 칸을 이미 잡아 두었다(addImageFiles). */
  async function uploadToSlot(index: number, file: File, reserved = false): Promise<boolean> {
    if (!uid || (!reserved && reservedSlotsRef.current.has(index))) {
      if (reserved) reservedSlotsRef.current.delete(index);
      return false;
    }
    const draftId = ensureDraftId();
    reservedSlotsRef.current.add(index);
    setBusy(index, true);
    try {
      const fields: ImageFields = await uploadEntryImageFile({ uid, draftId, slot: index, file });
      // 리뷰 I-2 — 올리는 사이 발행했거나 다른 초안으로 갔으면 이 그림은 버린다(파일도 지운다).
      if (!uploadStillCurrent(draftId, draftIdRef.current)) {
        void deleteEntryImageFiles(fields.imageStoragePath);
        return false;
      }
      const candidate = nameCandidate(file.name);
      // 그림을 다시 넣으면 자르기 값은 새 그림 기준으로 처음부터.
      patchSlot(index, (c) => ({
        ...clearImageFields(c),
        ...fields,
        // ENTRY-NAME 화면 PR A — 파일 이름에서 온 이름 = 사람이 고른 이름(덮지 않는 칸).
        ...(c.name.trim() === "" && candidate ? { name: candidate, nameSource: "manual" as const } : {}),
      }));
      return true;
    } catch (err) {
      console.warn("entry image upload failed", err);
      return false;
    } finally {
      reservedSlotsRef.current.delete(index);
      setBusy(index, false);
    }
  }

  /** ① 여러 장 — 파일 이름 자연 정렬 순서로 그림이 없는 칸부터 채운다(넘치면 버린다). */
  async function addImageFiles(list: FileList | File[] | null) {
    // D-90 — 그림 파일은 이미지 대회에서만 받는다.
    if (mediaKind !== "image") return;
    const files = naturalSortFiles(Array.from(list ?? []).filter((f) => f.type.startsWith("image/")));
    if (files.length === 0) return;
    const slots = assignToEmptySlots(filledForAssignment(contestantsRef.current, reservedSlotsRef.current), files.length);
    // 배정한 칸은 바로 잡아 둔다 — 아직 차례가 안 온 칸도 다음 묶음이 가져가지 않게(리뷰 I-1).
    for (const slot of slots) reservedSlotsRef.current.add(slot);
    // 4장씩 — 브라우저가 줄이는 일과 올리는 일이 한꺼번에 몰리지 않게.
    const queue = slots.map((slot, k) => ({ slot, file: files[k] }));
    const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await uploadToSlot(job.slot, job.file, true);
    });
    await Promise.all(workers);
  }

  /** ④ [URL] — 서버가 내려받아 줄여 우리 Storage 에 둔다. 실패하면 이유. */
  async function importUrlToSlot(
    index: number,
    url: string,
    onAdded?: () => void,
  ): Promise<ImportFailure | null> {
    if (reservedSlotsRef.current.has(index)) return null;
    const draftId = ensureDraftId();
    reservedSlotsRef.current.add(index);
    setBusy(index, true);
    try {
      const r = await callImportEntryImage({ draftId, slot: index, url });
      if (!r.ok) return r.reason;
      if (!uploadStillCurrent(draftId, draftIdRef.current)) {
        void deleteEntryImageFiles(r.storagePath);
        return null;
      }
      // LAB-FIX-3 (D-89) — 주소 기억: 다시 [이미지]를 누르면 이 주소가 채워진 채 열린다.
      patchSlot(index, (c) => ({ ...clearImageFields(c), ...fieldsFromImport(r), manualImageUrl: url }));
      onAdded?.();
      return null;
    } catch (err) {
      console.warn("importEntryImage failed", err);
      return "fetch-failed";
    } finally {
      reservedSlotsRef.current.delete(index);
      setBusy(index, false);
    }
  }

  /**
   * LAB-FIX-3 (원장 D-89) — 수동 칸의 [영상] 넣기. 검수기와 같은 검사(영상 1개) · 이름 빈 칸이면 제목 추출
   * (엔트리 단위 전달) · 그 칸 하나에만 넣는다. 이름이 있는 칸의 이름은 그대로다(D-88). 실패하면 칸 아래 문구.
   */
  async function addSlotVideo(index: number, url: string): Promise<Message | null> {
    const current = contestantsRef.current[index] ?? emptyDraft();
    const epoch = clearEpochRef.current[index];
    try {
      const r = await runManualVideoAdd(
        { url, nameEmpty: current.name.trim() === "", entryUnit, extras: extractExtras },
        { validate: validateYouTubeLinks, extract: extractContestantsFromVideos },
      );
      if (r.kind === "parse-fail") {
        return r.reason === "no-video-id" ? { key: "lab.embed.reason.noVideoId" } : { key: "lab.slot.onlyYouTube" };
      }
      if (r.kind === "blocked") return verdictMessages(r.verdict)[0] ?? { key: "lab.embed.status.blocked" };
      // 기다리는 사이 이 칸을 비웠으면(✕ · 모두 비우기) 결과를 버린다 — 비운 칸이 저절로 다시 차지 않게.
      if (clearEpochRef.current[index] !== epoch) return null;
      if (r.extractFailed) showToast(t("lab.embed.error.extract"), "error");
      setContestants((prev) =>
        addManualVideo(prev, index, r.verdict, r.startSec, url, r.extraction, TOTAL_CONTESTANTS, emptyDraft),
      );
      // 손으로 넣은 칸에는 AI 배지("제안"·"수동 필요")를 남기지 않는다.
      setSourcingStates((states) => dropSourcingStates(states, [index]));
      void track("admin_lab_slot_video_add", { status: r.verdict.status, named: Boolean(r.extraction?.confident) });
      return null;
    } catch (err) {
      const code = inspectErrorCode(err);
      void track("admin_lab_slot_video_add_error", { error_code: code });
      return inspectErrorMessage(code);
    }
  }

  /** 켜진 [영상] — 영상만 빼고 기억한 주소는 남긴다(묻지 않음). */
  function removeManualSlotVideo(index: number) {
    setContestants((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      next[index] = removeManualVideo(next[index]);
      return next;
    });
    setSourcingStates((states) => dropSourcingStates(states, [index]));
  }

  /**
   * LAB-FIX-4 결정 B — ✕ = 그 칸을 통째로 비운다(이름 · 덧붙이는 정보 · 국가 · 영상 · 그림 · 기억한 주소).
   * 올려 둔 그림 파일은 IMAGE-1 삭제 규칙대로 지운다. 그림을 올리는 중인 칸은 끝날 때까지 기다린다.
   */
  function clearSlotAt(index: number) {
    if (reservedSlotsRef.current.has(index)) return;
    clearEpochRef.current[index] += 1;
    // 그림 파일 경로는 지금 칸에서 읽고, 칸 목록은 함수형으로 비운다 — 아직 그려지지 않은 다른 칸의 변경을 덮지 않게(리뷰 ①).
    const r = clearSlot(contestantsRef.current, index, TOTAL_CONTESTANTS, emptyDraft);
    setContestants((prev) => clearSlot(prev, index, TOTAL_CONTESTANTS, emptyDraft).drafts);
    setSourcingStates((states) => dropSourcingStates(states, [index]));
    setImageNotFound((prev) => withoutSlots(prev, [index]));
    if (tuningIndex === index) setTuningIndex(null);
    if (checkingImageIndex === index) setCheckingImageIndex(null);
    for (const path of r.storagePaths) void deleteEntryImageFiles(path);
    void track("admin_lab_slot_clear", { had_video: Boolean(contestantsRef.current[index]?.videoId), had_image: r.storagePaths.length > 0 });
  }

  /**
   * LAB-FIX-4 결정 C — [모두 비우기] 확인 창의 [비우기]. 칸 내용만 비운다 — 제목 · 설명 · "AI에게 알려 줄 내용" ·
   * 대회 종류는 그대로. 비운 상태는 자동 저장이 서버 초안에 남긴다(새로고침 뒤에도 빔).
   */
  function clearEverySlot() {
    setClearAllOpen(false);
    if (reservedSlotsRef.current.size > 0) return;
    clearEpochRef.current = clearEpochRef.current.map((n) => n + 1);
    const r = clearAllSlots(contestantsRef.current);
    setContestants([]);
    setSourcingStates({});
    setImageNotFound(new Set());
    setRuleFlags([]);
      setRulesChecked(false);
    setPairPick(EMPTY_PICK);
    setTuningIndex(null);
    setCheckingImageIndex(null);
    for (const path of r.storagePaths) void deleteEntryImageFiles(path);
    void track("admin_lab_clear_all", { images: r.storagePaths.length });
  }

  function removeSlotImage(index: number) {
    const path = contestants[index]?.imageStoragePath;
    patchSlot(index, clearImageFields);
    void deleteEntryImageFiles(path);
  }

  contestantsRef.current = contestants;
  // LAB-FIX-4 — 링크 제목 읽기(검수기 · 칸마다 [영상])가 받는 묶음 · 대회 제목 · 설명.
  const extractExtras = { aiBrief, tournamentTitle: title, tournamentDescription: description };
  const imagesFilled = contestants.filter(slotHasImage).length;
  const mismatchList = useMemo(() => mismatchSlots(contestants), [contestants]);
  const videoMismatch = useMemo(() => new Set(mismatchList), [mismatchList]);

  /**
   * 칸 하나 고치기. 이름 칸은 **글자만** 바꾼다(원장 D-88 · LAB-FIX-2) — 영상·검색어·소속·국가·
   * 그림은 그대로 두고, 이름이 바뀌면 AI 배지("제안"·"수동 필요")만 뗀다. 영상 빼기·바꾸기는
   * 운영자가 영상 ✕(removeSlotVideo) · [새 영상 찾기](refreshSlot)를 눌러서만 일어난다.
   */
  /**
   * ENTRY-NAME 화면 PR A (원장 D-170) — 칸들의 공식 이름 찾기. 12칸씩 부르며 진행(문구 5)을 보이고, 끝나면 알림(문구 6).
   * 이번 달 한도면 부르지 않고 띠(문구 7). 찾는 동안 이름을 고친 칸은 건너뛴다. 실패해도 편집 · 발행은 막지 않는다.
   */
  async function startNameLookup(indexes: number[]) {
    if (indexes.length === 0 || nameLookupProgress) return;
    if (nameLookupSettings?.reached) return;
    const snapshot = contestantsRef.current;
    setNameLookupProgress({ done: 0, total: indexes.length });
    try {
      const run = await runNameLookup(snapshot, indexes, callLookupOfficialNames(entryUnit), (done, total) =>
        setNameLookupProgress({ done, total }),
      );
      if (run.results.length > 0) {
        const sent = run.indexes.map((i) => snapshot[i]?.name ?? "");
        setContestants((prev) => applyLookupResults(prev, run.indexes, run.results, sent));
        const { found, check } = summarizeLookup(run.results);
        showToast(t("lab.officialName.done", { n: found, m: check }), "success");
      }
      if (run.budgetReached) {
        setNameLookupSettings((s) => ({ monthlyBudgetUsd: s?.monthlyBudgetUsd ?? 15, reached: true }));
      }
      void track("admin_lab_official_names", {
        sent: run.indexes.length,
        found: summarizeLookup(run.results).found,
        budget_reached: run.budgetReached,
        failed: run.failed,
      });
    } finally {
      // 마지막 숫자(48/48)를 잠깐 보인 뒤 지운다 — 바로 지우면 끝 숫자가 화면에 그려지지 않는다(대표 2026-12-29).
      window.setTimeout(() => setNameLookupProgress(null), PROGRESS_LINGER_MS);
    }
  }

  function updateContestant(index: number, patch: Partial<ContestantDraft>) {
    if (namePatchDropsBadge(contestants[index]?.name ?? "", patch)) {
      setSourcingStates((states) => dropSourcingStates(states, [index]));
    }
    setContestants((prev) => {
      const next =
        prev.length === TOTAL_CONTESTANTS
          ? [...prev]
          : Array.from({ length: TOTAL_CONTESTANTS }, (_, i) => prev[i] ?? emptyDraft());
      next[index] = applyContestantPatch(next[index], patch);
      return next;
    });
  }

  async function publish() {
    if (!uid || !step1Ready || !isPickComplete(pairPick)) return;
    setPublishing(true);
    // 발행이 지울 초안을 늦게 도착한 저장이 되살리지 않게 저장을 멈춘다.
    await autosaver.stop();
    const draftId = draftIdRef.current;
    try {
      // Translate title + description once (미보유 언어만 Haiku; 실패 시 원문
      // fallback — 발행은 성공, ADR-B2 §4). Source lang = current UI lang.
      // 엔트리 이름 3언어(NAME-I18N-1 · D-61) — 48명을 AI 1번에. 실패·발음이 안 맞는 이름은
      // 영어 칸이 빈 채로 발행된다(화면은 한글 · 대표 확인 뒤 편집기에서 채운다). 발행은 막지 않는다.
      const [meta, nameI18n] = await Promise.all([
        translateMeta({
          title: title.trim(),
          description: description.trim(),
          sourceLang: lang,
        }),
        translateNames(
          contestants.map((c) => ({ name: c.name, affiliation: c.affiliation ?? "" })),
          category,
          { entryUnit, aiBrief },
        ),
      ]);

      const db = getDb();
      const tournament = {
        ...buildTournamentDoc(
          {
            title: title.trim(),
            titleI18n: meta.titleI18n,
            description: meta.descriptionI18n,
            keywords,
            category,
            hostUid: uid,
            deadlineMs,
            campaignSlug,
            entryUnit,
            ...(mediaKind ? { mediaKind } : {}),
            ...(aiBriefForSave(aiBrief) ? { aiBrief: aiBriefForSave(aiBrief) } : {}),
          },
          validCategoryIds,
          nowMs,
        ),
        createdAt: serverTimestamp(),
        tournamentDeadline: Timestamp.fromMillis(deadlineMs),
      };
      // 초안 삭제는 같은 배치 — 발행이 성공해야만 지워진다(EDITOR-FIX-1).
      // IMAGE-1: 그림 칸이 있으면 대회 id 를 먼저 정해 초안 그림을 대회 경로로 복사한 뒤 쓴다.
      const tournamentId = await publishWithImages(
        {
          newTournamentId: () => doc(collection(db, "tournaments")).id,
          finalize: callFinalizeEntryImages,
          commit: async (id, drafts) => {
            const { batch } = buildPublishBatch(db, {
              tournament,
              contestants: (tid) => buildContestantDocs(tid, uid, drafts, nameI18n),
              draftId,
              thumbnailPair: publishPair(pairPick, slotOrientation) ?? undefined,
              tournamentId: id,
            });
            await batch.commit();
          },
          cleanup: callCleanupEntryImages,
          warn: (m, e) => console.warn(m, e),
        },
        draftId,
        contestants,
      );
      draftIdRef.current = null;
      void track("admin_lab_publish", { tournament_id: tournamentId, category });
      showToast(t("lab.toast.publishSuccess"), "success");

      // Reset for the next Tournament; refresh the list.
      setStep(1);
      setTitle("");
      setCategory("");
      setDescription("");
      setEntryUnit(DEFAULT_ENTRY_UNIT);
      setMediaKind(null);
      setAiBrief(EMPTY_AI_BRIEF);
      setKeywords([]);
      setCampaignSlug("");
      setDeadlineMs(presetDeadlineMs(Date.now(), DEFAULT_DEADLINE_DAYS));
      setContestants([]);
      setPairPick(EMPTY_PICK);
      setSourcingStates({});
      setImageNotFound(new Set());
      setRuleFlags([]);
      setRulesChecked(false);
      setSaveStatus(null);
      lastQueuedRef.current = "";
      setListRefresh((n) => n + 1);
      autosaver.resume();
    } catch (err) {
      const code = (err as { code?: string }).code ?? "unknown";
      void track("admin_lab_publish_error", { error_code: code });
      showToast(t("lab.toast.publishFail"), "error");
      // 발행 실패 — 초안은 그대로다. 멈춰 둔 저장을 다시 켜고 지금 내용을 맡긴다.
      autosaver.resume();
      lastQueuedRef.current = JSON.stringify(editorState);
      autosaver.schedule(editorState);
    } finally {
      setPublishing(false);
    }
  }

  return (
    <main
      style={{
        // LAB-FIX-6 3-5 — 첫 단계 폭 560 → 880(1440 폭에서 STEP 2 쪽으로 넓힘 · 대표 캡처 눈검사).
        maxWidth: step === 2 ? "none" : STEP1_MAX_WIDTH,
        margin: "0 auto",
        padding: "56px 32px",
        fontFamily: lab.font,
        color: lab.text,
      }}
    >
      <header style={{ marginBottom: 32 }}>
        <p
          style={{
            margin: 0,
            fontSize: 11,
            letterSpacing: "0.08em",
            color: lab.gold,
            fontWeight: 700,
          }}
        >
          DOMAIN 2 · THE LAB
        </p>
        <h1 style={{ margin: "6px 0 0", fontSize: 26, fontWeight: 800 }}>
          {t("lab.header.title")}
        </h1>
        {phase === "edit" && (
          <>
            <div
              style={{
                margin: "6px 0 0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
              }}
            >
              <span style={{ fontSize: 13, color: lab.textMuted }}>STEP {step} / 2</span>
              {/* LAB-FIX-2 §3-5 — 화면을 떠나지 않고 버튼 밑에 목록을 펼친다. */}
              <DraftMenu
                drafts={drafts}
                currentId={draftIdRef.current}
                onShow={refreshDraftList}
                onOpen={(id) => void openDraftAfterSave(id)}
                onNew={() => void startNewDraftAfterSave()}
              />
            </div>
            {/* 저장 상태는 자기 줄을 갖는다 — 긴 실패 문구(es 2줄)가 나타나도 위 줄이 밀리지 않고,
                상태가 처음 생길 때 화면이 튀지 않게 한 줄 높이를 비워 둔다. */}
            <div style={{ marginTop: 6, minHeight: 26, display: "flex", alignItems: "center" }}>
              <DraftStatus status={saveStatus} onRetry={() => void autosaver.retry()} />
            </div>
          </>
        )}
      </header>

      {phase !== "edit" && (
        <DraftPicker
          drafts={drafts}
          loading={phase === "loading"}
          onOpen={(id) => void openDraft(id)}
          onDelete={(id) => void removeDraft(id)}
          onNew={() => void startNewDraft()}
        />
      )}

      {phase === "edit" && step === 1 && (
        <div style={{ display: "grid", gap: 20 }}>
          <TitleInput value={title} onChange={setTitle} />
          <CampaignSlugInput value={campaignSlug} onChange={setCampaignSlug} />
          <CategorySelect
            value={category}
            onChange={setCategory}
            categories={categories}
          />
          <DescriptionInput value={description} onChange={setDescription} />
          {/* LAB-FIX-4 — AI 에게 주는 것은 한 묶음(엔트리 단위 · 세 줄 · 키워드). 팬에게 보이는 칸은 묶음 밖. */}
          <AiBriefPanel
            entryUnit={entryUnit}
            onEntryUnitChange={changeEntryUnit}
            brief={aiBrief}
            onBriefChange={setAiBrief}
            onSuggest={() => void suggestBrief()}
            suggestBusy={briefBusy}
            canSuggest={Boolean(title.trim() && category)}
          >
            <KeywordChips
              value={keywords}
              onChange={setKeywords}
              onAiGenerate={generateKeywords}
              aiBusy={keywordBusy}
            />
          </AiBriefPanel>
          <DeadlinePicker value={deadlineMs} onChange={setDeadlineMs} nowMs={nowMs} />
          <button
            type="button"
            onClick={goToStep2}
            disabled={!step1NextReady}
            data-testid="lab-next-button"
            style={{
              width: "100%",
              padding: "14px 18px",
              borderRadius: "var(--radius-border)",
              border: "none",
              background: step1NextReady ? lab.gold : lab.surfaceElev,
              color: step1NextReady ? "var(--color-bg-default)" : lab.textMuted,
              fontWeight: 800,
              fontSize: 15,
              fontFamily: lab.font,
              cursor: step1NextReady ? "pointer" : "not-allowed",
            }}
          >
            {t("lab.next")}
          </button>
        </div>
      )}

      {phase === "edit" && step === 2 && (
        <div style={{ display: "grid", gap: 24 }}>
          <Step2Summary
            title={title}
            description={description}
            onTitleChange={setTitle}
            onDescriptionChange={setDescription}
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => setStep(1)}
              data-testid="lab-back-to-step1"
              style={{
                padding: "8px 14px",
                borderRadius: "var(--radius-border)",
                border: `1px solid ${lab.border}`,
                background: "transparent",
                color: lab.textSub,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {t("lab.backToStep1")}
            </button>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <span
                data-testid="pair-lock-reason"
                data-complete={isPickComplete(pairPick)}
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 11,
                  letterSpacing: "0.06em",
                  lineHeight: 1.5,
                  color: isPickComplete(pairPick) ? lab.turquoise : lab.textSub,
                }}
              >
                {pairPick.a === null && pairPick.b === null
                  ? t("lab.pair.lockNone")
                  : !isPickComplete(pairPick)
                    ? t("lab.pair.lockOne", { side: pairPick.a === null ? "A" : "B" })
                    : t("lab.pair.done")}
              </span>
              <PublishButton
                contestants={contestants}
                // 리뷰 I-2 — 그림을 올리는 중에는 발행하지 않는다(그림 없이 발행 · 늦은 업로드가 섞임).
                busy={publishing || busyImage.size > 0}
                // IMAGE-1 — 바로 발행하지 않고 마지막 확인창을 연다(체크 3칸).
                onClick={() => setConfirmOpen(true)}
                pairReady={isPickComplete(pairPick)}
                // D-90 — 영상과 그림이 섞여 있으면 발행하지 않는다.
                mediaReady={isMediaPublishable(mediaKind, contestants)}
              />
            </div>
          </div>
          {/* THUMB-1 — 게시 버튼 바로 아래: 잠김 이유와 고르기가 한눈에 보이게. */}
          <PairPanel
            contestants={contestants}
            pick={pairPick}
            onPosChange={(side: PairSide, pos: number) => setPairPick((p) => setPickPos(p, side, pos))}
            title={title}
            deadlineMs={deadlineMs}
          />
          <GeneratePanel
            counters={counters}
            stage={chainStage}
            progress={sourceProgress}
            // D-90 — 누르는 순간 대회 종류가 정해진다(반대쪽 버튼은 패널이 끈다).
            onGenerateVideos={() => {
              if (mediaKind === "image") return;
              setMediaKind("video");
              void startVideoChain("all");
            }}
            onGenerateImages={() => {
              if (mediaKind === "video") return;
              setMediaKind("image");
              void generateImages();
            }}
            mediaKind={mediaKind}
            onPasteLinks={() => setInspectorOpen(true)}
            // 빈칸도 같은 체인을 탄다 — 채우기로 끝나면 영상도 배지도 없는 칸이
            // 남아 복구가 안 된다(대표 스모크 지적 ②).
            // D-90 — 이미지 대회는 채우고 이미지까지(IMAGE-1 PR 2 · 영상 검색 없음).
            onFillBlanks={() => void (mediaKind === "image" ? generateImages("blanks") : startVideoChain("blanks"))}
            onFindImages={() => void findImagesOnly()}
            onPasteImageLinks={() => setImageLinksOpen(true)}
            hasBlanks={counters.filled < TOTAL_CONTESTANTS}
            onClearAll={() => setClearAllOpen(true)}
            canClearAll={contestants.some(slotHasAnything) && busyImage.size === 0}
            disabled={publishing}
            primaryEnd={
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                data-testid="lab-making-manual"
                style={{
                  padding: "8px 14px",
                  borderRadius: "var(--radius-border)",
                  border: `1px solid ${lab.border}`,
                  background: "transparent",
                  color: lab.textSub,
                  fontSize: 13,
                  fontFamily: lab.font,
                  cursor: "pointer",
                }}
              >
                {t("lab.manual.button")}
              </button>
            }
            toolsEnd={
              <>
                <button
                  type="button"
                  onClick={() => imageFilesRef.current?.click()}
                  disabled={publishing}
                  data-testid="lab-add-image-files"
                  style={{
                    padding: "8px 14px",
                    borderRadius: "var(--radius-border)",
                    border: `1px solid ${lab.border}`,
                    background: "transparent",
                    color: lab.textSub,
                    fontSize: 13,
                    fontFamily: lab.font,
                    cursor: "pointer",
                  }}
                >
                  {t("lab.image.addFiles")}
                </button>
                <input
                  ref={imageFilesRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  data-testid="lab-add-image-files-input"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    void addImageFiles(files);
                  }}
                />
              </>
            }
          />
          {(imagesFilled > 0 || busyImage.size > 0) && (
            <p
              data-testid="image-progress"
              data-busy={busyImage.size > 0}
              style={{ margin: 0, fontFamily: "var(--font-mono)", fontSize: 12, color: lab.textSub }}
            >
              {imagesFilled} / {ENTRY_IMAGE_CLIENT.SLOTS}
            </p>
          )}
          {nameLookupProgress && (
            <p
              data-testid="official-name-progress"
              role="status"
              style={{ margin: 0, fontFamily: "var(--font-mono)", fontSize: 12, color: lab.textSub }}
            >
              {t("lab.officialName.progress", { n: nameLookupProgress.done, total: nameLookupProgress.total })}
            </p>
          )}
          {nameLookupSettings?.reached && (
            <p
              data-testid="official-name-budget-band"
              role="status"
              style={{
                margin: 0,
                padding: "8px 12px",
                borderRadius: "var(--radius-border)",
                fontSize: 13,
                color: lab.text,
                background: lab.goldSubtle,
                border: `1px solid ${lab.gold}`,
              }}
            >
              {t("lab.officialName.budgetReached", { amount: nameLookupSettings.monthlyBudgetUsd })}
            </p>
          )}
          <div
            data-testid="entry-image-dropzone"
            data-rules-checking={rulesChecking ? "true" : undefined}
            onDragOver={(e) => {
              if (mediaKind === "image" && Array.from(e.dataTransfer.types).includes("Files")) e.preventDefault();
            }}
            onDrop={(e) => {
              if (e.dataTransfer.files.length === 0) return;
              e.preventDefault();
              void addImageFiles(e.dataTransfer.files);
            }}
          >
          <ContestantGrid
            image={{ onFile: (i, f) => void uploadToSlot(i, f), onUrl: importUrlToSlot, onRemove: removeSlotImage }}
            video={{ onAdd: addSlotVideo, onRemove: removeManualSlotVideo }}
            busyImage={busyImage}
            videoMismatch={videoMismatch}
            pairA={pairPick.a}
            pairB={pairPick.b}
            onPick={(i) => setPairPick((p) => pickSlot(p, i))}
            canPick={slotUsable}
            contestants={contestants}
            onChange={updateContestant}
            onClear={clearSlotAt}
            extraLabel={extraSlotLabel}
            onTune={setTuningIndex}
            sourcing={sourcingStates}
            reviewFlags={reviewFlags}
            ruleFlags={activeRules}
            onRefreshVideo={(index) => void refreshSlot(index)}
            refreshingIndex={refreshingIndex}
            mediaKind={mediaKind}
            onRefreshImage={(index) => void refreshSlotImage(index)}
            imageRefreshingIndex={imageRefreshingIndex}
            imageNotFound={imageNotFound}
            onCheckImage={setCheckingImageIndex}
          />
          </div>
          {(rulesChecking || rulesChecked || Object.keys(activeRules).length > 0) && (
            <p
              role="status"
              data-testid="lab-rules-status"
              data-state={rulesChecking ? "checking" : "done"}
              style={{ margin: 0, fontSize: 12, color: rulesChecking ? lab.textSub : lab.text }}
            >
              {rulesChecking
                ? t("lab.rules.checking")
                : t("lab.rules.summary", { n: Object.keys(activeRules).length })}
            </p>
          )}
          <p style={{ margin: 0, fontSize: 12, color: lab.textMuted }}>
            {t("lab.fill.hint")}
          </p>
        </div>
      )}

      {uid && <TournamentList hostUid={uid} refreshKey={listRefresh} />}
      {/* ENTRY-NAME 화면 PR A (D-170 · 문구 8) — 첫 화면 맨 아래 작은 칸. */}
      {uid && <NameBudgetField settings={nameLookupSettings} onSaved={setNameLookupSettings} />}

      {/* LAB-UX-1 — 체인의 쿼터 확인 창(결정 3). 견적은 드라이런이라 0콜이다. */}
      {quotaPreview && (
        <SourcingQuotaDialog
          preview={quotaPreview}
          onCancel={cancelVideoChain}
          onRun={() => void runVideoChain()}
        />
      )}

      {/* IMAGE-1 — [만들기 매뉴얼] 창 · [토너먼트 생성] 확인창(마티오 메모 · D-77 보충). */}
      <PublishConfirmDialog
        open={confirmOpen}
        mismatch={mismatchList}
        onGoTo={(i) => {
          setConfirmOpen(false);
          scrollToSlot(i);
        }}
        onBack={() => setConfirmOpen(false)}
        onManual={() => setManualOpen(true)}
        onPublish={() => {
          setConfirmOpen(false);
          void publish();
        }}
      />
      {/* 확인창의 [만들기 매뉴얼 다시 보기]는 확인창 위에 겹쳐 연다(체크한 칸이 그대로 남는다). */}
      <MakingManualDialog open={manualOpen} onClose={() => setManualOpen(false)} />
      {clearAllOpen && <ClearAllDialog onCancel={() => setClearAllOpen(false)} onConfirm={clearEverySlot} />}

      {/* IMAGE-1 PR 2 — [이미지 주소 한꺼번에 넣기](이미지 대회 전용). */}
      {imageLinksOpen && mediaKind !== "video" && (
        <ImageLinksModal onClose={() => setImageLinksOpen(false)} onSubmit={importImageLines} />
      )}
      {/* LAB-EV-1 — 검수기(W4)와 슬롯 미세조정(W5). 둘 다 STEP 2 전용. */}
      <YouTubeInspectorModal
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        blankIndexes={blankSlotIndexes(contestants, TOTAL_CONTESTANTS)}
        entryUnit={entryUnit}
        extras={extractExtras}
        onApply={applyVideoSlots}
      />
      {/* IMAGE-1 PR 3 (원장 D-92) — 그림 확인 창. [새 이미지 찾기]는 검색으로 들어온 칸에만(기존 규칙 그대로). */}
      {checkingImageIndex !== null && contestants[checkingImageIndex]?.imageUrl && (
        <ImageCheckDialog
          index={checkingImageIndex}
          draft={contestants[checkingImageIndex]}
          onRefresh={
            imageRefreshVisible(contestants[checkingImageIndex], mediaKind)
              ? () => void refreshSlotImage(checkingImageIndex)
              : undefined
          }
          refreshing={imageRefreshingIndex === checkingImageIndex}
          onClose={() => setCheckingImageIndex(null)}
        />
      )}
      {tuningIndex !== null && contestants[tuningIndex]?.videoId && (
        <SlotVideoTuner
          index={tuningIndex}
          draft={contestants[tuningIndex]}
          onRetime={(startSec, durationSec) => retimeSlot(tuningIndex, startSec, durationSec)}
          onReframe={(patch) => reframeSlot(tuningIndex, patch)}
          onRemove={() => removeSlotVideo(tuningIndex)}
          onClose={() => setTuningIndex(null)}
        />
      )}
    </main>
  );
}
