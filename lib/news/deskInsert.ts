/**
 * deskInsert — 뉴스데스크 편집기의 ＋ 고르기(문단 · 요약 띠 · 사진 — NEWS-11)와 입력 칸 판단 (NEWS-5 · 대표 2026-12-13 · 12-14). 순수 모듈.
 * NEWS-13(쪽지 D-182) — ＋ 에서 인포그래픽 직접 넣기를 뺐다. 그림은 AI 가 만들고, 그림을 누르면 열리는 칸(고치기)은 그대로.
 *
 *   insertKinds            고르기 창에서 켜진 것 — 띠 1개면 요약 띠 꺼짐 · 사진 3장이면 사진 꺼짐
 *   *Form / *FromForm      입력 칸(글자 그대로) ↔ 조각. 넣을 수 없으면 null([넣기] 꺼짐)
 *   insertBlockAcrossLangs 그 조각 바로 아래 · 세 언어 순서가 같으면 같은 자리에 함께(대표 2026-12-06 (가)와 같은 규칙)
 *   replaceBlockAcrossLangs 고치기 — 보는 판은 통째로 · 다른 판은 숫자 · 종류 · 강조 · 항목 수만 맞추고 그 판 글자는 남긴다
 *   removeBlockAcrossLangs  − (문단 · 그림 · 띠)
 *   deskBodyProblem         저장 전 검사 — 판마다 그림 ≤ 2 · 띠 ≤ 1 · 조각 모양(validateBlocks)
 *
 * 숫자 카드(stats) · VS 칸(matchups)은 새로 넣지 못한다(원장 D-124). 요약 띠 = hero 조각의 머리 글자 · 제목 · 설명 한 줄 —
 * 사진 · 영상 칸은 입력에 없다(옛 띠를 고쳐도 남긴다).
 */
import { validateBlocks, type ArticleBlock, type ArticlePhoto, type HeroBlock, type Lang, type LocalizedBlocks, type PhotoBlock } from "./articleDoc";
import {
  BODY_PHOTO_MAX_PER_ARTICLE,
  INFOGRAPHIC_LINE_MAX_SERIES,
  INFOGRAPHIC_MAX_PER_ARTICLE,
  SUMMARY_BAND_MAX_PER_ARTICLE,
  formatInfographicValue,
  isInfographicBlock,
  isValueChart,
  itemLimit,
  parseTimelineDate,
  timelineDateInput,
  type InfographicBlock,
  type InfographicChart,
  type LineInfographic,
  type ListInfographic,
  type SummaryInfographic,
  type TimelineEvent,
  type TimelineInfographic,
  type ValueInfographic,
} from "./infographic";
import { applyAcrossLangs, canRemoveBlock } from "./blockEdit";
import { PHOTO_CREDIT_MAX } from "./articlePhoto";

const LANG_LIST: Lang[] = ["ko", "en", "es"];

const countOf = (blocks: readonly ArticleBlock[], type: ArticleBlock["type"]) => blocks.filter((b) => b.type === type).length;

export function insertKinds(blocks: readonly ArticleBlock[]): { paragraph: true; band: boolean; photo: boolean } {
  return {
    paragraph: true,
    band: countOf(blocks, "hero") < SUMMARY_BAND_MAX_PER_ARTICLE,
    photo: countOf(blocks, "photo") < BODY_PHOTO_MAX_PER_ARTICLE,
  };
}

/** NEWS-11 — 서버(makeBodyPhoto)가 만든 사진 칸 값 → 본문 사진 조각(세 언어에 같은 값으로 넣는다). */
export function photoBlockFor(photo: ArticlePhoto): PhotoBlock {
  return { type: "photo", photo };
}

// ── 인포그래픽 입력 칸 ──────────────────────────────────────────────────────
// 항목 줄(items)은 값 그림(막대 · 원 · 순위 리본 · 기둥 · 도넛)과 번호 목록이 함께 쓴다 — 종류를 바꿔도 넣은 줄이 남는다(NEWS-6 §4).
// 꺾은선은 가로 칸(points)과 선(series)을 따로 쓴다.
export interface FigureFormItem {
  /** 항목 이름(번호 목록이면 항목 제목). */
  label: string;
  /** 입력한 글자 그대로(쉼표 허용) — 숫자로 읽을 수 없으면 [넣기]가 꺼진다. 번호 목록은 쓰지 않는다. */
  value: string;
  /** 번호 목록 · 요약 카드 · 타임라인의 덧붙이는 글(NEWS-6 · NEWS-13). */
  text?: string;
  /** NEWS-13 요약 카드 "단위". */
  unit?: string;
  /** NEWS-13 타임라인 "날짜" — 입력 글자 그대로(2026.12.3 · 2026.12 · 12.3). label 은 사건 제목. */
  date?: string;
  highlight: boolean;
  /** 고치는 그림에서 온 줄이면 그 그림의 항목 번호(다른 언어 판 이름을 맞출 때 쓴다) · 새 줄은 없음. */
  src?: number;
}
export interface FigureFormPoint {
  /** 가로 칸 이름. */
  label: string;
  src?: number;
}
export interface FigureFormSeries {
  /** 선 이름. */
  label: string;
  /** 가로 칸마다 숫자(입력 글자 그대로) — 길이 = 가로 칸 수. */
  values: string[];
  highlight: boolean;
  src?: number;
}
export interface FigureForm {
  chart: InfographicChart;
  title: string;
  desc: string;
  items: FigureFormItem[];
  points: FigureFormPoint[];
  series: FigureFormSeries[];
}
/** 고친 그림의 줄 · 가로 칸 · 선마다 — 고치던 그림의 몇 번에서 왔는지(새 것은 null). */
export interface FigureOrigins {
  items: (number | null)[];
  points: (number | null)[];
  series: (number | null)[];
}

const blankItem = (): FigureFormItem => ({ label: "", value: "", highlight: false });

export function emptyFigureForm(): FigureForm {
  return {
    chart: "bar",
    title: "",
    desc: "",
    items: [blankItem(), blankItem()],
    points: [{ label: "" }, { label: "" }],
    series: [{ label: "", values: ["", ""], highlight: false }],
  };
}

export function formFromInfographic(b: InfographicBlock): FigureForm {
  const base = { ...emptyFigureForm(), chart: b.chart, title: b.title, desc: b.desc ?? "" };
  if (b.chart === "line") {
    return {
      ...base,
      points: b.points.map((label, src) => ({ label, src })),
      series: b.series.map((s, src) => ({ label: s.label, values: s.values.map(formatInfographicValue), highlight: s.highlight === true, src })),
    };
  }
  if (b.chart === "list") {
    return { ...base, items: b.items.map((it, src) => ({ label: it.label, value: "", text: it.text ?? "", highlight: it.highlight === true, src })) };
  }
  if (b.chart === "summary") {
    return {
      ...base,
      items: b.items.map((it, src) => ({ label: it.label, value: formatInfographicValue(it.value), unit: it.unit, text: it.note ?? "", highlight: it.highlight === true, src })),
    };
  }
  if (b.chart === "timeline") {
    return { ...base, items: b.events.map((e, src) => ({ label: e.title, value: "", date: timelineDateInput(e.date), text: e.note ?? "", highlight: false, src })) };
  }
  return { ...base, items: b.items.map((it, src) => ({ label: it.label, value: formatInfographicValue(it.value), highlight: it.highlight === true, src })) };
}

/** [가로 칸 더하기] — 선마다 숫자 칸도 하나씩(상한 8). */
export function addFigurePoint(form: FigureForm): FigureForm {
  if (form.points.length >= itemLimit("line").max) return form;
  return { ...form, points: [...form.points, { label: "" }], series: form.series.map((s) => ({ ...s, values: [...s.values, ""] })) };
}
/** [선 더하기] — 상한 3. */
export function addFigureSeries(form: FigureForm): FigureForm {
  if (form.series.length >= INFOGRAPHIC_LINE_MAX_SERIES) return form;
  return { ...form, series: [...form.series, { label: "", values: form.points.map(() => ""), highlight: false }] };
}

function readNumber(raw: string): number | null {
  const s = raw.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

const blank = (s: string | undefined) => (s ?? "").trim() === "";
/** 남는 항목 줄 — 값 그림은 이름 · 숫자, 번호 목록은 제목 · 덧붙이는 글을 모두 비운 줄을 버린다. */
const keptRows = (form: FigureForm) =>
  form.items.filter((it) => {
    if (form.chart === "list") return !blank(it.label) || !blank(it.text);
    if (form.chart === "summary") return !blank(it.label) || !blank(it.value) || !blank(it.unit) || !blank(it.text);
    if (form.chart === "timeline") return !blank(it.label) || !blank(it.date) || !blank(it.text);
    return !blank(it.label) || !blank(it.value);
  });
/** 남는 가로 칸 번호 — 이름과 모든 선의 그 칸 숫자를 비운 칸은 버린다. */
const keptColumns = (form: FigureForm) =>
  form.points.map((p, j) => j).filter((j) => !blank(form.points[j].label) || form.series.some((s) => !blank(s.values[j])));
const keptSeries = (form: FigureForm, cols: number[]) => form.series.filter((s) => !blank(s.label) || cols.some((j) => !blank(s.values[j])));

const srcOf = (x: { src?: number }) => (typeof x.src === "number" ? x.src : null);

/** [넣기] 뒤 그림의 항목마다 — 고치던 그림의 몇 번 항목에서 왔는지(새 줄은 null). 비운 줄은 빠진다. */
export function itemOrigins(form: FigureForm): (number | null)[] {
  return form.chart === "line" ? [] : keptRows(form).map(srcOf);
}
export function figureOrigins(form: FigureForm): FigureOrigins {
  if (form.chart !== "line") return { items: itemOrigins(form), points: [], series: [] };
  const cols = keptColumns(form);
  return { items: [], points: cols.map((j) => srcOf(form.points[j])), series: keptSeries(form, cols).map(srcOf) };
}

/**
 * 입력 칸 → 그림 조각. 넣을 수 없으면 null([넣기] 꺼짐) — 줄 수(itemLimit) · 숫자가 아닌 값 · 빈 이름 · 제목 없음 ·
 * 모양 검사(isInfographicBlock — 원 · 도넛은 합 > 0). keep = 고치는 옛 조각(note · max 를 남긴다).
 */
export function infographicFromForm(form: FigureForm, keep?: InfographicBlock): InfographicBlock | null {
  const desc = form.desc.trim();
  const head = {
    type: "infographic" as const,
    title: form.title.trim(),
    ...(desc ? { desc } : {}),
  };
  const note = keep?.note !== undefined ? { note: keep.note } : {};
  const limit = itemLimit(form.chart);
  let block: InfographicBlock;
  if (form.chart === "line") {
    const cols = keptColumns(form);
    const series = keptSeries(form, cols);
    if (cols.length < limit.min || cols.length > limit.max || series.length === 0 || series.length > INFOGRAPHIC_LINE_MAX_SERIES) return null;
    const out: LineInfographic["series"] = [];
    for (const s of series) {
      const values = cols.map((j) => readNumber(s.values[j] ?? ""));
      if (blank(s.label) || values.some((v) => v === null)) return null;
      out.push({ label: s.label.trim(), values: values as number[], ...(s.highlight ? { highlight: true } : {}) });
    }
    block = { ...head, chart: "line", points: cols.map((j) => form.points[j].label.trim()), series: out, ...note };
  } else if (form.chart === "list") {
    const rows = keptRows(form);
    if (rows.length < limit.min || rows.length > limit.max || rows.some((r) => blank(r.label))) return null;
    const items: ListInfographic["items"] = rows.map((r) => ({
      label: r.label.trim(),
      ...(!blank(r.text) ? { text: (r.text ?? "").trim() } : {}),
      ...(r.highlight ? { highlight: true } : {}),
    }));
    block = { ...head, chart: "list", items, ...note };
  } else if (form.chart === "summary") {
    const rows = keptRows(form);
    if (rows.length < limit.min || rows.length > limit.max) return null;
    const items: SummaryInfographic["items"] = [];
    for (const r of rows) {
      const value = readNumber(r.value);
      if (blank(r.label) || value === null) return null;
      items.push({
        value,
        unit: (r.unit ?? "").trim(),
        label: r.label.trim(),
        ...(!blank(r.text) ? { note: (r.text ?? "").trim() } : {}),
        ...(r.highlight ? { highlight: true } : {}),
      });
    }
    block = { ...head, chart: "summary", items, ...note };
  } else if (form.chart === "timeline") {
    const rows = keptRows(form);
    if (rows.length < limit.min || rows.length > limit.max) return null;
    const events: TimelineEvent[] = [];
    for (const r of rows) {
      const date = parseTimelineDate(r.date ?? "");
      if (blank(r.label) || !date) return null;
      events.push({ date, title: r.label.trim(), ...(!blank(r.text) ? { note: (r.text ?? "").trim() } : {}) });
    }
    // 보탬 ②(2026-12-29) — 날짜 모양이 섞이면 isInfographicBlock 이 막는다([넣기] 꺼짐).
    block = { ...head, chart: "timeline", events, ...note };
  } else {
    const rows = keptRows(form);
    if (rows.length < limit.min || rows.length > limit.max) return null;
    const items: ValueInfographic["items"] = [];
    for (const r of rows) {
      const value = readNumber(r.value);
      if (blank(r.label) || value === null) return null;
      items.push({ label: r.label.trim(), value, ...(r.highlight ? { highlight: true } : {}) });
    }
    const max = keep && isValueChart(keep.chart) && (keep as ValueInfographic).max !== undefined ? { max: (keep as ValueInfographic).max } : {};
    block = { ...head, chart: form.chart, items, ...note, ...max } as ValueInfographic;
  }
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
const insertable = (b: ArticleBlock) => b.type === "paragraph" || b.type === "infographic" || b.type === "hero" || b.type === "photo";

/** index 조각 바로 아래에 넣는다. 숫자 카드 · VS 칸이거나 상한이면 그대로(같은 값). */
export function insertBlockAcrossLangs(body: LocalizedBlocks, lang: Lang, index: number, block: ArticleBlock): LocalizedBlocks {
  if (!insertable(block)) return body;
  const kinds = insertKinds(body[lang] ?? []);
  const figureFull = countOf(body[lang] ?? [], "infographic") >= INFOGRAPHIC_MAX_PER_ARTICLE;
  if ((block.type === "infographic" && figureFull) || (block.type === "hero" && !kinds.band) || (block.type === "photo" && !kinds.photo)) return body;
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

/**
 * 다른 언어 판의 같은 그림 — 숫자 · 종류 · 강조 · 기준값 · 줄 수는 보는 판 값, 글자는 그 판 것.
 * 어느 줄 · 가로 칸 · 선에서 왔는지(origins) 알면 그 이름(가운데를 지워도 밀리지 않게) · 새 것은 보는 판 글자.
 * 종류가 바뀌어 그 판에 맞는 글자가 없으면 보는 판 글자(옛 칸은 남기지 않는다).
 */
function syncFigure(other: InfographicBlock, next: InfographicBlock, origins: FigureOrigins): InfographicBlock {
  const pick = <T,>(list: readonly T[] | undefined, from: (number | null)[], i: number): T | undefined => {
    const at = from.length ? from[i] : i;
    return typeof at === "number" && list ? list[at] : undefined;
  };
  const head = {
    type: "infographic" as const,
    title: other.title,
    ...(other.desc !== undefined ? { desc: other.desc } : {}),
    ...(other.note !== undefined ? { note: other.note } : {}),
  };
  const otherItems = other.chart === "line" || other.chart === "timeline" ? undefined : (other.items as { label: string; text?: string }[]);
  if (next.chart === "line") {
    const op = other.chart === "line" ? other.points : undefined;
    const os = other.chart === "line" ? other.series : undefined;
    return {
      ...head,
      chart: "line",
      points: next.points.map((p, i) => pick(op, origins.points, i) ?? p),
      series: next.series.map((s, i) => ({
        label: pick(os, origins.series, i)?.label ?? s.label,
        values: [...s.values],
        ...(s.highlight ? { highlight: true } : {}),
      })),
    };
  }
  if (next.chart === "summary") {
    return {
      ...head,
      chart: "summary",
      items: next.items.map((it, i) => {
        const o = pick(otherItems, origins.items, i) as Partial<SummaryInfographic["items"][number]> | undefined;
        const same = other.chart === "summary" && o;
        const note = same ? o.note : it.note;
        return {
          value: it.value,
          unit: same ? (o.unit ?? it.unit) : it.unit,
          label: o?.label ?? it.label,
          ...(note !== undefined ? { note } : {}),
          ...(it.highlight ? { highlight: true } : {}),
        };
      }),
    };
  }
  if (next.chart === "timeline") {
    const otherEvents = other.chart === "timeline" ? other.events : undefined;
    return {
      ...head,
      chart: "timeline",
      events: next.events.map((e, i) => {
        const o = pick(otherEvents, origins.items, i);
        const note = o ? o.note : e.note;
        return { date: { ...e.date }, title: o?.title ?? e.title, ...(note !== undefined ? { note } : {}) };
      }),
    };
  }
  if (next.chart === "list") {
    return {
      ...head,
      chart: "list",
      items: next.items.map((it, i) => {
        const o = pick(otherItems, origins.items, i);
        const text = other.chart === "list" && o ? o.text : it.text;
        return { label: o?.label ?? it.label, ...(text !== undefined ? { text } : {}), ...(it.highlight ? { highlight: true } : {}) };
      }),
    };
  }
  return {
    ...head,
    chart: (next as ValueInfographic).chart,
    items: (next as ValueInfographic).items.map((it, i) => ({
      label: pick(otherItems, origins.items, i)?.label ?? it.label,
      value: it.value,
      ...(it.highlight ? { highlight: true } : {}),
    })),
    ...((next as ValueInfographic).max !== undefined ? { max: (next as ValueInfographic).max } : {}),
  };
}

const shapeOf = (bs: readonly ArticleBlock[] | undefined) => (bs ?? []).map((b) => b.type).join(",");

/**
 * origins = figureOrigins(입력 칸)(옛 호출은 itemOrigins 배열) — 줄 · 가로 칸 · 선을 지우거나 더해도 다른 판 이름이 제 숫자에 붙어 있게.
 * 다른 판은 세 언어 조각 순서가 보는 판과 같을 때만 맞춘다(넣기 · 빼기와 같은 규칙 — 엉뚱한 그림을 덮지 않게).
 */
export function replaceBlockAcrossLangs(
  body: LocalizedBlocks,
  lang: Lang,
  index: number,
  next: ArticleBlock,
  origins?: FigureOrigins | readonly (number | null)[],
): LocalizedBlocks {
  const out: LocalizedBlocks = { ...body, [lang]: (body[lang] ?? []).map((b, i) => (i === index ? next : b)) };
  if (!isInfographicBlock(next)) return out;
  const from: FigureOrigins = !origins ? { items: [], points: [], series: [] } : Array.isArray(origins) ? { items: [...origins], points: [], series: [] } : (origins as FigureOrigins);
  const shape = shapeOf(body[lang]);
  for (const l of LANG_LIST) {
    if (l === lang) continue;
    if (shapeOf(body[l]) !== shape) continue;
    const other = body[l]?.[index];
    if (other && isInfographicBlock(other)) out[l] = body[l].map((b, i) => (i === index ? syncFigure(other, next, from) : b));
  }
  return out;
}

/**
 * 본문 사진 출처 칸(대표 2026-12-21) — 보는 판 index 자리 사진의 출처 글을 바꾸고, 다른 판의 같은 번째 사진에도 같은 글을 적는다
 * (사진은 세 판이 같은 한 장 · 자리는 판마다 다를 수 있다). 사진이 아니면 같은 값. 저장은 편집기 [저장](초안 = 바로 · 발행 = 고친 판).
 */
export function setBodyPhotoCredit(body: LocalizedBlocks, lang: Lang, index: number, credit: string): LocalizedBlocks {
  const target = body[lang]?.[index];
  if (!target || target.type !== "photo") return body;
  const nth = (body[lang] ?? []).slice(0, index).filter((b) => b.type === "photo").length;
  const text = credit.slice(0, PHOTO_CREDIT_MAX);
  const out: LocalizedBlocks = { ...body };
  for (const l of LANG_LIST) {
    let k = -1;
    const bs = body[l] ?? [];
    const at = bs.findIndex((b) => b.type === "photo" && ++k === nth);
    if (at < 0) continue;
    const b = bs[at] as PhotoBlock;
    out[l] = bs.map((x, i) => (i === at ? { ...b, photo: { ...b.photo, credit: text } } : x));
  }
  return out;
}

// ── 저장 전 검사 ───────────────────────────────────────────────────────────
export type DeskBodyProblem = "infographic-limit" | "band-limit" | "photo-limit" | "invalid";

export function deskBodyProblem(body: LocalizedBlocks): DeskBodyProblem | null {
  for (const l of LANG_LIST) {
    const bs = body[l] ?? [];
    if (bs.length === 0) continue;
    if (countOf(bs, "infographic") > INFOGRAPHIC_MAX_PER_ARTICLE) return "infographic-limit";
    if (countOf(bs, "hero") > SUMMARY_BAND_MAX_PER_ARTICLE) return "band-limit";
    if (countOf(bs, "photo") > BODY_PHOTO_MAX_PER_ARTICLE) return "photo-limit";
    if (!validateBlocks(bs).ok) return "invalid";
  }
  return null;
}
