/**
 * Seed-data contract for the `categories` collection (TX-0 §3 item 2 · §4).
 *
 * The runnable seeder is `functions/scripts/seed-categories.mjs` (firebase-admin,
 * needs credentials). Its canonical 10-category payload lives in the pure
 * `seed-categories.lib.mjs` so it unit-tests here with no network — matching the
 * repo's "pure data/logic in a testable module" convention (seed-preview.lib.mjs).
 *
 * These tests are the single guard that the seed matches the 대표-confirmed
 * launch plan: 1차 KPOP·CREATOR(live) → 2차 KDRAMA·ESPORTS → 3차 ANIME_WEBTOON·
 * GLOBAL_POP·HOLLYWOOD, and FOOTBALL·GAMING·OTHER = hidden 보존 (§4 매핑표).
 */
import { describe, it, expect } from "vitest";
import { validateCategoryDoc } from "@/lib/taxonomy/category";
import { SEED_CATEGORIES, planAddCategory, planSetStatus } from "../../../functions/scripts/seed-categories.lib.mjs";

describe("SEED_CATEGORIES", () => {
  it("registers exactly the 11 categories", () => {
    expect(SEED_CATEGORIES.map((c) => c.id).sort()).toEqual(
      [
        "ANIME_WEBTOON",
        "CELEB",
        "CREATOR",
        "ESPORTS",
        "FOOTBALL",
        "GAMING",
        "GLOBAL_POP",
        "HOLLYWOOD",
        "KDRAMA",
        "KPOP",
        "OTHER",
      ].sort(),
    );
  });

  it("every seed doc is a well-formed CategoryDoc (schema)", () => {
    for (const c of SEED_CATEGORIES) {
      expect(() => validateCategoryDoc(c)).not.toThrow();
    }
  });

  it("assigns status + phase per the 대표-confirmed launch plan (§3 item 2)", () => {
    const by = Object.fromEntries(SEED_CATEGORIES.map((c) => [c.id, c]));
    // 1차 (live · phase 1)
    expect([by.KPOP.status, by.KPOP.phase]).toEqual(["live", 1]);
    expect([by.CREATOR.status, by.CREATOR.phase]).toEqual(["live", 1]);
    // 2차 (scheduled · phase 2)
    expect([by.KDRAMA.status, by.KDRAMA.phase]).toEqual(["scheduled", 2]);
    expect([by.ESPORTS.status, by.ESPORTS.phase]).toEqual(["scheduled", 2]);
    // 3차 (scheduled · phase 3)
    expect([by.ANIME_WEBTOON.status, by.ANIME_WEBTOON.phase]).toEqual(["scheduled", 3]);
    expect([by.GLOBAL_POP.status, by.GLOBAL_POP.phase]).toEqual(["scheduled", 3]);
    expect([by.HOLLYWOOD.status, by.HOLLYWOOD.phase]).toEqual(["scheduled", 3]);
    // hidden 보존 (§4: FOOTBALL·GAMING·OTHER)
    expect(by.FOOTBALL.status).toBe("hidden");
    expect(by.GAMING.status).toBe("hidden");
    expect(by.OTHER.status).toBe("hidden");
  });

  it("has unique, strictly increasing display order across all 11", () => {
    const orders = SEED_CATEGORIES.map((c) => c.order);
    expect(new Set(orders).size).toBe(orders.length); // unique
    const sorted = [...orders].sort((a, b) => a - b);
    expect(orders).toEqual(sorted); // already in ascending order
  });

  it("carries all three locale names for every category (i18n §10)", () => {
    for (const c of SEED_CATEGORIES) {
      expect(c.name.ko).toBeTruthy();
      expect(c.name.en).toBeTruthy();
      expect(c.name.es).toBeTruthy();
    }
  });
});

/** 실서비스 2026-12-29 모양 — CELEB 이 없던 때(order 1~10). */
const before = () =>
  SEED_CATEGORIES.filter((c) => c.id !== "CELEB").map((c, i) => ({ ...c, name: { ...c.name }, order: i + 1 }));

describe("CELEB (쪽지 D-184)", () => {
  const celeb = SEED_CATEGORIES.find((c) => c.id === "CELEB");

  it("예정 · CREATOR 와 같은 phase · CREATOR 바로 다음 · 탭 CELEB · 한국어 글 셀럽", () => {
    expect(celeb).toMatchObject({ status: "scheduled", phase: 1, name: { ko: "셀럽", en: "CELEB", es: "CELEB" } });
    expect(SEED_CATEGORIES.map((c) => c.id).slice(0, 4)).toEqual(["KPOP", "CREATOR", "CELEB", "KDRAMA"]);
  });

  it("더하기 계획 — 새 문서 1개 · order 는 KPOP · CREATOR 둘만 · 나머지 8개 그대로", () => {
    const plan = planAddCategory(before(), "CELEB");
    expect(plan).toEqual({ exists: false, create: celeb, reorder: [{ id: "KPOP", from: 1, to: 0 }, { id: "CREATOR", from: 2, to: 1 }] });
  });

  it("이미 있으면 덮지 않는다 — 이름 · 상태 · 순서를 운영자가 바꿨어도 계획이 비어 있다", () => {
    const now = [...before(), { ...celeb!, status: "live" as const, order: 77 }];
    expect(planAddCategory(now, "CELEB")).toEqual({ exists: true, create: null, reorder: [] });
  });

  it("순서가 겹치게 되면 · 3개 넘게 밀어야 하면 · 모르는 id 면 던진다", () => {
    const clash = [...before(), { id: "NEWCAT", name: { ko: "x", en: "x", es: "x" }, status: "hidden" as const, phase: 0, order: 0 }];
    expect(() => planAddCategory(clash, "CELEB")).toThrow(/order/);
    const far = before().map((c) => ({ ...c, order: c.order + 20 }));
    expect(() => planAddCategory(far, "CELEB")).toThrow(/3/);
    expect(() => planAddCategory(before(), "NOPE")).toThrow(/NOPE/);
  });

  it("상태 바꾸기 계획 — scheduled → live · 이미 live 면 할 일 없음 · 없는 카테고리 · 틀린 상태는 던진다", () => {
    const now = [...before(), celeb!];
    expect(planSetStatus(now, "CELEB", "live")).toEqual({ id: "CELEB", from: "scheduled", to: "live", changed: true });
    expect(planSetStatus([{ ...celeb!, status: "live" }], "CELEB", "live").changed).toBe(false);
    expect(() => planSetStatus(before(), "CELEB", "live")).toThrow(/CELEB/);
    expect(() => planSetStatus(now, "CELEB", "open")).toThrow(/open/);
  });
});
