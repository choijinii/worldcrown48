/**
 * officialNames — 편집기의 공식 이름 찾기 (ENTRY-NAME 화면 PR A · 원장 D-170 · 대표 승인 2026-12-21).
 *
 * 채우기 · 영상/그림 찾기가 끝난 뒤 서버 콜러블 `lookupOfficialNames` 를 12칸씩 4번 부른다 — 한 묶음이 끝날 때마다
 * 진행 글(n/전체)이 12 → 24 → 36 → 48 로 오른다(대표 2026-12-29 '가'). 서버 분당 10번(연달아 두 번 채워도 8번) ·
 * 하루 200번(= 채우기 50번)도 이 기준이다. (12-25 에 48칸 한 번으로 바꿨더니 진행 글이 0/48 에 머물렀다.)
 * 한도에 닿거나 호출이 실패하면 거기서 멈춘다 — 편집 · 발행은 막지 않는다. 칸에 붙이는 것은 순수 함수(applyLookupResults)가 한다.
 */
import { httpsCallable } from "firebase/functions";
import { getFunctionsInstance } from "@/lib/firebase";
import type { ContestantDraft, NameSource } from "@/lib/lab/tournamentDoc";
import type { EntryUnit } from "@/lib/types/tournament";

/** 한 번에 보내는 칸 수 — 48칸이면 4번, 진행 글이 12씩 오른다. */
export const LOOKUP_BATCH = 12;

export interface LookupEntryInput {
  name: string;
  affiliation: string;
  imageSearchKeyword: string;
  videoTitle: string;
  nameSource: NameSource;
  currentEn: string;
}

/** 서버 결과(functions/src/core/officialNames/lookupCore.ts LookupResult 와 같은 모양). */
export type LookupResult =
  | { ko: string; en: string; status: "found"; source: string; renamed?: true; aiName?: string }
  | { ko: string; en: ""; status: "check"; source: string; reason: "not-found" | "mismatch" | "kept-name"; found?: { ko: string; en: string } };

export interface LookupResponse {
  results: LookupResult[];
  budgetReached: boolean;
}

export function lookupEntriesFor(drafts: readonly ContestantDraft[], indexes: readonly number[]): LookupEntryInput[] {
  return indexes.map((i) => {
    const d = drafts[i];
    return {
      name: d.name.trim(),
      affiliation: d.affiliation ?? "",
      imageSearchKeyword: d.imageSearchKeyword ?? "",
      videoTitle: d.videoTitle ?? "",
      nameSource: d.nameSource ?? "manual",
      currentEn: d.officialEn ?? "",
    };
  });
}

/**
 * 결과를 칸에 붙인 새 배열. 결과 수가 칸 수와 다르면 그대로 돌려준다(엉뚱한 칸에 붙지 않게).
 * `sentNames`(보낸 이름) — 찾는 동안 이름을 고친 칸은 건너뛴다(찾기는 뒤에서 돌고 편집은 막지 않는다).
 */
export function applyLookupResults(
  drafts: ContestantDraft[],
  indexes: readonly number[],
  results: readonly LookupResult[],
  sentNames?: readonly string[],
): ContestantDraft[] {
  if (results.length !== indexes.length) return drafts;
  const next = drafts.slice();
  indexes.forEach((i, k) => {
    const r = results[k];
    const d = next[i];
    if (!d) return;
    if (sentNames && d.name.trim() !== (sentNames[k] ?? "").trim()) return;
    if (r.status === "found") {
      const renamed = r.renamed === true && r.ko.trim() !== "" && r.ko !== d.name;
      next[i] = {
        ...d,
        ...(renamed ? { name: r.ko } : {}),
        officialEn: r.en,
        nameLookup: renamed ? { status: "found", aiName: r.aiName ?? d.name } : { status: "found" },
      };
    } else {
      const { officialEn: _drop, ...rest } = d;
      void _drop;
      next[i] = { ...rest, nameLookup: { status: "check", reason: r.reason } };
    }
  });
  return next;
}

export function summarizeLookup(results: readonly LookupResult[]): { found: number; check: number } {
  const found = results.filter((r) => r.status === "found").length;
  return { found, check: results.length - found };
}

export interface LookupRun {
  /** 결과를 받은 칸(보낸 순서). */
  indexes: number[];
  results: LookupResult[];
  budgetReached: boolean;
  failed: boolean;
}

/** 이름이 있는 칸만 LOOKUP_BATCH 칸씩 부른다. onProgress(끝난 칸 수, 보낼 칸 수). */
export async function runNameLookup(
  drafts: readonly ContestantDraft[],
  indexes: readonly number[],
  call: (entries: LookupEntryInput[]) => Promise<LookupResponse>,
  onProgress: (done: number, total: number) => void,
): Promise<LookupRun> {
  const todo = indexes.filter((i) => (drafts[i]?.name ?? "").trim() !== "");
  const out: LookupRun = { indexes: [], results: [], budgetReached: false, failed: false };
  for (let b = 0; b < todo.length; b += LOOKUP_BATCH) {
    const part = todo.slice(b, b + LOOKUP_BATCH);
    let res: LookupResponse;
    try {
      res = await call(lookupEntriesFor(drafts, part));
    } catch {
      out.failed = true;
      break;
    }
    if (!Array.isArray(res?.results) || res.results.length !== part.length) {
      out.failed = true;
      break;
    }
    out.indexes.push(...part);
    out.results.push(...res.results);
    onProgress(out.indexes.length, todo.length);
    if (res.budgetReached) {
      out.budgetReached = true;
      break;
    }
  }
  return out;
}

/** 콜러블 한 번. */
export function callLookupOfficialNames(entryUnit?: EntryUnit) {
  const callable = httpsCallable<{ entries: LookupEntryInput[]; entryUnit?: EntryUnit }, LookupResponse>(
    getFunctionsInstance(),
    "lookupOfficialNames",
  );
  return async (entries: LookupEntryInput[]): Promise<LookupResponse> =>
    (await callable({ entries, ...(entryUnit ? { entryUnit } : {}) })).data;
}
