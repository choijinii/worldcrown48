/**
 * 통합 — STAGE-EDGE-FADE-LAB "사진 끝을 부드럽게" 격자(StageEdgeFadeGrid 를 서버 렌더로 그린다).
 *   · 사진 넷 × (컴퓨터 544 칸 4 + 휴대폰 177 칸 4) = 32 칸
 *   · 뒤 = 흐림 9px · 밝기 0.85 고정 · 앞 = 사진이 차지하는 크기 그대로 가운데 · 맞닿는 쪽만 마스크
 *   · 사진을 못 읽은 자리는 칸 대신 안내 한 줄
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { StageEdgeFadeGrid, type EdgePhotoData } from "@/components/admin/lab/StageEdgeFadeGrid";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function find(n: Node, pred: (x: Node) => boolean, out: Node[] = []): Node[] {
  if (pred(n)) out.push(n);
  for (const c of n.childNodes ?? []) find(c, pred, out);
  return out;
}
const text = (n: Node): string => (n.nodeName === "#text" ? n.value ?? "" : (n.childNodes ?? []).map(text).join(""));
const byId = (root: Node, id: string) => find(root, (x) => attr(x, "data-testid") === id);

const photo = (key: string, w: number, h: number): EdgePhotoData => ({
  key,
  title: key,
  name: `엔트리-${key}`,
  url: `https://example.com/${key}.jpg`,
  width: w,
  height: h,
});

function render(photos: Parameters<typeof StageEdgeFadeGrid>[0]["photos"]): Node {
  return parseFragment(renderToStaticMarkup(createElement(StageEdgeFadeGrid, { photos }))) as unknown as Node;
}

describe("StageEdgeFadeGrid", () => {
  const root = render([photo("liv", 640, 1136), photo("ian", 1200, 1600), photo("land", 1600, 1068), photo("sq", 1280, 1600)]);
  const cells = byId(root, "edge-lab-cell");
  const cellOf = (key: string, box: number, pct: number) =>
    cells.find((c) => attr(c, "data-photo") === key && attr(c, "data-box") === String(box) && attr(c, "data-pct") === String(pct))!;
  const front = (c: Node) => find(c, (x) => attr(x, "data-testid") === "edge-lab-still")[0];

  it("사진 넷 × 8 칸 = 32 칸 · 컴퓨터 칸 544 · 휴대폰 칸 177", () => {
    expect(cells).toHaveLength(32);
    expect(cells.filter((c) => attr(c, "data-box") === "544")).toHaveLength(16);
    expect(cells.filter((c) => attr(c, "data-box") === "177")).toHaveLength(16);
  });

  it("뒤 흐림 그림 = 흐림 9px · 밝기 0.85 (모든 칸)", () => {
    for (const c of cells) {
      const blur = find(c, (x) => attr(x, "data-testid") === "edge-lab-still-blur")[0];
      expect(attr(blur, "style")).toContain("filter:blur(9px) brightness(0.85)");
    }
  });

  it("세로 사진 6% 컴퓨터 칸: 앞 사진은 차지하는 크기로 가운데 · 왼쪽·오른쪽만 마스크", () => {
    const s = attr(front(cellOf("liv", 544, 6)), "style")!;
    expect(s).toContain("width:306.5px");
    expect(s).toContain("height:544px");
    expect(s).toContain("left:118.8px");
    expect(s).toContain("top:0px");
    expect(s).toContain("mask-image:linear-gradient(to right, transparent 0px, black 32.6px, black calc(100% - 32.6px), transparent 100%)");
  });

  it("가로 사진 10% 휴대폰 칸: 위·아래만 마스크", () => {
    const s = attr(front(cellOf("land", 177, 10)), "style")!;
    expect(s).toContain("mask-image:linear-gradient(to bottom, transparent 0px, black 17.7px, black calc(100% - 17.7px), transparent 100%)");
  });

  it("0% 칸은 마스크 없음(지금 무대와 같음)", () => {
    expect(attr(front(cellOf("ian", 544, 0)), "style")).not.toContain("mask-image");
  });

  it("값 글자 · 사진 제목에 이름과 원본 크기", () => {
    expect(text(find(cellOf("sq", 177, 3), (x) => attr(x, "data-testid") === "edge-lab-label")[0])).toBe(
      "사진 끝 부드럽게 3% (5.3px) · 밝기 0.85 · 흐림 9px",
    );
    expect(byId(root, "edge-lab-photo-title").map(text)).toEqual([
      "liv · 엔트리-liv · 원본 640×1136",
      "ian · 엔트리-ian · 원본 1200×1600",
      "land · 엔트리-land · 원본 1600×1068",
      "sq · 엔트리-sq · 원본 1280×1600",
    ]);
  });

  it("사진을 못 읽은 자리는 안내 한 줄", () => {
    const r = render([{ key: "liv", title: "리브", missing: true }]);
    expect(byId(r, "edge-lab-cell")).toHaveLength(0);
    expect(byId(r, "edge-lab-missing")).toHaveLength(1);
  });
});
