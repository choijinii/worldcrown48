import { describe, expect, it, vi } from "vitest";
import {
  LOOKUP_BATCH,
  applyLookupResults,
  lookupEntriesFor,
  runNameLookup,
  summarizeLookup,
  type LookupResult,
} from "@/lib/lab/officialNames";
import type { ContestantDraft } from "@/lib/lab/tournamentDoc";

// ENTRY-NAME 화면 PR A (원장 D-170) — 편집기가 AI 채우기 직후 칸마다 공식 이름을 찾는다.

const slot = (name: string, extra: Partial<ContestantDraft> = {}): ContestantDraft => ({
  name,
  nationality: "KR",
  affiliation: "IVE",
  imageSearchKeyword: `IVE ${name} stage`,
  ...extra,
});

describe("lookupEntriesFor — 보내는 칸", () => {
  it("이름 · 소속 · 그림 검색어 · 영상 제목 · 이름 출처 · 지금 영어를 싣는다 · 출처를 모르면 manual(덮지 않음)", () => {
    const drafts = [
      slot("장리인", { nameSource: "ai", videoTitle: "아이브 이서 직캠", officialEn: "" }),
      slot("이서", { officialEn: "Leeseo" }),
    ];
    expect(lookupEntriesFor(drafts, [0, 1])).toEqual([
      { name: "장리인", affiliation: "IVE", imageSearchKeyword: "IVE 장리인 stage", videoTitle: "아이브 이서 직캠", nameSource: "ai", currentEn: "" },
      { name: "이서", affiliation: "IVE", imageSearchKeyword: "IVE 이서 stage", videoTitle: "", nameSource: "manual", currentEn: "Leeseo" },
    ]);
  });
});

describe("applyLookupResults — 칸에 붙이기", () => {
  it("찾음 → 영어 칸 · 바꿨으면 한글도 바꾸고 AI 이름을 남긴다 · 확인 필요 → 표시만(이름 그대로)", () => {
    const drafts = [slot("장리인", { nameSource: "ai" }), slot("이서"), slot("모름")];
    const results: LookupResult[] = [
      { ko: "이서", en: "Leeseo", status: "found", source: "web", renamed: true, aiName: "장리인" },
      { ko: "이서", en: "Leeseo", status: "found", source: "dictionary" },
      { ko: "모름", en: "", status: "check", source: "none", reason: "not-found" },
    ];
    const out = applyLookupResults(drafts, [0, 1, 2], results);
    expect(out[0]).toMatchObject({ name: "이서", officialEn: "Leeseo", nameLookup: { status: "found", aiName: "장리인" } });
    expect(out[1]).toMatchObject({ name: "이서", officialEn: "Leeseo", nameLookup: { status: "found" } });
    expect(out[1].nameLookup).toEqual({ status: "found" });
    expect(out[2]).toMatchObject({ name: "모름", nameLookup: { status: "check", reason: "not-found" } });
    expect(out[2].officialEn).toBeUndefined();
    expect(drafts[0].name).toBe("장리인"); // 원본은 그대로(새 배열)
  });

  it("보낸 뒤 이름을 손으로 고친 칸에는 붙이지 않는다(보낸 이름과 지금 이름이 다르면 건너뜀)", () => {
    const drafts = [slot("이서", { nameSource: "manual" }), slot("b")];
    const out = applyLookupResults(drafts, [0, 1], [
      { ko: "장리인", en: "Zhang", status: "found", source: "web" },
      { ko: "b", en: "B", status: "found", source: "web" },
    ], ["장리인", "b"]);
    expect(out[0]).toBe(drafts[0]);
    expect(out[1].officialEn).toBe("B");
  });

  it("결과 수가 칸 수와 다르면 아무것도 붙이지 않는다(엉뚱한 칸에 붙지 않게)", () => {
    const drafts = [slot("a"), slot("b")];
    expect(applyLookupResults(drafts, [0, 1], [{ ko: "a", en: "A", status: "found", source: "dictionary" }])).toBe(drafts);
  });
});

describe("summarizeLookup — 끝난 알림 숫자", () => {
  it("찾음 n · 확인 필요 m", () => {
    expect(
      summarizeLookup([
        { ko: "a", en: "A", status: "found", source: "dictionary" },
        { ko: "b", en: "", status: "check", source: "none", reason: "not-found" },
        { ko: "c", en: "C", status: "found", source: "web" },
      ]),
    ).toEqual({ found: 2, check: 1 });
  });
});

describe("runNameLookup — 12칸씩 4번(진행 숫자 12 → 24 → 36 → 48 · 대표 2026-12-29)", () => {
  it("48칸 → 4번 · 진행 12 · 24 · 36 · 48 · 결과를 칸 순서대로 모은다", async () => {
    expect(LOOKUP_BATCH).toBe(12);
    const drafts = Array.from({ length: 48 }, (_, i) => slot(`n${i}`, { nameSource: "ai" }));
    const call = vi.fn(async (entries: { name: string }[]) => ({
      results: entries.map((e) => ({ ko: e.name, en: e.name.toUpperCase(), status: "found" as const, source: "web" as const })),
      budgetReached: false,
    }));
    const progress: number[] = [];
    const out = await runNameLookup(drafts, drafts.map((_, i) => i), call, (done) => progress.push(done));
    expect(call).toHaveBeenCalledTimes(4);
    expect(call.mock.calls.map((c) => c[0].length)).toEqual([12, 12, 12, 12]);
    expect(progress).toEqual([12, 24, 36, 48]);
    expect(out.results.map((r) => r.ko)).toEqual(drafts.map((d) => d.name));
    expect(out.budgetReached).toBe(false);
  });

  it("빈 이름 칸은 보내지 않는다", async () => {
    const drafts = [slot("a"), slot(""), slot("c")];
    const call = vi.fn(async (entries: { name: string }[]) => ({
      results: entries.map((e) => ({ ko: e.name, en: "X", status: "found" as const, source: "web" as const })),
      budgetReached: false,
    }));
    const out = await runNameLookup(drafts, [0, 1, 2], call, () => {});
    expect(out.indexes).toEqual([0, 2]);
  });

  it("한도에 닿으면 남은 묶음은 부르지 않고 budgetReached", async () => {
    const drafts = Array.from({ length: 60 }, (_, i) => slot(`n${i}`));
    const call = vi.fn(async (entries: { name: string }[]) => ({
      results: entries.map((e) => ({ ko: e.name, en: "" as const, status: "check" as const, source: "none" as const, reason: "not-found" as const })),
      budgetReached: true,
    }));
    const out = await runNameLookup(drafts, drafts.map((_, i) => i), call, () => {});
    expect(call).toHaveBeenCalledTimes(1);
    expect(out.budgetReached).toBe(true);
    expect(out.indexes).toHaveLength(12);
  });

  it("호출이 실패하면 거기서 멈추고 그때까지의 결과만 — 편집은 막지 않는다", async () => {
    const drafts = Array.from({ length: 60 }, (_, i) => slot(`n${i}`));
    let n = 0;
    const call = vi.fn(async (entries: { name: string }[]) => {
      if (++n === 2) throw new Error("internal");
      return { results: entries.map((e) => ({ ko: e.name, en: "E", status: "found" as const, source: "web" as const })), budgetReached: false };
    });
    const out = await runNameLookup(drafts, drafts.map((_, i) => i), call, () => {});
    expect(out.indexes).toHaveLength(12);
    expect(out.failed).toBe(true);
  });
});

describe("문구 8줄 — 대표 승인(2026-12-21) 글자 그대로", () => {
  it("세 언어 모두", async () => {
    const { resolveMessage } = await import("@/lib/i18n/messages");
    const r = (lang: "ko" | "en" | "es", k: string, v?: Record<string, string | number>) =>
      resolveMessage(lang, k as Parameters<typeof resolveMessage>[1], v);
    expect([r("ko", "lab.officialName.check"), r("en", "lab.officialName.check"), r("es", "lab.officialName.check")]).toEqual(["이름 확인 필요", "Check name", "Revisar nombre"]);
    expect(r("ko", "lab.officialName.checkDesc")).toBe("공식 이름을 찾지 못했거나, 찾은 이름이 영상 · 검색어 속 사람과 달라요.");
    expect(r("ko", "lab.officialName.renamed")).toBe("공식 이름으로 바꿈");
    expect(r("ko", "lab.officialName.renamedDesc", { name: "장리인" })).toBe("AI가 쓴 이름: 장리인");
    expect(r("en", "lab.officialName.progress", { n: 12, total: 48 })).toBe("Finding official names… (12/48)");
    expect(r("ko", "lab.officialName.done", { n: 40, m: 8 })).toBe("공식 이름 40개 찾음 · 확인 필요 8개");
    expect(r("ko", "lab.officialName.budgetReached", { amount: 15 })).toBe("이번 달 이름 검색비 한도(15달러)에 닿아 이름 찾기를 멈췄습니다. 다음 달 1일에 다시 켜집니다.");
    expect(r("en", "lab.officialName.budgetReached", { amount: 15 })).toBe("Name search stopped: this month's budget ($15) has been reached. It restarts on the 1st of next month.");
    expect(r("es", "lab.officialName.budgetLabel")).toBe("Límite mensual de búsqueda de nombres (USD)");
  });
});
