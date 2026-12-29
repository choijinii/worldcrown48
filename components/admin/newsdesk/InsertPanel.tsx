"use client";

/**
 * InsertPanel — 뉴스데스크 편집기의 ＋ 고르기 창과 입력 칸 (NEWS-5 · 지시서 §3 ~ §5 · 문구 §6 글자 그대로).
 *
 *   InsertMenu  ＋ → 문단 · 요약 띠 · 사진(NEWS-13 쪽지 D-182 — 인포그래픽 직접 넣기는 뺐다 · 2개 상한 안내 문구 8번은 이제 쓰는
 *               곳이 없지만 지우지 않고 messages 에 남긴다). 띠가 있으면 요약 띠가 꺼진다.
 *   FigureForm  AI 그림을 누르면 열리는 고치기 칸. 그림 종류(막대 · 원 · NEWS-6 순위 리본 · 기둥 · 꺾은선 · 도넛 · 번호 목록 ·
 *               NEWS-13 요약 카드 · 타임라인) · 제목 · 설명 한 줄 · 항목 줄(이름 · 숫자 · 강조) ·
 *               요약 카드 = 항목 이름 · 숫자 · 단위 · 덧붙이는 글 · 강조 · 타임라인 = 날짜 · 항목 제목 · 덧붙이는 글 ·
 *               꺾은선 = 가로 칸 이름 줄 + 선마다 이름 · 숫자 · 강조 · 번호 목록 = 항목 제목 · 덧붙이는 글 · 강조 · [넣기] + 실제 지면 부품 미리 보기.
 *   BandForm    머리 글자 · 제목 · 설명 한 줄 · [넣기] + 실제 지면 부품 미리 보기.
 *   PhotoForm   NEWS-11 — [사진 고르기] · [사진 직접 넣기](출처 한 줄 필수) · [닫기]. 사진 칸 값은 서버(makeBodyPhoto)가 만든다.
 *
 * 판단(넣을 수 있는지 · 상한 · 세 언어 자리)은 lib/news/deskInsert. 이 파일은 그리기와 입력만.
 * 닫기: 새로 넣는 칸은 그 자리의 ＋를 다시 누르면 닫힌다 · 고치는 칸은 그림 · 띠를 다시 누르면 닫힌다(새 문구 없이).
 */
import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import {
  addFigurePoint,
  addFigureSeries,
  bandFromForm,
  emptyBandForm,
  emptyFigureForm,
  figureOrigins,
  formFromBand,
  formFromInfographic,
  infographicFromForm,
  type BandForm as BandFormState,
  type FigureForm as FigureFormState,
  type FigureOrigins,
} from "@/lib/news/deskInsert";
import {
  INFOGRAPHIC_CHARTS,
  INFOGRAPHIC_LINE_MAX_SERIES,
  itemLimit,
  parseTimelineDate,
  type InfographicBlock,
  type InfographicChart,
} from "@/lib/news/infographic";
import type { Lang } from "@/lib/news/articleDoc";
import type { MessageKey } from "@/lib/i18n/messages";
import type { HeroBlock, PhotoBlock } from "@/lib/news/articleDoc";
import { photoFolderKey, validateCredit } from "@/lib/news/articlePhoto";
import { photoBlockFor } from "@/lib/news/deskInsert";
import { errorToastText } from "@/lib/news/deskState";
import { listPressPhotos, makeBodyPhoto, uploadPressPhotoTemp, type PhotoPickerData } from "@/lib/news/newsClient";
import { showToast } from "@/lib/toast";
import { PressPhotoPicker } from "./PressPhotoPicker";
import { Infographic } from "@/components/news/Infographic";
import { SummaryBand } from "@/components/news/SummaryBand";
import newsTokens from "@/components/news/news.module.css";
import styles from "./newsdesk.module.css";

export type InsertKind = "paragraph" | "band" | "photo";

/** NEWS-8 — 고르기 줄 · 입력 칸 오른쪽 끝 [닫기](대표 승인 2026-12-15 §5 2번). */
function CloseButton({ onClose }: { onClose: () => void }): JSX.Element {
  const { t } = useT();
  return (
    <button type="button" className={`${styles.btn} ${styles.small} ${styles.closeEnd}`} onClick={onClose} data-testid="insert-close">
      {t("newsdesk.close")}
    </button>
  );
}

export function InsertMenu({
  kinds,
  onPick,
  onClose,
}: {
  kinds: { band: boolean; photo: boolean };
  onPick: (k: InsertKind) => void;
  /** NEWS-8 — [닫기](글은 그대로). */
  onClose: () => void;
}): JSX.Element {
  const { t } = useT();
  const opt = (k: InsertKind, label: string, on: boolean) => (
    <button
      type="button"
      className={`${styles.btn} ${styles.small}`}
      onClick={() => onPick(k)}
      disabled={!on}
      data-testid={`insert-${k}`}
    >
      {label}
    </button>
  );
  return (
    <div className={styles.insertMenu} role="group" data-testid="insert-menu">
      <div className={styles.insertOpts}>
        {opt("paragraph", t("newsdesk.insert.paragraph"), true)}
        {opt("band", t("newsdesk.insert.band"), kinds.band)}
        {opt("photo", t("newsdesk.insert.photo"), kinds.photo)}
        <CloseButton onClose={onClose} />
      </div>
    </div>
  );
}

const num = (raw: string): number | null => {
  const t = raw.trim().replace(/,/g, "");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

/** 미리 보기 — 넣을 수 있는 모양이 아니어도 다 채운 줄만으로 그려 본다(빈 그림이면 그리지 않는다). */
function previewOf(form: FigureFormState): InfographicBlock | null {
  const head = { type: "infographic" as const, title: form.title.trim(), ...(form.desc.trim() ? { desc: form.desc.trim() } : {}) };
  if (form.chart === "line") {
    const cols = form.points.map((p, j) => j).filter((j) => form.points[j].label.trim() !== "");
    const series = form.series
      .filter((s) => s.label.trim() !== "" && cols.every((j) => num(s.values[j] ?? "") !== null))
      .map((s) => ({ label: s.label.trim(), values: cols.map((j) => num(s.values[j] ?? "") as number), highlight: s.highlight }));
    if (cols.length < 2 || series.length === 0) return null;
    return { ...head, chart: "line", points: cols.map((j) => form.points[j].label.trim()), series };
  }
  if (form.chart === "summary") {
    const items = form.items
      .filter((it) => it.label.trim() !== "" && num(it.value) !== null)
      .slice(0, itemLimit("summary").max)
      .map((it) => ({
        value: num(it.value) as number,
        unit: (it.unit ?? "").trim(),
        label: it.label.trim(),
        ...((it.text ?? "").trim() ? { note: (it.text ?? "").trim() } : {}),
        highlight: it.highlight,
      }));
    return items.length ? { ...head, chart: "summary", items } : null;
  }
  if (form.chart === "timeline") {
    const events = form.items
      .map((it) => ({ date: parseTimelineDate(it.date ?? ""), it }))
      .filter((x) => x.date && x.it.label.trim() !== "")
      .slice(0, itemLimit("timeline").max)
      .map(({ date, it }) => ({ date: date!, title: it.label.trim(), ...((it.text ?? "").trim() ? { note: (it.text ?? "").trim() } : {}) }));
    return events.length ? { ...head, chart: "timeline", events } : null;
  }
  if (form.chart === "list") {
    const items = form.items
      .filter((it) => it.label.trim() !== "")
      .slice(0, itemLimit("list").max)
      .map((it) => ({ label: it.label.trim(), ...((it.text ?? "").trim() ? { text: (it.text ?? "").trim() } : {}), highlight: it.highlight }));
    return items.length ? { ...head, chart: "list", items } : null;
  }
  const items = form.items
    .filter((it) => it.label.trim() !== "" && num(it.value) !== null)
    .map((it) => ({ label: it.label.trim(), value: num(it.value) as number, highlight: it.highlight }));
  if (items.length === 0) return null;
  if ((form.chart === "pie" || form.chart === "donut") && items.reduce((s, it) => s + it.value, 0) <= 0) return null;
  return { ...head, chart: form.chart, items } as InfographicBlock;
}

const CHART_LABEL: Record<InfographicChart, MessageKey> = {
  bar: "newsdesk.fig.bar",
  pie: "newsdesk.fig.pie",
  ribbon: "newsdesk.fig.ribbon",
  column: "newsdesk.fig.column",
  line: "newsdesk.fig.line",
  donut: "newsdesk.fig.donut",
  list: "newsdesk.fig.list",
  summary: "newsdesk.fig.summary",
  timeline: "newsdesk.fig.timeline",
};

export function FigureForm({
  keep,
  lang,
  onInsert,
  onClose,
}: {
  keep?: InfographicBlock;
  /** 고치는 판의 언어 — 미리 보기 타임라인 날짜 글자. */
  lang?: Lang;
  /** origins = 항목 · 가로 칸 · 선마다 고치던 그림의 몇 번에서 왔는지(다른 언어 판 이름 맞추기 · 새 것은 null). */
  onInsert: (b: InfographicBlock, origins: FigureOrigins) => void;
  /** NEWS-8 — [닫기](넣지 않고 닫는다 · 글은 그대로). */
  onClose: () => void;
}): JSX.Element {
  const { t } = useT();
  const [form, setForm] = useState<FigureFormState>(() => (keep ? formFromInfographic(keep) : emptyFigureForm()));
  const ready = infographicFromForm(form, keep);
  const preview = previewOf(form);
  const setItem = (i: number, patch: Partial<FigureFormState["items"][number]>) =>
    setForm((f) => ({ ...f, items: f.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const setPoint = (j: number, label: string) => setForm((f) => ({ ...f, points: f.points.map((p, k) => (k === j ? { ...p, label } : p)) }));
  const setSeries = (i: number, patch: Partial<FigureFormState["series"][number]>) =>
    setForm((f) => ({ ...f, series: f.series.map((s, k) => (k === i ? { ...s, ...patch } : s)) }));
  const setSeriesValue = (i: number, j: number, v: string) =>
    setForm((f) => ({ ...f, series: f.series.map((s, k) => (k === i ? { ...s, values: s.values.map((x, m) => (m === j ? v : x)) } : s)) }));
  const isList = form.chart === "list";
  const isLine = form.chart === "line";
  const isSummary = form.chart === "summary";
  const isTimeline = form.chart === "timeline";
  const highlightBox = (checked: boolean, onChange: (v: boolean) => void, testid: string) => (
    <label className={styles.itemCheck}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} data-testid={testid} />
      <span className={styles.itemCheckText}>{t("newsdesk.fig.highlight")}</span>
    </label>
  );

  return (
    <div className={styles.insertForm} data-testid="figure-form">
      <div className={styles.chartToggle} role="group">
        {INFOGRAPHIC_CHARTS.map((c) => (
          <button
            key={c}
            type="button"
            className={`${styles.btn} ${styles.small} ${form.chart === c ? styles.btnRoyal : ""}`}
            aria-pressed={form.chart === c}
            onClick={() => setForm((f) => ({ ...f, chart: c }))}
            data-testid={`figure-chart-${c}`}
          >
            {t(CHART_LABEL[c])}
          </button>
        ))}
      </div>
      <label className={styles.formField}>
        <span className={styles.fieldLabel}>{t("newsdesk.fig.title")}</span>
        <input className={styles.input} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} data-testid="figure-title" />
      </label>
      <label className={styles.formField}>
        <span className={styles.fieldLabel}>{t("newsdesk.fig.desc")}</span>
        <input className={styles.input} value={form.desc} onChange={(e) => setForm((f) => ({ ...f, desc: e.target.value }))} data-testid="figure-desc" />
      </label>

      {isLine ? (
        <>
          <span className={styles.fieldLabel}>{t("newsdesk.fig.pointLabel")}</span>
          <div className={styles.pointRow}>
            {form.points.map((p, j) => (
              <input
                key={j}
                className={styles.input}
                aria-label={t("newsdesk.fig.pointLabel")}
                value={p.label}
                onChange={(e) => setPoint(j, e.target.value)}
                data-testid="figure-point"
              />
            ))}
          </div>
          {form.series.map((s, i) => (
            <div key={i} className={styles.seriesBlock} data-testid="figure-series">
              <div className={styles.seriesHead}>
                <input
                  className={styles.input}
                  aria-label={t("newsdesk.fig.lineName")}
                  placeholder={t("newsdesk.fig.lineName")}
                  value={s.label}
                  onChange={(e) => setSeries(i, { label: e.target.value })}
                  data-testid="figure-series-label"
                />
                {highlightBox(s.highlight, (v) => setSeries(i, { highlight: v }), "figure-series-highlight")}
              </div>
              <div className={styles.pointRow}>
                {s.values.map((v, j) => (
                  <input
                    key={j}
                    className={styles.input}
                    aria-label={`${t("newsdesk.fig.number")} ${form.points[j]?.label ?? ""}`.trim()}
                    inputMode="decimal"
                    value={v}
                    onChange={(e) => setSeriesValue(i, j, e.target.value)}
                    data-testid="figure-series-value"
                  />
                ))}
              </div>
            </div>
          ))}
        </>
      ) : isSummary ? (
        <>
          <div className={styles.itemHeadSummary} aria-hidden="true">
            <span>{t("newsdesk.fig.label")}</span>
            <span>{t("newsdesk.fig.number")}</span>
            <span>{t("newsdesk.fig.unit")}</span>
            <span>{t("newsdesk.fig.itemText")}</span>
            <span>{t("newsdesk.fig.highlight")}</span>
          </div>
          {form.items.map((it, i) => (
            <div key={i} className={styles.itemRowSummary} data-testid="figure-item">
              <input className={styles.input} aria-label={t("newsdesk.fig.label")} value={it.label} onChange={(e) => setItem(i, { label: e.target.value })} data-testid="figure-item-label" />
              <input
                className={styles.input}
                aria-label={t("newsdesk.fig.number")}
                inputMode="decimal"
                value={it.value}
                onChange={(e) => setItem(i, { value: e.target.value })}
                data-testid="figure-item-value"
              />
              <input className={styles.input} aria-label={t("newsdesk.fig.unit")} value={it.unit ?? ""} onChange={(e) => setItem(i, { unit: e.target.value })} data-testid="figure-item-unit" />
              <input className={styles.input} aria-label={t("newsdesk.fig.itemText")} value={it.text ?? ""} onChange={(e) => setItem(i, { text: e.target.value })} data-testid="figure-item-text" />
              {highlightBox(it.highlight, (v) => setItem(i, { highlight: v }), "figure-item-highlight")}
            </div>
          ))}
        </>
      ) : isTimeline ? (
        <>
          <div className={styles.itemHeadTimeline} aria-hidden="true">
            <span>{t("newsdesk.fig.date")}</span>
            <span>{t("newsdesk.fig.itemTitle")}</span>
            <span>{t("newsdesk.fig.itemText")}</span>
          </div>
          {form.items.map((it, i) => (
            <div key={i} className={styles.itemRowTimeline} data-testid="figure-item">
              <input
                className={styles.input}
                aria-label={t("newsdesk.fig.date")}
                inputMode="decimal"
                placeholder="2026.12.3"
                value={it.date ?? ""}
                onChange={(e) => setItem(i, { date: e.target.value })}
                data-testid="figure-item-date"
              />
              <input className={styles.input} aria-label={t("newsdesk.fig.itemTitle")} value={it.label} onChange={(e) => setItem(i, { label: e.target.value })} data-testid="figure-item-label" />
              <input className={styles.input} aria-label={t("newsdesk.fig.itemText")} value={it.text ?? ""} onChange={(e) => setItem(i, { text: e.target.value })} data-testid="figure-item-text" />
            </div>
          ))}
        </>
      ) : (
        <>
          <div className={isList ? styles.itemHeadList : styles.itemHead} aria-hidden="true">
            <span>{t(isList ? "newsdesk.fig.itemTitle" : "newsdesk.fig.label")}</span>
            <span>{t(isList ? "newsdesk.fig.itemText" : "newsdesk.fig.number")}</span>
            <span>{t("newsdesk.fig.highlight")}</span>
          </div>
          {form.items.map((it, i) => (
            <div key={i} className={isList ? styles.itemRowList : styles.itemRow} data-testid="figure-item">
              <input
                className={styles.input}
                aria-label={t(isList ? "newsdesk.fig.itemTitle" : "newsdesk.fig.label")}
                value={it.label}
                onChange={(e) => setItem(i, { label: e.target.value })}
                data-testid="figure-item-label"
              />
              {isList ? (
                <input
                  className={styles.input}
                  aria-label={t("newsdesk.fig.itemText")}
                  value={it.text ?? ""}
                  onChange={(e) => setItem(i, { text: e.target.value })}
                  data-testid="figure-item-text"
                />
              ) : (
                <input
                  className={styles.input}
                  aria-label={t("newsdesk.fig.number")}
                  inputMode="decimal"
                  value={it.value}
                  onChange={(e) => setItem(i, { value: e.target.value })}
                  data-testid="figure-item-value"
                />
              )}
              {highlightBox(it.highlight, (v) => setItem(i, { highlight: v }), "figure-item-highlight")}
            </div>
          ))}
        </>
      )}
      <div className={styles.actions}>
        {isLine ? (
          <>
            <button
              type="button"
              className={`${styles.btn} ${styles.small}`}
              onClick={() => setForm(addFigurePoint)}
              disabled={form.points.length >= itemLimit("line").max}
              data-testid="figure-add-point"
            >
              {t("newsdesk.fig.addPoint")}
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.small}`}
              onClick={() => setForm(addFigureSeries)}
              disabled={form.series.length >= INFOGRAPHIC_LINE_MAX_SERIES}
              data-testid="figure-add-line"
            >
              {t("newsdesk.fig.addLine")}
            </button>
          </>
        ) : (
          <button
            type="button"
            className={`${styles.btn} ${styles.small}`}
            onClick={() => setForm((f) => ({ ...f, items: [...f.items, { label: "", value: "", highlight: false }] }))}
            disabled={form.items.length >= itemLimit(form.chart).max}
            data-testid="figure-add-item"
          >
            {t("newsdesk.fig.addItem")}
          </button>
        )}
        <button
          type="button"
          className={`${styles.btn} ${styles.small} ${styles.btnPrimary}`}
          onClick={() => ready && onInsert(ready, figureOrigins(form))}
          disabled={!ready}
          data-testid="insert-do"
        >
          {t("newsdesk.insert.do")}
        </button>
        <CloseButton onClose={onClose} />
      </div>
      {preview ? (
        <div className={`${newsTokens.tokens} ${styles.insertPreview}`} data-testid="figure-preview">
          <Infographic block={preview} lang={lang} />
        </div>
      ) : null}
    </div>
  );
}

export function BandForm({ keep, onInsert, onClose }: { keep?: HeroBlock; onInsert: (b: HeroBlock) => void; onClose: () => void }): JSX.Element {
  const { t } = useT();
  const [form, setForm] = useState<BandFormState>(() => (keep ? formFromBand(keep) : emptyBandForm()));
  const ready = bandFromForm(form, keep);
  const field = (k: keyof BandFormState, label: string) => (
    <label className={styles.formField}>
      <span className={styles.fieldLabel}>{label}</span>
      <input className={styles.input} value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} data-testid={`band-${k}`} />
    </label>
  );
  return (
    <div className={styles.insertForm} data-testid="band-form">
      {field("kicker", t("newsdesk.band.kicker"))}
      {field("title", t("newsdesk.fig.title"))}
      {field("subtitle", t("newsdesk.fig.desc"))}
      <div className={styles.actions}>
        <button
          type="button"
          className={`${styles.btn} ${styles.small} ${styles.btnPrimary}`}
          onClick={() => ready && onInsert(ready)}
          disabled={!ready}
          data-testid="insert-do"
        >
          {t("newsdesk.insert.do")}
        </button>
        <CloseButton onClose={onClose} />
      </div>
      {form.title.trim() ? (
        <div className={`${newsTokens.tokens} ${styles.insertPreview}`} data-testid="band-preview">
          <SummaryBand block={{ type: "hero", kicker: form.kicker.trim(), title: form.title.trim(), subtitle: form.subtitle.trim() }} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * NEWS-11 — ＋ → 사진(원장 D-167). 고른 사진 · 직접 넣은 사진을 서버가 사진 칸 값으로 만들어 주면 그 조각 바로 아래에 넣는다.
 * 문구는 모두 기존 승인 문구(사진 고르기 · 사진 직접 넣기 · 사진 출처 칸 · 출처 필수 안내 · 닫기).
 */
export function PhotoForm({ slug, onInsert, onClose }: { slug: string; onInsert: (b: PhotoBlock) => void; onClose: () => void }): JSX.Element {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [credit, setCredit] = useState("");
  const [creditError, setCreditError] = useState(false);
  const [picker, setPicker] = useState<PhotoPickerData | null>(null);
  const [folderKey, setFolderKey] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function run(fn: () => Promise<void>): Promise<void> {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      console.error("[PhotoForm]", e);
      const code = (e as { details?: { code?: unknown } } | null)?.details?.code;
      if (code === "photo-credit-required") setCreditError(true);
      else showToast(errorToastText(e));
    } finally {
      setBusy(false);
    }
  }
  const openPicker = () =>
    run(async () => {
      const data = await listPressPhotos(slug);
      setFolderKey(data.initialFolder ? photoFolderKey(data.initialFolder) : null);
      setPicker(data);
    });
  const pick = (photoId: string) =>
    run(async () => {
      onInsert(photoBlockFor(await makeBodyPhoto(slug, "pick", { photoId })));
    });
  function startUpload(): void {
    if (!validateCredit(credit)) {
      setCreditError(true);
      return;
    }
    fileRef.current?.click();
  }
  const onFile = (file: File | undefined) => {
    if (!file) return;
    void run(async () => {
      const uploadPath = await uploadPressPhotoTemp(file);
      onInsert(photoBlockFor(await makeBodyPhoto(slug, "upload", { uploadPath, credit })));
    });
  };

  return (
    <div className={styles.insertForm} data-testid="photo-form">
      <div className={styles.insertOpts}>
        <button type="button" className={`${styles.btn} ${styles.small}`} onClick={openPicker} disabled={busy} data-testid="body-photo-choose">
          {t("newsdesk.photo.choose")}
        </button>
        <button type="button" className={`${styles.btn} ${styles.small}`} onClick={startUpload} disabled={busy} data-testid="body-photo-upload">
          {t("newsdesk.photo.upload")}
        </button>
        <CloseButton onClose={onClose} />
      </div>
      <label className={styles.photoCreditRow}>
        <span className={styles.hint}>{t("newsdesk.photo.creditLabel")}</span>
        <input
          className={styles.input}
          value={credit}
          maxLength={200}
          onChange={(e) => {
            setCredit(e.target.value);
            setCreditError(false);
          }}
          data-testid="body-photo-credit-input"
        />
      </label>
      {creditError ? (
        <div className={styles.warnLine} role="alert" data-testid="body-photo-credit-error">
          {t("newsdesk.photo.creditRequired")}
        </div>
      ) : null}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        data-testid="body-photo-file"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {picker ? (
        <PressPhotoPicker
          data={picker}
          folderKey={folderKey}
          currentPhotoId={null}
          busy={busy}
          onFolder={setFolderKey}
          onPick={pick}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </div>
  );
}
