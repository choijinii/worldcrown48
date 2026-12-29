// STAGE-EDGE-FADE (대표 2026-12-29) — 이미지 대회 무대 사진 끝을 부드럽게: 칸 너비의 6% · 맞닿는 쪽 끝만.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STAGE_EDGE_FADE_PCT, stillFadeSides } from "@/lib/arena/stageEdgeFade";

const css = readFileSync(join(__dirname, "../../../components/arena/stage.module.css"), "utf8");
function rule(selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = css.match(new RegExp(`${esc}\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`${selector} 규칙이 없음`);
  return m[1];
}

describe("사진 끝을 부드럽게 — 무대 값", () => {
  it("값은 칸 너비의 6% (비교 시험 페이지에서 고름)", () => {
    expect(STAGE_EDGE_FADE_PCT).toBe(6);
  });

  it("맞닿는 쪽: 세로 사진 = 왼쪽·오른쪽 · 가로 사진 = 위·아래 · 딱 정사각형 = 없음 · 크기 모름 = 없음", () => {
    expect(stillFadeSides(640, 1136)).toBe("x");
    expect(stillFadeSides(1600, 1068)).toBe("y");
    expect(stillFadeSides(800, 800)).toBe("none");
    expect(stillFadeSides(0, 0)).toBe("none");
  });

  it("그림 칸만 크기 기준(container) — 6% 는 칸 너비(cqw) 기준 · 영상 칸(.poster)에는 걸지 않는다", () => {
    expect(rule('.poster[data-still="true"]')).toMatch(/container-type:\s*size/);
    expect(rule(".poster")).not.toMatch(/container-type/);
  });

  it("앞 사진은 사진 크기 그대로 칸 가운데 (자르지 않음 · 늘리지 않음)", () => {
    const r = rule('.poster img.stillFit[data-fade]');
    expect(r).toMatch(/width:\s*min\(100cqw,\s*calc\(100cqh \* var\(--still-ratio\)\)\)/);
    expect(r).toMatch(/height:\s*min\(100cqh,\s*calc\(100cqw \/ var\(--still-ratio\)\)\)/);
  });

  it("세로 사진은 왼쪽·오른쪽 끝만, 가로 사진은 위·아래 끝만 6cqw 에 걸쳐 투명해진다", () => {
    const x = rule('.poster img.stillFit[data-fade="x"]');
    expect(x).toMatch(/mask-image:\s*linear-gradient\(to right, transparent 0, black 6cqw, black calc\(100% - 6cqw\), transparent 100%\)/);
    const y = rule('.poster img.stillFit[data-fade="y"]');
    expect(y).toMatch(/mask-image:\s*linear-gradient\(to bottom, transparent 0, black 6cqw, black calc\(100% - 6cqw\), transparent 100%\)/);
  });
});
