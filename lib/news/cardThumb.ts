/**
 * 기사 카드 그림 — 한 가지 순서(대표 2026-12-10).
 *   기사 사진(`photo` 칸 · 작은 사본 먼저) → 본문 hero 그림 → null(화면이 왕관 마크를 그린다).
 * 같은 기사는 어느 화면(피치 · 뉴스룸 홈 · 아레나 홈 · 라커룸)에서든 같은 사진이 나와야 하므로,
 * 기사 문서를 읽는 곳은 모두 이 파일을 지난다.
 */
import type { LocalizedBlocks } from "@/lib/news/articleDoc";

/** 본문 hero 블록의 그림(ko → en → es 순서로 처음 나오는 것). */
export function bodyHeroThumb(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Partial<LocalizedBlocks>;
  for (const l of ["ko", "en", "es"] as const) {
    const blocks = b[l];
    const hero = Array.isArray(blocks) ? blocks.find((x) => x.type === "hero") : undefined;
    if (hero && hero.type === "hero" && hero.imageUrl) return hero.imageUrl;
  }
  return null;
}

/** 기사 사진(`photo` 칸) — 작은 사본 먼저, 없으면 원본. */
export function photoThumb(photo: unknown): string | null {
  const p = (photo ?? null) as { url?: unknown; thumbUrl?: unknown } | null;
  for (const u of [p?.thumbUrl, p?.url]) if (typeof u === "string" && u) return u;
  return null;
}

/** 두 값 가운데 고르기 — 기사 사진 먼저, 없으면 본문 그림. */
export function pickCardThumb(photo: string | null | undefined, hero: string | null | undefined): string | null {
  return photo || hero || null;
}

/** 기사 문서에서 바로 카드 그림을 고른다. */
export function cardThumb(doc: { body?: unknown; photo?: unknown }): string | null {
  return pickCardThumb(photoThumb(doc.photo), bodyHeroThumb(doc.body));
}
