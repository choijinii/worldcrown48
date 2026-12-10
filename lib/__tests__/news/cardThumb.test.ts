/**
 * 기사 카드 그림 한 가지 순서(대표 2026-12-10) — 기사 사진 먼저 · 없으면 본문 그림 · 둘 다 없으면 null(왕관 마크).
 * 같은 기사는 어느 화면(피치 · 뉴스룸 홈 · 아레나 홈 · 라커룸)에서든 같은 사진.
 */
import { describe, expect, it } from "vitest";
import { bodyHeroThumb, cardThumb, photoThumb } from "@/lib/news/cardThumb";

const hero = (imageUrl: string) => ({ type: "hero", imageUrl });
const lead = { type: "lead", text: "본문" };

describe("cardThumb — 기사 문서에서 카드 그림 고르기", () => {
  it("기사 사진이 먼저 — 작은 사본(thumbUrl) 먼저, 없으면 원본(url)", () => {
    const body = { ko: [hero("hero.jpg"), lead], en: [], es: [] };
    expect(cardThumb({ body, photo: { url: "photo.jpg", thumbUrl: "photo_t.jpg" } })).toBe("photo_t.jpg");
    expect(cardThumb({ body, photo: { url: "photo.jpg" } })).toBe("photo.jpg");
  });
  it("기사 사진이 없으면 본문 hero 그림(ko → en → es)", () => {
    expect(cardThumb({ body: { ko: [lead], en: [hero("en.jpg")], es: [] } })).toBe("en.jpg");
    expect(cardThumb({ body: { ko: [hero("ko.jpg")], en: [hero("en.jpg")], es: [] }, photo: null })).toBe("ko.jpg");
  });
  it("둘 다 없거나 모양이 이상하면 null", () => {
    expect(cardThumb({ body: { ko: [lead], en: [], es: [] } })).toBeNull();
    expect(cardThumb({})).toBeNull();
    expect(cardThumb({ body: "x", photo: { url: 3, thumbUrl: "" } })).toBeNull();
  });
  it("낱개 함수", () => {
    expect(photoThumb({ thumbUrl: "", url: "u.jpg" })).toBe("u.jpg");
    expect(bodyHeroThumb({ ko: [hero("")], en: [], es: [hero("es.jpg")] })).toBe("es.jpg");
  });
});
