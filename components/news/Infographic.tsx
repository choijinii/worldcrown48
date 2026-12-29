"use client";

/**
 * 기사 본문 그림 블록 — 막대 · 원 (NEWS-4 PR 3 · D-136 캔버스 ② · 자료 모양 lib/news/infographic)
 * + NEWS-6 순위 리본 · 기둥 · 꺾은선 · 도넛 · 번호 목록(시안 REF_NEWS-6 값 그대로).
 * 길이 · 높이 · 조각 · 점 자리는 숫자에서 계산한다(lib/news/infographic). 색은 토큰만 · 강조는 금색 하나.
 * NEWS-13(쪽지 D-183) — 요약 카드(시안 8번 · 강조 칸 하나만 진한 남색) · 타임라인(시안 9번 · 날짜는 언어마다 지면이 적는다).
 */
import {
  PIE_TONE_VARS,
  DONUT_RADIUS,
  barRows,
  columnRows,
  donutView,
  formatInfographicValue,
  formatTimelineDate,
  lineGeometry,
  pieGradient,
  pieSlices,
  ribbonRows,
  sortedTimelineEvents,
  type InfographicBlock,
  type LineInfographic,
  type ListInfographic,
  type SummaryInfographic,
  type TimelineInfographic,
  type ValueInfographic,
} from "@/lib/news/infographic";
import { useI18n } from "@/lib/i18n";
import type { Lang } from "@/lib/news/articleDoc";
import styles from "./articlePage.module.css";

/** 꺾은선 그림 폭 — 시안 548 · 좁은 화면(≤599px)은 320 으로 따로 계산해 글자가 작아지지 않게. */
const LINE_WIDE = 548;
const LINE_NARROW = 320;

function LineSvg({ block, width, className }: { block: LineInfographic; width: number; className: string }): JSX.Element {
  const g = lineGeometry(block, width);
  const label = block.series.map((s) => `${s.label} ${s.values[s.values.length - 1]}`).join(", ");
  return (
    <svg viewBox={`0 0 ${g.width} ${g.height}`} role="img" aria-label={`${block.title}: ${label}`} className={className} data-testid="infographic-line" data-width={width}>
      <g className={styles.lineGrid}>
        {g.ticks.map((t) => (
          <line key={t.y} x1={g.plotLeft} y1={t.y} x2={g.plotRight} y2={t.y} />
        ))}
      </g>
      <g className={styles.lineTick}>
        {g.ticks.map((t) => (
          <text key={t.y} x={g.plotLeft - 8} y={t.y + 4}>
            {t.text}
          </text>
        ))}
      </g>
      {g.lines.map((l, i) => (
        <polyline key={i} points={l.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" style={{ stroke: l.color, strokeWidth: l.width }} />
      ))}
      {g.lines.map((l, i) => (
        <circle key={i} cx={l.end.x} cy={l.end.y} r={l.end.r} style={{ fill: l.color }} />
      ))}
      <g className={styles.lineEnd}>
        {g.lines.map((l, i) => (
          <text key={i} x={l.end.x + 12} y={l.end.labelY} fontWeight={l.highlight ? 700 : undefined} data-testid="infographic-line-end" data-highlight={l.highlight ? "true" : undefined}>
            {l.end.text}
          </text>
        ))}
      </g>
      <g className={styles.lineX}>
        {g.xLabels.map((x, i) => (
          <text key={i} x={x.x} y={194}>
            {x.text}
          </text>
        ))}
      </g>
    </svg>
  );
}

function Ribbon({ block }: { block: ValueInfographic }): JSX.Element {
  return (
    <div className={styles.ribbons}>
      {ribbonRows(block).map((r, i) => (
        <div key={i} className={styles.ribbonRow} data-testid="infographic-ribbon-row" data-pct={r.pct} data-highlight={r.highlight ? "true" : undefined}>
          <div className={styles.ribbon} style={{ width: `max(${r.pct}%, 120px)` }}>
            <span className={styles.ribbonRank}>{r.rank}</span>
            <span className={r.highlight ? styles.ribbonBandOn : styles.ribbonBand}>{r.label}</span>
          </div>
          <span className={styles.barValue}>{r.text}</span>
        </div>
      ))}
    </div>
  );
}

function Columns({ block }: { block: ValueInfographic }): JSX.Element {
  const rows = columnRows(block);
  const cols = { gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` };
  return (
    <>
      <div className={styles.columns} style={cols}>
        {rows.map((r, i) => (
          <div key={i} className={styles.columnCell} data-testid="infographic-column" data-pct={r.pct} data-highlight={r.highlight ? "true" : undefined}>
            <span className={styles.columnValue}>{r.text}</span>
            <span className={r.highlight ? styles.columnBarOn : styles.columnBar} style={{ height: `calc(var(--column-full) * ${r.pct / 100})` }} />
          </div>
        ))}
      </div>
      <div className={styles.columnLabels} style={cols}>
        {rows.map((r, i) => (
          <span key={i} className={styles.columnLabel}>
            {r.label}
          </span>
        ))}
      </div>
    </>
  );
}

function Donut({ block }: { block: ValueInfographic }): JSX.Element {
  const v = donutView(block);
  return (
    <div className={styles.donutGrid}>
      <ul className={styles.donutLegend}>
        {v.slices.map((s) => (
          <li key={s.tone} className={styles.donutLegendRow} data-testid="infographic-slice" data-pct={s.pct}>
            <span className={styles.donutSwatch} style={{ background: s.color }} />
            <span className={styles.legendLabel}>{s.label}</span>
            <b className={styles.donutPct}>{s.pct}%</b>
          </li>
        ))}
      </ul>
      <svg
        viewBox="0 0 200 200"
        role="img"
        aria-label={v.slices.map((s) => `${s.label} ${s.pct}%`).join(" · ")}
        className={styles.donut}
        data-testid="infographic-donut"
      >
        <g transform="rotate(-90 100 100)" fill="none" strokeWidth={30}>
          {v.slices.map((s) => (
            <circle
              key={s.tone}
              cx={100}
              cy={100}
              r={DONUT_RADIUS}
              style={{ stroke: s.color }}
              strokeDasharray={`${s.dash} ${v.circumference.toFixed(2)}`}
              strokeDashoffset={s.offset}
            />
          ))}
        </g>
        <text x={100} y={98} className={styles.donutCenterPct} data-testid="infographic-donut-center">
          {v.center.pct}%
        </text>
        <text x={100} y={120} className={styles.donutCenterLabel}>
          {v.center.label}
        </text>
      </svg>
    </div>
  );
}

function NumberedList({ block }: { block: ListInfographic }): JSX.Element {
  return (
    <div className={styles.numList}>
      {block.items.map((it, i) => (
        <div key={i} className={styles.numRow} data-testid="infographic-list-item" data-highlight={it.highlight ? "true" : undefined}>
          <span className={it.highlight ? styles.numBoxOn : styles.numBox}>{String(i + 1).padStart(2, "0")}</span>
          <div>
            <div className={styles.numTitle}>{it.label}</div>
            {it.text ? <div className={styles.numText}>{it.text}</div> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function SummaryCards({ block }: { block: SummaryInfographic }): JSX.Element {
  return (
    <div className={styles.cards} data-count={block.items.length} style={{ ["--cards" as string]: block.items.length }}>
      {block.items.map((it, i) => (
        <div key={i} className={it.highlight ? styles.cardOn : styles.cardOff} data-testid="infographic-card" data-highlight={it.highlight ? "true" : undefined}>
          <div className={styles.cardNum}>
            <span className={styles.cardValue}>{formatInfographicValue(it.value)}</span>
            {it.unit ? <span className={styles.cardUnit}>{it.unit}</span> : null}
          </div>
          <div className={styles.cardLabel}>{it.label}</div>
          {it.note ? <div className={styles.cardNote}>{it.note}</div> : null}
        </div>
      ))}
    </div>
  );
}

function Timeline({ block, lang }: { block: TimelineInfographic; lang: Lang }): JSX.Element {
  const events = sortedTimelineEvents(block);
  return (
    <ol className={styles.timeline} style={{ ["--events" as string]: events.length }}>
      {events.map((e, i) => (
        <li key={i} className={styles.tlEvent} data-testid="infographic-event" data-last={i === events.length - 1 ? "true" : undefined}>
          <span className={i === events.length - 1 ? styles.tlDotOn : styles.tlDot} aria-hidden="true" />
          <div className={styles.tlBody}>
            <div className={styles.tlDate} data-testid="infographic-event-date">
              {formatTimelineDate(e.date, lang)}
            </div>
            <div className={styles.tlTitle}>{e.title}</div>
            {e.note ? <div className={styles.tlNote}>{e.note}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** lang = 그림 글자의 언어(타임라인 날짜 글자). 없으면 화면 언어 — 편집기는 고치는 판의 언어를 넘긴다. */
export function Infographic({ block, lang }: { block: InfographicBlock; lang?: Lang }): JSX.Element {
  const ui = useI18n().lang;
  const head = (
    <>
      <div className={styles.figTitle}>{block.title}</div>
      {block.desc ? <div className={styles.figDesc}>{block.desc}</div> : null}
    </>
  );
  const note = block.note ? <figcaption className={styles.figNote}>{block.note}</figcaption> : null;
  const frame = (body: JSX.Element) => (
    <figure className={styles.fig} data-testid="article-infographic" data-chart={block.chart}>
      {head}
      {body}
      {note}
    </figure>
  );

  switch (block.chart) {
    case "line":
      return frame(
        <div className={styles.lineBox}>
          <LineSvg block={block} width={LINE_WIDE} className={styles.lineWide} />
          <LineSvg block={block} width={LINE_NARROW} className={styles.lineNarrow} />
        </div>,
      );
    case "list":
      return frame(<NumberedList block={block} />);
    case "summary":
      return frame(<SummaryCards block={block} />);
    case "timeline":
      return frame(<Timeline block={block} lang={lang ?? ui} />);
    case "ribbon":
      return frame(<Ribbon block={block} />);
    case "column":
      return frame(<Columns block={block} />);
    case "donut":
      return frame(<Donut block={block} />);
    case "pie": {
      const slices = pieSlices(block);
      return (
        <figure className={styles.fig} data-testid="article-infographic" data-chart="pie">
          <div className={styles.pieGrid}>
            <div>
              {head}
              <ul className={styles.legend}>
                {slices.map((s) => (
                  <li key={s.tone} className={styles.legendRow} data-testid="infographic-slice" data-pct={s.pct}>
                    <span className={styles.legendDot} style={{ background: PIE_TONE_VARS[s.tone % PIE_TONE_VARS.length] }} />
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
              style={{ background: pieGradient(slices, PIE_TONE_VARS) }}
              data-testid="infographic-pie"
            />
          </div>
          {note}
        </figure>
      );
    }
    default:
      return frame(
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
        </div>,
      );
  }
}
