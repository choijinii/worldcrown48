/**
 * NEWS-5 — ＋ 고르기 · 인포그래픽 · 요약 띠 입력 칸 문구(대표 승인 2026-12-14 03:04 · 지시서 §6 표 글자 그대로).
 * 한 줄로 승인된 셋 · 넷 묶음(1 · 2 · 3 · 6번)은 자리마다 조각으로 나눠 넣었다 — 글자는 그대로.
 */
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/lib/i18n/messages";

const ROWS: [string, string, string, string][] = [
  // 1 — ＋를 눌렀을 때 고르는 셋
  ["newsdesk.insert.paragraph", "문단", "Paragraph", "Párrafo"],
  ["newsdesk.insert.infographic", "인포그래픽", "Infographic", "Infografía"],
  ["newsdesk.insert.band", "요약 띠", "Summary band", "Banda de resumen"],
  // 2 — 그림 종류
  ["newsdesk.fig.bar", "막대", "Bar", "Barras"],
  ["newsdesk.fig.pie", "원", "Pie", "Circular"],
  // 3 — 입력 칸 이름
  ["newsdesk.fig.title", "제목", "Title", "Título"],
  ["newsdesk.fig.desc", "설명 한 줄", "One-line description", "Descripción en una línea"],
  ["newsdesk.fig.label", "항목 이름", "Label", "Etiqueta"],
  ["newsdesk.fig.number", "숫자", "Number", "Número"],
  // 4 · 5
  ["newsdesk.fig.addItem", "항목 더하기", "Add item", "Añadir elemento"],
  ["newsdesk.fig.highlight", "강조", "Highlight", "Destacar"],
  // 6 — 요약 띠 입력 칸 이름(제목 · 설명 한 줄은 3번과 같은 글자 — 같은 열쇠를 쓴다)
  ["newsdesk.band.kicker", "머리 글자", "Kicker", "Antetítulo"],
  // 7 · 8
  ["newsdesk.insert.do", "넣기", "Insert", "Insertar"],
  ["newsdesk.insert.figureLimit", "인포그래픽은 기사 한 건에 2개까지입니다", "Up to 2 infographics per article", "Hasta 2 infografías por artículo"],
];

describe("NEWS-5 승인 문구", () => {
  it.each(ROWS)("%s", (key, ko, en, es) => {
    expect(MESSAGES[key as keyof typeof MESSAGES]).toEqual({ ko, en, es });
  });
});
