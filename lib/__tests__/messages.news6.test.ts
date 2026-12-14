/**
 * NEWS-6 — 인포그래픽 새 모양 5가지 입력 칸 문구(대표 승인 · 지시서 §6 표 글자 그대로).
 * 한 줄로 승인된 묶음(1 · 2 · 3 · 4번)은 자리마다 조각으로 나눠 넣었다 — 글자는 그대로.
 */
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/lib/i18n/messages";

const ROWS: [string, string, string, string][] = [
  // 1 — 그림 종류(막대 · 원 뒤에 더함)
  ["newsdesk.fig.ribbon", "순위 리본", "Rank ribbon", "Cinta de ranking"],
  ["newsdesk.fig.column", "기둥", "Column", "Columnas"],
  ["newsdesk.fig.line", "꺾은선", "Line", "Líneas"],
  ["newsdesk.fig.donut", "도넛", "Donut", "Anillo"],
  ["newsdesk.fig.list", "번호 목록", "Numbered list", "Lista numerada"],
  // 2 — 꺾은선 입력 칸 이름
  ["newsdesk.fig.pointLabel", "가로 칸 이름", "Point label", "Etiqueta del punto"],
  ["newsdesk.fig.lineName", "선 이름", "Line name", "Nombre de la línea"],
  // 3 — 꺾은선 더하기 단추
  ["newsdesk.fig.addPoint", "가로 칸 더하기", "Add point", "Añadir punto"],
  ["newsdesk.fig.addLine", "선 더하기", "Add line", "Añadir línea"],
  // 4 — 번호 목록 입력 칸 이름
  ["newsdesk.fig.itemTitle", "항목 제목", "Item title", "Título del elemento"],
  ["newsdesk.fig.itemText", "덧붙이는 글", "Supporting text", "Texto de apoyo"],
];

describe("NEWS-6 화면 문구 — 승인 글자 그대로", () => {
  for (const [key, ko, en, es] of ROWS) {
    it(key, () => {
      expect((MESSAGES as Record<string, unknown>)[key]).toEqual({ ko, en, es });
    });
  }
});
