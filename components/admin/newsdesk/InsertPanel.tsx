"use client";

/**
 * InsertPanel — 뉴스데스크 편집기의 ＋ 고르기 창과 입력 칸 (NEWS-5 · 지시서 §3 ~ §5 · 문구 §6 글자 그대로).
 *
 *   InsertMenu  ＋ → 문단 · 인포그래픽 · 요약 띠. 그림이 2개면 인포그래픽이 꺼지고 8번 안내 · 띠가 있으면 요약 띠가 꺼진다.
 *   FigureForm  그림 종류(막대 · 원) · 제목 · 설명 한 줄 · 항목 줄(이름 · 숫자 · 강조) · [항목 더하기] · [넣기] + 실제 지면 부품 미리 보기.
 *   BandForm    머리 글자 · 제목 · 설명 한 줄 · [넣기] + 실제 지면 부품 미리 보기.
 *
 * 판단(넣을 수 있는지 · 상한 · 세 언어 자리)은 lib/news/deskInsert. 이 파일은 그리기와 입력만.
 * 닫기: 새로 넣는 칸은 그 자리의 ＋를 다시 누르면 닫힌다 · 고치는 칸은 그림 · 띠를 다시 누르면 닫힌다(새 문구 없이).
 */
import { useState } from "react";
import { useT } from "@/lib/i18n/useT";
import {
  bandFromForm,
  emptyBandForm,
  emptyFigureForm,
  formFromBand,
  formFromInfographic,
  infographicFromForm,
  itemOrigins,
  type BandForm as BandFormState,
  type FigureForm as FigureFormState,
} from "@/lib/news/deskInsert";
import { INFOGRAPHIC_MAX_ITEMS, type InfographicBlock } from "@/lib/news/infographic";
import type { HeroBlock } from "@/lib/news/articleDoc";
import { Infographic } from "@/components/news/Infographic";
import { SummaryBand } from "@/components/news/SummaryBand";
import newsTokens from "@/components/news/news.module.css";
import styles from "./newsdesk.module.css";

export type InsertKind = "paragraph" | "infographic" | "band";

export function InsertMenu({
  kinds,
  onPick,
}: {
  kinds: { infographic: boolean; band: boolean };
  onPick: (k: InsertKind) => void;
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
        {opt("infographic", t("newsdesk.insert.infographic"), kinds.infographic)}
        {opt("band", t("newsdesk.insert.band"), kinds.band)}
      </div>
      {!kinds.infographic ? (
        <div className={styles.hint} data-testid="insert-figure-limit">
          {t("newsdesk.insert.figureLimit")}
        </div>
      ) : null}
    </div>
  );
}

/** 미리 보기 — 넣을 수 있는 모양이 아니어도 다 채운 줄만으로 그려 본다(빈 그림이면 그리지 않는다). */
function previewOf(form: FigureFormState): InfographicBlock | null {
  const items = form.items
    .filter((it) => it.label.trim() !== "" && /^\d+(\.\d+)?$/.test(it.value.trim().replace(/,/g, "")))
    .map((it) => ({ label: it.label.trim(), value: Number(it.value.trim().replace(/,/g, "")), highlight: it.highlight }));
  if (items.length === 0) return null;
  if (form.chart === "pie" && items.reduce((s, it) => s + it.value, 0) <= 0) return null;
  return { type: "infographic", chart: form.chart, title: form.title.trim(), ...(form.desc.trim() ? { desc: form.desc.trim() } : {}), items };
}

export function FigureForm({
  keep,
  onInsert,
}: {
  keep?: InfographicBlock;
  /** origins = 그림 항목마다 고치던 그림의 몇 번 줄에서 왔는지(다른 언어 판 이름 맞추기 · 새 줄은 null). */
  onInsert: (b: InfographicBlock, origins: (number | null)[]) => void;
}): JSX.Element {
  const { t } = useT();
  const [form, setForm] = useState<FigureFormState>(() => (keep ? formFromInfographic(keep) : emptyFigureForm()));
  const ready = infographicFromForm(form, keep);
  const preview = previewOf(form);
  const setItem = (i: number, patch: Partial<FigureFormState["items"][number]>) =>
    setForm((f) => ({ ...f, items: f.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));

  return (
    <div className={styles.insertForm} data-testid="figure-form">
      <div className={styles.chartToggle} role="group">
        {(["bar", "pie"] as const).map((c) => (
          <button
            key={c}
            type="button"
            className={`${styles.btn} ${styles.small} ${form.chart === c ? styles.btnRoyal : ""}`}
            aria-pressed={form.chart === c}
            onClick={() => setForm((f) => ({ ...f, chart: c }))}
            data-testid={`figure-chart-${c}`}
          >
            {t(c === "bar" ? "newsdesk.fig.bar" : "newsdesk.fig.pie")}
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
      <div className={styles.itemHead} aria-hidden="true">
        <span>{t("newsdesk.fig.label")}</span>
        <span>{t("newsdesk.fig.number")}</span>
        <span>{t("newsdesk.fig.highlight")}</span>
      </div>
      {form.items.map((it, i) => (
        <div key={i} className={styles.itemRow} data-testid="figure-item">
          <input
            className={styles.input}
            aria-label={t("newsdesk.fig.label")}
            value={it.label}
            onChange={(e) => setItem(i, { label: e.target.value })}
            data-testid="figure-item-label"
          />
          <input
            className={styles.input}
            aria-label={t("newsdesk.fig.number")}
            inputMode="decimal"
            value={it.value}
            onChange={(e) => setItem(i, { value: e.target.value })}
            data-testid="figure-item-value"
          />
          <label className={styles.itemCheck}>
            <input type="checkbox" checked={it.highlight} onChange={(e) => setItem(i, { highlight: e.target.checked })} data-testid="figure-item-highlight" />
            <span className={styles.itemCheckText}>{t("newsdesk.fig.highlight")}</span>
          </label>
        </div>
      ))}
      <div className={styles.actions}>
        <button
          type="button"
          className={`${styles.btn} ${styles.small}`}
          onClick={() => setForm((f) => ({ ...f, items: [...f.items, { label: "", value: "", highlight: false }] }))}
          disabled={form.items.length >= INFOGRAPHIC_MAX_ITEMS}
          data-testid="figure-add-item"
        >
          {t("newsdesk.fig.addItem")}
        </button>
        <button
          type="button"
          className={`${styles.btn} ${styles.small} ${styles.btnPrimary}`}
          onClick={() => ready && onInsert(ready, itemOrigins(form))}
          disabled={!ready}
          data-testid="insert-do"
        >
          {t("newsdesk.insert.do")}
        </button>
      </div>
      {preview ? (
        <div className={`${newsTokens.tokens} ${styles.insertPreview}`} data-testid="figure-preview">
          <Infographic block={preview} />
        </div>
      ) : null}
    </div>
  );
}

export function BandForm({ keep, onInsert }: { keep?: HeroBlock; onInsert: (b: HeroBlock) => void }): JSX.Element {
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
      </div>
      {form.title.trim() ? (
        <div className={`${newsTokens.tokens} ${styles.insertPreview}`} data-testid="band-preview">
          <SummaryBand block={{ type: "hero", kicker: form.kicker.trim(), title: form.title.trim(), subtitle: form.subtitle.trim() }} />
        </div>
      ) : null}
    </div>
  );
}
