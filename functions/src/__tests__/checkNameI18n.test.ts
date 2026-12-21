import { describe, it, expect } from "vitest";
import { nameI18nProblem, checkNameI18n } from "../../scripts/check-name-i18n.lib.mjs";

// ENTRY-NAME-1 §4-5 — 열린 대회의 엔트리 영어·스페인어 이름이 비었거나 한글이 든 것을 센다(읽기 전용).

const ok = (en: string, es = en) => ({ name: "방탄소년단", nameI18n: { ko: "방탄소년단", en, es } });

describe("nameI18nProblem", () => {
  it("영어 이름이 차 있으면 문제 없음", () => {
    expect(nameI18nProblem(ok("BTS"))).toBeNull();
    expect(nameI18nProblem(ok("Girls' Generation"))).toBeNull();
  });

  it("빈 문자열 · 공백 · 칸 없음 = 빈칸", () => {
    expect(nameI18nProblem(ok(""))).toBe("empty-en");
    expect(nameI18nProblem(ok("  "))).toBe("empty-en");
    expect(nameI18nProblem({ name: "갓세븐" })).toBe("empty-en");
    expect(nameI18nProblem({ name: "갓세븐", nameI18n: null })).toBe("empty-en");
  });

  it("en 은 찼는데 es 만 비면 es 빈칸", () => {
    expect(nameI18nProblem(ok("GOT7", ""))).toBe("empty-es");
  });

  it("한글이 든 이름 — 통째 한글이든 섞였든", () => {
    expect(nameI18nProblem(ok("갓세븐"))).toBe("hangul-en");
    expect(nameI18nProblem(ok("Nana 및 Vespera Dance"))).toBe("hangul-en");
    expect(nameI18nProblem(ok("GOT7", "갓세븐"))).toBe("hangul-es");
  });

  it("한글 이름 칸이 로마자여도(IVE) en 이 같으면 문제 없음", () => {
    expect(nameI18nProblem({ name: "IVE", nameI18n: { ko: "IVE", en: "IVE", es: "IVE" } })).toBeNull();
  });
});

describe("checkNameI18n", () => {
  const tournaments = [
    { id: "open", status: "active", title: "열린 대회" },
    { id: "closed", status: "closed", title: "마감" },
    { id: "draft", status: "draft", title: "초안" },
  ];
  const contestants = [
    { id: "a", tournamentId: "open", order: 2, ...ok("") },
    { id: "b", tournamentId: "open", order: 1, ...ok("BTS") },
    { id: "c", tournamentId: "open", order: 3, name: "Nana 및 Vespera Dance", nameI18n: { ko: "x", en: "", es: "" } },
    { id: "d", tournamentId: "closed", order: 1, ...ok("") },
    { id: "e", tournamentId: "draft", order: 1, ...ok("") },
  ];

  it("열린 대회(active)만 세고, 문제 있는 엔트리를 순서대로 돌려준다", () => {
    const r = checkNameI18n(tournaments, contestants);
    expect(r.tournaments).toBe(1);
    expect(r.checked).toBe(3);
    expect(r.problems.map((p: { id: string; problem: string }) => [p.id, p.problem])).toEqual([
      ["a", "empty-en"],
      ["c", "empty-en"],
    ]);
    expect(r.problems[0]).toMatchObject({ tournamentId: "open", order: 2, name: "방탄소년단" });
  });

  it("모두 차 있으면 문제 0", () => {
    expect(checkNameI18n([tournaments[0]], [contestants[1]]).problems).toEqual([]);
  });
});
