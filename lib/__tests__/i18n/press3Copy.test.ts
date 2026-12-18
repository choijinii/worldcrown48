/**
 * PRESS-1 PR 3 — 화면 문구가 대표 승인 표와 글자까지 같다.
 *   기사 지면 3줄: 원래 지시서 §5(2026-11-23 · 11-26) / 뉴스데스크 사진 칸 5줄: 2026-12-07 / 다시 발행 · 고친 시각: 2026-12-09
 * 표는 설계 문서 docs/superpowers/specs/2026-12-07-press-1-pr3-photo-design.md 2절 · 5-3a 를 그대로 옮긴 것이다.
 *
 * "사진: {작가} · {라이선스}" 는 작가 · 라이선스가 링크라 화면이 조각을 따로 그린다 — 사전에는 머리 글자("사진:")만 둔다.
 */
import { describe, expect, it } from "vitest";
import { MESSAGES, type MessageKey } from "@/lib/i18n/messages";

type Row = [key: MessageKey, ko: string, en: string, es: string];

const TABLE: Row[] = [
  ["news.article.photoNote", "이해를 돕기 위한 이미지이며, 기사와 직접 관련이 없을 수 있습니다.", "Illustrative image. It may not be directly related to this article.", "Imagen ilustrativa. Puede no estar directamente relacionada con este artículo."],
  ["news.article.sources", "출처", "Sources", "Fuentes"],
  ["news.article.photoLabel", "사진:", "Photo:", "Foto:"],
  ["news.article.revisedAt", "고친 시각 {time}", "Updated {time}", "Actualizado {time}"],
  ["newsdesk.photo.choose", "사진 고르기", "Choose photo", "Elegir foto"],
  ["newsdesk.photo.upload", "사진 직접 넣기", "Upload photo", "Subir foto"],
  ["newsdesk.photo.creditLabel", "사진 출처 (작가 · 사이트)", "Photo credit (creator · site)", "Crédito de la foto (autor · sitio)"],
  ["newsdesk.photo.creditRequired", "사진 출처를 적어 주세요.", "Please add a photo credit.", "Añade el crédito de la foto."],
  ["newsdesk.republish", "다시 발행", "Republish", "Volver a publicar"],
];

describe("PRESS-1 PR 3 승인 문구", () => {
  for (const [key, ko, en, es] of TABLE) {
    it(`${key}`, () => {
      expect(MESSAGES[key]).toEqual({ ko, en, es });
    });
  }
});

describe("NEWS-11 승인 문구(대표 2026-12-17 23:44) · [사진 바꾸기] 문구는 없어졌다", () => {
  it("newsdesk.insert.photo", () => {
    expect(MESSAGES["newsdesk.insert.photo" as MessageKey]).toEqual({ ko: "사진", en: "Photo", es: "Foto" });
  });
  it("newsdesk.photo.change 없음", () => {
    expect(Object.prototype.hasOwnProperty.call(MESSAGES, "newsdesk.photo.change")).toBe(false);
  });
});
