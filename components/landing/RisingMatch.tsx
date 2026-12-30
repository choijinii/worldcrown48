"use client";

/**
 * 랜딩 페이지 1번 "떠오르는 매치" (LANDING-1 §4-5 · 결정 A · 가볍게 고침 LANDING-PERF-1).
 *
 * 매치가 네 겹(배경 · 엔트리 · 제목과 [참가하기] · VS)으로 뒤에서 떠올라 멈췄다가, 앞으로 빠르게 사라지며
 * 다음 매치가 들어온다. 한 매치 8초 · 한 바퀴 = 매치 수 × 8초. 움직임 모양은 전부 CSS(RisingMatch.module.css).
 *
 * 가볍게(LANDING-PERF-1): 지금 매치 하나만 움직인다. 쉬는 매치는 장면에서 `display:none`, 글 묶음은
 * `visibility:hidden` + 애니메이션 없음(휴대폰에서 글 묶음 높이를 가장 긴 제목에 맞춰 두려고 자리는 남긴다).
 * 지금 매치의 8초 애니메이션이 끝나면(`animationend`) 다음 매치로 넘어간다 — 그래서 마우스를 올려 멈추면
 * (CSS `animation-play-state`) 넘어가는 시계도 같이 멈추고, 떼면 멈춘 자리에서 잇는다.
 * 서버가 그린 첫 화면에서 1번 매치가 이미 움직이는 상태라 자바스크립트가 붙기 전에도 떠오른다.
 * 빛은 두 장을 번갈아 쓴다 — 꺼지는 0.2초가 다음 매치와 겹치므로. 새 매치가 오면 그 장만 새로 그려 처음부터.
 * 장면이 화면 밖이거나 탭이 숨겨지면 멈추고(`data-paused`), 돌아오면 멈춘 자리에서 잇는다.
 * 다음 매치 그림은 미리 풀어 둔다(`img.decode()`) — 처음 들어오는 순간 그림 푸느라 끊기지 않게.
 * 지금 매치가 사라지기 1초쯤 전(6.2초 · 빈 신호 애니메이션 `.cue` 의 끝)부터 다음 매치를 `data-state="next"` 로
 * 미리 그려 둔다 — 들어오기 0% 자세에서 멈춘 채(겹 모두 opacity 0) · 눌리지 않고 · 키보드로 가지 않는다.
 * 차례가 오면 on 으로 바뀌며 움직임만 시작한다(들어오는 순간 겹을 새로 만들지 않는다 · 코티오 검사 ① 2026-12-14).
 * 제목 글자: 넓은 화면 24px(세 언어 모두 · 원장 D-158) · 휴대폰 21px.
 * 움직임 줄이기면 1번 매치 그대로(애니메이션이 없으니 넘어가지도 않는다).
 *
 * [참가하기](D-23 — 참가하기 / Pick Now / Elige ahora):
 *   pickMode "arena"  → 그 대회의 매치 무대 `/arena/{tournamentId}`
 *   pickMode "scroll" → 런칭 전 커튼 때문에 무대에 못 들어간다 — 페이지 아래 신청 박스로 부드럽게 스크롤
 * 넓은 화면의 [참가하기]는 아랫변을 작은 그림 줄 아랫변에 맞추고, 번호 · 제목은 그 위에 같은 간격으로 놓는다 —
 *   제목 줄이 늘면 위로 자란다. 다섯 매치 모두 같은 자리(대표 2026-12-30 · 원장 D-188).
 * 휴대폰(좁은 화면): 장면(배경 · 엔트리 · VS)만 위에 잘라 넣고, 제목 → 폭 전체 [참가하기] → 작은 그림 줄을
 *   장면 아래로 내린다(클로드 디자인 시안 M-mobile · 대표 2026-12-06). 그래서 겹 3 은 장면 밖 `.info` 에 둔다.
 * 엔트리 이름은 화면에 쓰지 않는다(대표 2026-12-05). 익명 계정을 만들지 않는다(원장 D-41).
 */
import { useEffect, useRef, useState, type AnimationEvent, type CSSProperties } from "react";
import { useT } from "@/lib/i18n/useT";
import { LANDING_MATCHES, type LandingMatch } from "@/lib/landing/matches";
import type { PickMode } from "@/lib/landing/phase";
import { backdropImagePos, captionBottom, entryImagePos, pickBottom, thumbLeft } from "@/lib/landing/risingGeometry";
import type { LandingVariant } from "@/lib/landing/variant";
import { onPick, pickHref } from "./pick";
import s from "./RisingMatch.module.css";

const THUMB_ANIM = [s.t0, s.t1, s.t2, s.t3, s.t4];
/** 번호 = 남은 목록 안의 자리(01 / N) — 마감 대회가 빠져도 번호가 이어진다(LANDING-DEADLINE-1). `order` 는 시험 id · 계측 값. */
const no = (n: number) => String(n).padStart(2, "0");

interface Props {
  variant: LandingVariant;
  pickMode: PickMode;
  /** pickMode 가 "scroll" 일 때 내려갈 박스의 id. 박스가 없으면 null. */
  anchor: string | null;
  /** 대표 매치(서버가 넘긴다 · 기본 = LANDING_MATCHES). */
  matches?: readonly LandingMatch[];
}

/** 빛 장 sheet(0 · 1)가 지금 보여 주는 매치 순번 — 순번 seq 의 빛은 seq % 2 장에 켜진다. 아직 없으면 -1. */
function glowSeq(sheet: 0 | 1, seq: number): number {
  const last = seq % 2 === sheet ? seq : seq - 1;
  return last >= 0 ? last : -1;
}

export function RisingMatch({ variant, pickMode, anchor, matches = LANDING_MATCHES }: Props): JSX.Element {
  const { t, lang } = useT();
  const fitRef = useRef<HTMLDivElement>(null);
  /** 몇 번째로 나온 매치인가(0 부터 계속 늘어난다). 지금 매치 = seq % 매치 수. */
  const [seq, setSeq] = useState(0);
  /** 지금 매치가 사라지기 1초쯤 전(6.2초)부터 true — 다음 매치를 안 보이는 채로 미리 그려 둔다. */
  const [prep, setPrep] = useState(false);
  const n = matches.length;
  const cur = seq % n;
  const next = (cur + 1) % n;
  /** 매치 i 의 상태 — on = 지금 · next = 미리 그려 둠(들어오기 0% 자세 · 안 보임 · 눌리지 않음) · off = 쉼. */
  const stateOf = (i: number) => (i === cur ? "on" : prep && i === next ? "next" : "off");
  const total = no(n);
  /**
   * 매치 겹의 key. 움직임(8초 · 1번만)은 상태가 off → on 으로 바뀔 때 다시 시작한다. 매치가 1개만 남으면
   * (LANDING-DEADLINE-1 — 나머지가 마감) 상태가 늘 on 이라 첫 장면 뒤에 사라진 채 멈춘다 → 차례마다 새로 그린다.
   */
  const keyOf = (m: LandingMatch) => (n === 1 ? `${m.order}-${seq}` : m.order);

  const target = { variant, pickMode, anchor };

  // 화면 밖 · 탭 숨김이면 멈춘다(리액트 다시 그리기 없이 속성만).
  useEffect(() => {
    const el = fitRef.current;
    if (!el) return;
    let inView = true;
    const apply = () => {
      if (!inView || document.hidden) el.dataset.paused = "true";
      else delete el.dataset.paused;
    };
    const io = new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      apply();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", apply);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", apply);
    };
  }, []);

  // 다음 매치 그림을 미리 풀어 둔다.
  useEffect(() => {
    const next = fitRef.current?.querySelector(`[data-testid="landing-match-${matches[(cur + 1) % n].order}"]`);
    next?.querySelectorAll("img").forEach((img) => {
      img.decode?.().catch(() => undefined);
    });
  }, [cur, n, matches]);

  function onMatchEnd(e: AnimationEvent<HTMLDivElement>) {
    // 미리 그리기 신호(6.2초) — 다음 매치를 준비 상태로.
    if ((e.target as HTMLElement).dataset?.cue !== undefined) {
      setPrep(true);
      return;
    }
    // 겹들의 애니메이션 끝도 올라온다 — 매치 겹 자신의 8초 애니메이션이 끝날 때만 넘어간다.
    if (e.target !== e.currentTarget) return;
    setPrep(false);
    setSeq((v) => v + 1);
  }

  return (
    <div className={s.fit} ref={fitRef} data-testid="landing-rising" data-seq={seq}>
      <div className={s.frame} data-testid="landing-frame">
        {([0, 1] as const).map((sheet) => {
          const gs = glowSeq(sheet, seq);
          const m = gs >= 0 ? matches[gs % n] : null;
          return (
            <div
              key={`glow-${sheet}-${gs}`}
              className={`${s.glow}${m ? ` ${s.an}` : ""}${gs === 0 ? ` ${s.glowFirst}` : ""}`}
              style={m ? ({ "--glow": m.glow } as CSSProperties) : { display: "none" }}
              data-testid={`landing-glow-${sheet}`}
              data-glow-seq={gs}
              aria-hidden="true"
            />
          );
        })}

        {/* 장면 — 배경 · 엔트리 · VS. 1440×800 고정 좌표를 통째로 줄인다. */}
        <div className={s.stage} data-testid="landing-stage">
          {matches.map((m, i) => {
            const bgA = backdropImagePos(m.geo.A);
            const bgB = backdropImagePos(m.geo.B);
            const fgA = entryImagePos(m.geo.A, "A");
            const fgB = entryImagePos(m.geo.B, "B");
            const on = i === cur;
            return (
              <div
                key={keyOf(m)}
                className={`${s.match}${i === 0 ? ` ${s.first}` : ""}${m.art.baked ? ` ${s.baked}` : ""}`}
                data-state={stateOf(i)}
                onAnimationEnd={on ? onMatchEnd : undefined}
                data-testid={`landing-match-${m.order}`}
                aria-hidden="true"
              >
                {on && <i className={`${s.an} ${s.cue}`} data-cue="" />}
                {/* 겹 1 — 배경(엔트리를 지우고 메운 그림) */}
                <div className={`${s.an} ${s.panel} ${s.bg}`}>
                  <div className={`${s.half} ${s.halfA}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className={s.img} src={m.art.bA} alt="" style={bgA} />
                  </div>
                  <div className={`${s.half} ${s.halfB}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className={s.img} src={m.art.bB} alt="" style={bgB} />
                  </div>
                  <div className={s.floor} />
                </div>

                {/* 겹 2 — 엔트리(오려 낸 그림). 틀 위로 올라온다. 이름은 쓰지 않는다. */}
                <div className={`${s.an} ${s.panel} ${s.fg}`}>
                  <div className={`${s.entry} ${s.entryA}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className={s.img} src={m.art.fA} alt="" style={fgA} />
                  </div>
                  <div className={`${s.entry} ${s.entryB}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className={s.img} src={m.art.fB} alt="" style={fgB} />
                  </div>
                </div>

                {/* 겹 4 — VS */}
                <span className={`${s.an} ${s.vs}`} data-testid={`landing-vs-${m.order}`}>
                  VS
                </span>
              </div>
            );
          })}

          <div className={s.beam} aria-hidden="true" />
        </div>
      </div>

      {/* 겹 3 — 제목 · [참가하기] · 작은 그림 줄.
          넓은 화면: 장면 위에 같은 1440×800 좌표로 겹친다. 좁은 화면(휴대폰): 장면 아래로 내려 폭 가득(시안 M-mobile). */}
      <div className={s.info} style={{ "--pick-bottom": `${pickBottom()}px`, "--caption-bottom": `${captionBottom()}px` } as CSSProperties}>
        {matches.map((m, i) => (
          <div
            key={keyOf(m)}
            className={`${s.match} ${s.infoMatch}${i === 0 ? ` ${s.first}` : ""}`}
            data-state={stateOf(i)}
            data-testid={`landing-info-${m.order}`}
          >
            <p className={`${s.an} ${s.caption}`} data-testid={`landing-title-${m.order}`}>
              <span className={s.tag}>
                {no(i + 1)} / {total}
              </span>
              <span className={s.title}>{m.title[lang]}</span>
            </p>
            <a
              className={`${s.an} ${s.pick}`}
              href={pickHref(target, m)}
              tabIndex={i === cur ? undefined : -1}
              onClick={(e) => onPick(e, target, m)}
              data-testid={`landing-pick-${m.order}`}
            >
              {t("landing.pick")}
            </a>
            <div className={s.thumbs} aria-hidden="true" data-testid={`landing-thumbs-${m.order}`}>
              {matches.map((th, k) => (
                <span
                  key={th.order}
                  className={`${s.an} ${s.thumb} ${THUMB_ANIM[k]}${th.order === m.order ? ` ${s.thumbOn}` : ""}`}
                  style={{ "--x": `${thumbLeft(k, n)}px` } as CSSProperties}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={th.art.s} alt="" />
                  <span className={`${s.tag} ${s.thumbNo}`}>{no(k + 1)}</span>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
