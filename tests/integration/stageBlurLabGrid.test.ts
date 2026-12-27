/**
 * 통합 — STAGE-BLUR-LAB 비교 격자(StageBlurLabGrid 를 서버 렌더로 그린다).
 *   · 사진 셋 × (컴퓨터 544 칸 4 + 휴대폰 177 칸 8) = 36 칸
 *   · 칸마다 무대와 같은 두 겹(뒤 흐림 · 앞 통째로) · 뒤 그림에 그 칸의 필터 · 값 글자
 *   · 사진을 못 읽은 자리는 칸 대신 안내 한 줄
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { StageBlurLabGrid, type LabPhotoData } from "@/components/admin/lab/StageBlurLabGrid";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function find(n: Node, pred: (x: Node) => boolean, out: Node[] = []): Node[] {
  if (pred(n)) out.push(n);
  for (const c of n.childNodes ?? []) find(c, pred, out);
  return out;
}
const text = (n: Node): string => (n.nodeName === "#text" ? n.value ?? "" : (n.childNodes ?? []).map(text).join(""));
const byId = (root: Node, id: string) => find(root, (x) => attr(x, "data-testid") === id);

const photo = (kind: LabPhotoData["kind"], w: number, h: number): LabPhotoData => ({
  kind,
  title: kind,
  name: `엔트리-${kind}`,
  url: `https://example.com/${kind}.jpg`,
  width: w,
  height: h,
});

function render(photos: (LabPhotoData | { kind: LabPhotoData["kind"]; title: string; missing: true })[]): Node {
  return parseFragment(renderToStaticMarkup(createElement(StageBlurLabGrid, { photos }))) as unknown as Node;
}

describe("StageBlurLabGrid", () => {
  const root = render([photo("portrait", 720, 1280), photo("landscape", 1600, 1068), photo("nearSquare", 1280, 1600)]);

  it("사진 셋 × 12 칸 = 36 칸 · 컴퓨터 칸 544 · 휴대폰 칸 177", () => {
    const cells = byId(root, "blur-lab-cell");
    expect(cells).toHaveLength(36);
    expect(cells.filter((c) => attr(c, "data-box") === "544")).toHaveLength(12);
    expect(cells.filter((c) => attr(c, "data-box") === "177")).toHaveLength(24);
    const box = find(cells[0], (x) => attr(x, "data-testid") === "blur-lab-box")[0];
    expect(attr(box, "style")).toContain("width:544px");
    expect(attr(box, "style")).toContain("height:544px");
  });

  it("칸마다 뒤 흐림 그림(필터) + 앞 통째로 그림 · 값 글자", () => {
    const cells = byId(root, "blur-lab-cell");
    const phoneProp = cells.find(
      (c) => attr(c, "data-box") === "177" && attr(c, "data-mode") === "proportional" && attr(c, "data-brightness") === "0.95",
    )!;
    const blur = find(phoneProp, (x) => attr(x, "data-testid") === "blur-lab-still-blur")[0];
    expect(attr(blur, "style")).toContain("filter:blur(2.9px) brightness(0.95)");
    expect(find(phoneProp, (x) => attr(x, "data-testid") === "blur-lab-still")).toHaveLength(1);
    expect(text(find(phoneProp, (x) => attr(x, "data-testid") === "blur-lab-label")[0])).toBe("밝기 0.95 · 흐림 2.9px (칸 비례)");
  });

  it("사진 제목에 이름과 원본 크기", () => {
    const heads = byId(root, "blur-lab-photo-title").map(text);
    expect(heads[0]).toContain("엔트리-portrait");
    expect(heads[0]).toContain("720×1280");
  });

  it("못 읽은 사진 자리 = 안내 한 줄 · 칸 없음", () => {
    const r = render([{ kind: "portrait", title: "세로 사진", missing: true }]);
    expect(byId(r, "blur-lab-cell")).toHaveLength(0);
    expect(byId(r, "blur-lab-missing")).toHaveLength(1);
  });
});
