/**
 * PRESS-PHOTO-FOLDER 통합 — [사진 고르기] 창의 폴더 선택 칸.
 *   · 사진 목록 위에 "사진 폴더 / Photo folder / Carpeta de fotos"(대표 승인) 선택 칸
 *   · 선택 칸에는 모든 분야의 폴더 · 고른 폴더의 사진만 그린다
 *   · 옛 서버 답(폴더 목록 없음)이면 선택 칸 없이 받은 사진을 모두 그린다
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseFragment } from "parse5";
import { PressPhotoPicker } from "@/components/admin/newsdesk/PressPhotoPicker";
import { I18nProvider } from "@/lib/i18n";
import type { PhotoPickerData } from "@/lib/news/newsClient";

type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
const attr = (n: Node, k: string) => n.attrs?.find((a) => a.name === k)?.value;
function walk(n: Node, pred: (n: Node) => boolean, out: Node[] = []): Node[] {
  if (pred(n)) out.push(n);
  for (const c of n.childNodes ?? []) walk(c, pred, out);
  return out;
}
const byId = (n: Node, id: string) => walk(n, (x) => attr(x, "data-testid") === id);
const text = (n: Node): string => (n.nodeName === "#text" ? (n.value ?? "") : (n.childNodes ?? []).map(text).join(""));

const ph = (category: string, keyword: string, n: string) => ({
  photoId: `${category}_${keyword}_${n}`,
  category,
  keyword,
  thumbUrl: `https://img.test/${category}/${keyword}/${n}.jpg`,
  author: "Peter",
  licenseName: "CC BY 2.0",
});
const DATA: PhotoPickerData = {
  photos: [ph("kpop", "default", "d"), ph("kpop", "chart", "a"), ph("kpop", "chart", "b"), ph("creator", "sns", "s")],
  folders: [
    { category: "kpop", keyword: "default", count: 1 },
    { category: "kpop", keyword: "chart", count: 2 },
    { category: "creator", keyword: "sns", count: 1 },
  ],
  initialFolder: { category: "kpop", keyword: "chart" },
  currentPhotoId: "kpop_chart_b",
};

function html(data: PhotoPickerData, folderKey: string | null, lang: "ko" | "en" | "es" = "ko"): string {
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      { initialLang: lang },
      createElement(PressPhotoPicker, { data, folderKey, currentPhotoId: data.currentPhotoId, busy: false, onFolder: () => {}, onPick: () => {}, onClose: () => {} }),
    ),
  );
}
const render = (data: PhotoPickerData, folderKey: string | null, lang: "ko" | "en" | "es" = "ko") => parseFragment(html(data, folderKey, lang)) as unknown as Node;
const cells = (n: Node) => walk(n, (x) => (attr(x, "data-testid") ?? "").startsWith("press-photo-pick-")).map((x) => attr(x, "data-testid"));

describe("[사진 고르기] 폴더 선택 칸", () => {
  it("선택 칸에 모든 폴더(분야 / 키워드 · 장 수) · 고른 폴더가 선택됨", () => {
    const select = byId(render(DATA, "kpop/chart"), "press-photo-folder")[0];
    expect(select.nodeName).toBe("select");
    const options = walk(select, (x) => x.nodeName === "option");
    expect(options.map((o) => attr(o, "value"))).toEqual(["kpop/default", "kpop/chart", "creator/sns"]);
    expect(options.map(text)).toEqual(["kpop / default (1)", "kpop / chart (2)", "creator / sns (1)"]);
    expect(options.filter((o) => attr(o, "selected") !== undefined).map((o) => attr(o, "value"))).toEqual(["kpop/chart"]);
  });
  it("고른 폴더의 사진만 그린다 — 같은 분야의 다른 폴더 · 다른 분야 폴더", () => {
    expect(cells(render(DATA, "kpop/chart"))).toEqual(["press-photo-pick-kpop_chart_a", "press-photo-pick-kpop_chart_b"]);
    expect(cells(render(DATA, "kpop/default"))).toEqual(["press-photo-pick-kpop_default_d"]);
    expect(cells(render(DATA, "creator/sns"))).toEqual(["press-photo-pick-creator_sns_s"]);
  });
  it.each([
    ["ko", "사진 폴더"],
    ["en", "Photo folder"],
    ["es", "Carpeta de fotos"],
  ] as const)("선택 칸 이름 %s = %s · 선택 칸은 사진 목록 위에", (lang, label) => {
    expect(text(byId(render(DATA, "kpop/chart", lang), "press-photo-folder-label")[0])).toBe(label);
    const h = html(DATA, "kpop/chart", lang);
    expect(h.indexOf('data-testid="press-photo-folder"')).toBeGreaterThan(-1);
    expect(h.indexOf('data-testid="press-photo-folder"')).toBeLessThan(h.indexOf('data-testid="press-photo-pick-'));
  });
  it("옛 서버 답(폴더 목록 없음) — 선택 칸 없이 받은 사진을 모두 그린다", () => {
    const root = render({ photos: DATA.photos, currentPhotoId: null }, null);
    expect(byId(root, "press-photo-folder")).toHaveLength(0);
    expect(cells(root)).toHaveLength(4);
  });
});
