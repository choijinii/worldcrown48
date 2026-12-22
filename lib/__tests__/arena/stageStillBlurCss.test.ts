// IMAGE-STAGE-1 후속 — 이미지 대회 사진 뒤 흐린 배경의 흐림 정도.
// 대표 2026-12-22: 18px 은 사진과 질감 차이가 커서 9px(50% 감소)로 줄인다.
// 밝기는 대표 눈검사 뒤 정한다(지금 0.7).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "../../../components/arena/stage.module.css"), "utf8");

function stillBlurRule(): string {
  const m = css.match(/\.poster img\.stillBlur\s*\{([^}]*)\}/);
  if (!m) throw new Error(".poster img.stillBlur 규칙이 없음");
  return m[1];
}

describe("이미지 대회 흐린 배경", () => {
  it("흐림 기본값은 9px", () => {
    expect(stillBlurRule()).toMatch(/filter:\s*blur\(var\(--arena-still-blur,\s*9px\)\)/);
  });

  it("18px 은 더 이상 쓰지 않는다", () => {
    expect(stillBlurRule()).not.toMatch(/18px/);
  });
});
