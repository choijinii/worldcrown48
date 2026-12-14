/**
 * deskInsert — 뉴스데스크 편집기의 ＋ 고르기(문단 · 인포그래픽 · 요약 띠)와 입력 칸 판단 (NEWS-5 · 대표 2026-12-13 · 12-14). 순수 모듈.
 *
 *   insertKinds            고르기 창에서 켜진 것 — 그림 2개(INFOGRAPHIC_MAX_PER_ARTICLE)면 인포그래픽 꺼짐 · 띠 1개면 요약 띠 꺼짐
 *   *Form / *FromForm      입력 칸(글자 그대로) ↔ 조각. 넣을 수 없으면 null([넣기] 꺼짐)
 *   insertBlockAcrossLangs 그 조각 바로 아래 · 세 언어 순서가 같으면 같은 자리에 함께(대표 2026-12-06 (가)와 같은 규칙)
 *   replaceBlockAcrossLangs 고치기 — 보는 판은 통째로 · 다른 판은 숫자 · 종류 · 강조 · 항목 수만 맞추고 그 판 글자는 남긴다
 *   removeBlockAcrossLangs  − (문단 · 그림 · 띠)
 *   deskBodyProblem         저장 전 검사 — 판마다 그림 ≤ 2 · 띠 ≤ 1 · 조각 모양(validateBlocks)
 *
 * 숫자 카드(stats) · VS 칸(matchups)은 새로 넣지 못한다(원장 D-124). 요약 띠 = hero 조각의 머리 글자 · 제목 · 설명 한 줄 —
 * 사진 · 영상 칸은 입력에 없다(옛 띠를 고쳐도 남긴다).
 */
import { validateBlocks, type ArticleBlock, type HeroBlock, type Lang, type LocalizedBlocks } from "./articleDoc";
import {
  INFOGRAPHIC_MAX_ITEMS,
  INFOGRAPHIC_MAX_PER_ARTICLE,
  SUMMARY_BAND_MAX_PER_ARTICLE,
  formatInfographicValue,
  isInfographicBlock,
  type InfographicBlock,
  type InfographicChart,
} from "./infographic";
import { applyAcrossLangs, canRemoveBlock } from "./blockEdit";

const LANG_LIST: Lang[] = ["ko", "en", "es"];

const countOf = (blocks: readonly ArticleBlock[], type: ArticleBlock["type"]) => blocks.filter((b) => b.type === type).length;

export function insertKinds(blocks: readonly ArticleBlock[]): { paragraph: true; infographic: boolean; band: boolean } {
  return {
    paragraph: true,
    infographic: countOf(blocks, "infographic") < INFOGRAPHIC_MAX_PER_ARTICLE,
    band: countOf(blocks, "hero") < SUMMARY_BAND_MAX_PER_ARTICLE,
  };
}

// ── 인포그래픽 입력 칸 ──────────────────────────────────────────────────────
export interface FigureFormItem {
  label: string;
  /** 입력한 글자 그대로(쉼표 허용) — 숫자로 읽을 수 없으면 [넣기]가 꺼진다. */
  value: string;
  highlight: boolean;
  /** 고치는 그림에서 온 줄이면 그 그림의 항목 번호(다른 언어 판 이름을 맞출 때 쓴다) · 새 줄은 없음. */
  src?: number;
}
export interface FigureForm {
  chart: InfographicChart;
  title: string;
  desc: string;
  items: FigureFormItem[];
}

const blankItem = (): FigureFormItem => ({ label: "", value: "", highlight: false });

export function emptyFigureForm(): FigureForm {
  return { chart: "bar", title: "", desc: "", items: [blankItem(), blankItem()] };
}

export function formFromInfographic(b: InfographicBlock): FigureForm {
  return {
    chart: b.chart,
    title: b.title,
    desc: b.desc ?? "",
    items: b.items.map((it, src) => ({ label: it.label, value: formatInfographicValue(it.value), highlight: it.highlight === true, src })),
  };
}

function readNumber(raw: string): number | null {
  const s = raw.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

/**
 * 입력 칸 → 그림 조각. 이름 · 숫자를 모두 비운 줄은 버린다. 남은 줄이 2개 미만 · 숫자가 아닌 값 · 제목 없음 ·
 * 모양 검사(isInfographicBlock — 8줄 상한 · 원은 합 > 0)에 걸리면 null. keep = 고치는 옛 조각(note · max 를 남긴다).
 */
const keptRows = (form: FigureForm) => form.items.filter((it) => it.label.trim() !== "" || it.value.trim() !== "");

/** [넣기] 뒤 그림의 항목마다 — 고치던 그림의 몇 번 항목에서 왔는지(새 줄은 null). 비운 줄은 빠진다. */
export function itemOrigins(form: FigureForm): (number | null)[] {
  return keptRows(form).map((it) => (typeof it.src === "number" ? it.src : null));
}

export function infographicFromForm(form: FigureForm, keep?: InfographicBlock): InfographicBlock | null {
  const rows = keptRows(form);
  if (rows.length < 2 || rows.length > INFOGRAPHIC_MAX_ITEMS) return null;
  const items: InfographicBlock["items"] = [];
  for (const r of rows) {
    const value = readNumber(r.value);
    if (!r.label.trim() || value === null) return null;
    items.push({ label: r.label.trim(), value, ...(r.highlight ? { highlight: true } : {}) });
  }
  const desc = form.desc.trim();
  const block: InfographicBlock = {
    type: "infographic",
    chart: form.chart,
    title: form.title.trim(),
    ...(desc ? { desc } : {}),
    items,
    ...(keep?.note !== undefined ? { note: keep.note } : {}),
    ...(keep?.max !== undefined ? { max: keep.max } : {}),
  };
  return isInfographicBlock(block) ? block : null;
}

// ── 요약 띠 입력 칸 ─────────────────────────────────────────────────────────
export interface BandForm {
  kicker: string;
  title: string;
  subtitle: string;
}

export function emptyBandForm(): BandForm {
  return { kicker: "", title: "", subtitle: "" };
}

export function formFromBand(b: HeroBlock): BandForm {
  return { kicker: b.kicker, title: b.title, subtitle: b.subtitle };
}

/** 제목이 비면 null. keep = 고치는 옛 띠(사진 · 영상 칸을 남긴다). */
export function bandFromForm(form: BandForm, keep?: HeroBlock): HeroBlock | null {
  const title = form.title.trim();
  if (!title) return null;
  return { ...(keep ?? {}), type: "hero", kicker: form.kicker.trim(), title, subtitle: form.subtitle.trim() };
}

// ── 세 언어 같은 자리 ───────────────────────────────────────────────────────
const insertable = (b: ArticleBlock) => b.type === "paragraph" || b.type === "infographic" || b.type === "hero";

/** index 조각 바로 아래에 넣는다. 숫자 카드 · VS 칸이거나 상한이면 그대로(같은 값). */
export function insertBlockAcrossLangs(body: LocalizedBlocks, lang: Lang, index: number, block: ArticleBlock): LocalizedBlocks {
  if (!insertable(block)) return body;
  const kinds = insertKinds(body[lang] ?? []);
  if ((block.type === "infographic" && !kinds.infographic) || (block.type === "hero" && !kinds.band)) return body;
  return applyAcrossLangs(body, lang, (bs) => {
    const next = [...bs];
    next.splice(index + 1, 0, JSON.parse(JSON.stringify(block)) as ArticleBlock);
    return next;
  }).body;
}

export function removeBlockAcrossLangs(body: LocalizedBlocks, lang: Lang, index: number): LocalizedBlocks {
  const b = body[lang]?.[index];
  if (!b || !canRemoveBlock(b)) return body;
  return applyAcrossLangs(body, lang, (bs) => (bs[index] && canRemoveBlock(bs[index]) ? bs.filter((_, i) => i !== index) : bs)).body;
}

/** 다른 언어 판의 같은 그림 — 숫자 · 종류 · 강조 · 기준값은 보는 판 값, 글자는 그 판 것(새 항목 줄은 보는 판 글자). */
function syncFigure(other: InfographicBlock, next: InfographicBlock, origins?: readonly (number | null)[]): InfographicBlock {
  // 어느 줄에서 왔는지 알면 그 줄의 이름(가운데 줄을 지워도 밀리지 않게) · 새 줄은 보는 판 글자.
  const labelOf = (i: number, fallback: string) => {
    const from = origins ? origins[i] : i;
    return (typeof from === "number" ? other.items[from]?.label : undefined) ?? fallback;
  };
  return {
    ...other,
    chart: next.chart,
    items: next.items.map((it, i) => ({
      label: labelOf(i, it.label),
      value: it.value,
      ...(it.highlight ? { highlight: true } : {}),
    })),
    ...(next.max !== undefined ? { max: next.max } : {}),
  };
}

const shapeOf = (bs: readonly ArticleBlock[] | undefined) => (bs ?? []).map((b) => b.type).join(",");

/**
 * origins = itemOrigins(입력 칸) — 줄을 지우거나 더해도 다른 판 이름이 제 숫자에 붙어 있게.
 * 다른 판은 세 언어 조각 순서가 보는 판과 같을 때만 맞춘다(넣기 · 빼기와 같은 규칙 — 엉뚱한 그림을 덮지 않게).
 */
export function replaceBlockAcrossLangs(
  body: LocalizedBlocks,
  lang: Lang,
  index: number,
  next: ArticleBlock,
  origins?: readonly (number | null)[],
): LocalizedBlocks {
  const out: LocalizedBlocks = { ...body, [lang]: (body[lang] ?? []).map((b, i) => (i === index ? next : b)) };
  if (!isInfographicBlock(next)) return out;
  const shape = shapeOf(body[lang]);
  for (const l of LANG_LIST) {
    if (l === lang) continue;
    if (shapeOf(body[l]) !== shape) continue;
    const other = body[l]?.[index];
    if (other && isInfographicBlock(other)) out[l] = body[l].map((b, i) => (i === index ? syncFigure(other, next, origins) : b));
  }
  return out;
}

// ── 저장 전 검사 ───────────────────────────────────────────────────────────
export type DeskBodyProblem = "infographic-limit" | "band-limit" | "invalid";

export function deskBodyProblem(body: LocalizedBlocks): DeskBodyProblem | null {
  for (const l of LANG_LIST) {
    const bs = body[l] ?? [];
    if (bs.length === 0) continue;
    if (countOf(bs, "infographic") > INFOGRAPHIC_MAX_PER_ARTICLE) return "infographic-limit";
    if (countOf(bs, "hero") > SUMMARY_BAND_MAX_PER_ARTICLE) return "band-limit";
    if (!validateBlocks(bs).ok) return "invalid";
  }
  return null;
}
