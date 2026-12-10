"use client";

/**
 * 기사 본문 그림 블록 — 막대 · 원 (NEWS-4 PR 3 · D-136 캔버스 ② · 자료 모양 lib/news/infographic).
 * 길이 · 조각은 숫자에서 계산한다. 색은 토큰만(강조 막대 = 밝은 지면용 금색).
 */
import { barRows, pieGradient, pieSlices, type InfographicBlock } from "@/lib/news/infographic";
import styles from "./articlePage.module.css";

/** 원 조각 색 차례 — 토큰만(불변 원칙 2-1). */
const PIE_TONES = [
  "var(--color-royal)",
  "var(--color-turquoise)",
  "var(--color-gold-ink)",
  "var(--color-crimson)",
  "var(--color-ink-soft)",
  "var(--color-border-light)",
] as const;

export function Infographic({ block }: { block: InfographicBlock }): JSX.Element {
  const head = (
    <>
      <div className={styles.figTitle}>{block.title}</div>
      {block.desc ? <div className={styles.figDesc}>{block.desc}</div> : null}
    </>
  );
  const note = block.note ? <figcaption className={styles.figNote}>{block.note}</figcaption> : null;

  if (block.chart === "pie") {
    const slices = pieSlices(block);
    return (
      <figure className={styles.fig} data-testid="article-infographic" data-chart="pie">
        <div className={styles.pieGrid}>
          <div>
            {head}
            <ul className={styles.legend}>
              {slices.map((s) => (
                <li key={s.tone} className={styles.legendRow} data-testid="infographic-slice" data-pct={s.pct}>
                  <span className={styles.legendDot} style={{ background: PIE_TONES[s.tone % PIE_TONES.length] }} />
                  <span className={styles.legendLabel}>{s.label}</span>
                  <b className={styles.legendPct}>{s.pct}%</b>
                </li>
              ))}
            </ul>
          </div>
          <div
            className={styles.pie}
            role="img"
            aria-label={slices.map((s) => `${s.label} ${s.pct}%`).join(" · ")}
            style={{ background: pieGradient(slices, PIE_TONES) }}
            data-testid="infographic-pie"
          />
        </div>
        {note}
      </figure>
    );
  }

  return (
    <figure className={styles.fig} data-testid="article-infographic" data-chart="bar">
      {head}
      <div className={styles.bars}>
        {barRows(block).map((r, i) => (
          <div key={i} className={styles.barRow} data-testid="infographic-bar" data-pct={r.pct} data-highlight={r.highlight ? "true" : undefined}>
            <span className={styles.barLabel}>{r.label}</span>
            <span className={styles.barTrack}>
              <span className={r.highlight ? styles.barFillOn : styles.barFill} style={{ width: `${r.pct}%` }} />
            </span>
            <span className={styles.barValue}>{r.text}</span>
          </div>
        ))}
      </div>
      {note}
    </figure>
  );
}
