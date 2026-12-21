import { describe, expect, it } from "vitest";
import { planDictionaryRows } from "../../scripts/seed-official-names.lib.mjs";

// ENTRY-NAME-2 — 우리 이름 사전 채우기: 발행된 대회의 엔트리 중 영어 칸이 찬 짝을 모은다.
describe("planDictionaryRows", () => {
  const T = [{ id: "a", status: "active" }, { id: "b", status: "closed" }, { id: "d", status: "draft" }];
  const C = [
    { tournamentId: "a", name: "이서", affiliation: "IVE", nameI18n: { ko: "이서", en: "Leeseo", es: "Leeseo" } },
    { tournamentId: "b", name: "이서", affiliation: "IVE", nameI18n: { ko: "이서", en: "Leeseo", es: "Leeseo" } }, // 같은 짝 — 하나
    { tournamentId: "a", name: "민지", affiliation: "NewJeans", nameI18n: { ko: "민지", en: "Minji" } },
    { tournamentId: "b", name: "민지", affiliation: "NewJeans", nameI18n: { ko: "민지", en: "Minjee" } }, // 같은 열쇠 다른 영어 — 둘 다 뺀다
    { tournamentId: "a", name: "갓세븐", affiliation: "", nameI18n: { ko: "갓세븐", en: "" } }, // 빈 영어
    { tournamentId: "a", name: "IVE", affiliation: "", nameI18n: { ko: "IVE", en: "IVE" } }, // 이미 로마자 — 사전에 둘 까닭 없음
    { tournamentId: "a", name: "x", affiliation: "", nameI18n: { ko: "x", en: "엑스" } }, // 한글 영어
    { tournamentId: "d", name: "초안", affiliation: "", nameI18n: { ko: "초안", en: "Draft" } }, // 초안 대회
  ];
  it("발행된 대회 · 찬 영어 · 한글 이름만 — 같은 짝은 하나, 엇갈린 짝은 빼고 알린다", () => {
    const r = planDictionaryRows(T, C);
    expect(r.rows).toEqual([{ ko: "이서", en: "Leeseo", affiliation: "IVE" }]);
    expect(r.conflicts).toEqual([{ ko: "민지", affiliation: "NewJeans", ens: ["Minji", "Minjee"] }]);
  });
});
