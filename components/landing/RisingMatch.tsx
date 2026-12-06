"use client";

/**
 * 랜딩 페이지 1번 "떠오르는 매치" (LANDING-1 §4-5 · 결정 A).
 *
 * 매치가 네 겹(배경 · 엔트리 · 제목과 [참가하기] · VS)으로 뒤에서 떠올라 멈췄다가, 앞으로 빠르게 사라지며
 * 다음 매치가 들어온다. 한 매치 8초 · 네 매치 한 바퀴 32초. 움직임은 전부 CSS(RisingMatch.module.css) —
 * 여기는 겹을 놓고 [참가하기]를 잇는 일만 한다. 마우스를 올리면 멈춘다. 움직임 줄이기면 1번 매치 그대로.
 *
 * [참가하기](D-23 — 참가하기 / Pick Now / Elige ahora):
 *   pickMode "arena"  → 그 대회의 매치 무대 `/arena/{tournamentId}`
 *   pickMode "scroll" → 런칭 전 커튼 때문에 무대에 못 들어간다 — 페이지 아래 신청 박스로 부드럽게 스크롤
 * 휴대폰(좁은 화면): 장면(배경 · 엔트리 · VS)만 위에 잘라 넣고, 제목 → 폭 전체 [참가하기] → 작은 그림 4장을
 *   장면 아래로 내린다(클로드 디자인 시안 M-mobile · 대표 2026-12-06). 그래서 겹 3 은 장면 밖 `.info` 에 둔다.
 * 엔트리 이름은 화면에 쓰지 않는다(대표 2026-12-05). 익명 계정을 만들지 않는다(원장 D-41).
 */
import type { CSSProperties } from "react";
import { useT } from "@/lib/i18n/useT";
import { LANDING_MATCHES } from "@/lib/landing/matches";
import type { PickMode } from "@/lib/landing/phase";
import { backdropImagePos, entryImagePos, matchDelayS, thumbLeft } from "@/lib/landing/risingGeometry";
import type { LandingVariant } from "@/lib/landing/variant";
import { onPick, pickHref } from "./pick";
import s from "./RisingMatch.module.css";

const TOTAL = String(LANDING_MATCHES.length).padStart(2, "0");
const THUMB_ANIM = [s.t0, s.t1, s.t2, s.t3];
const no = (n: number) => String(n).padStart(2, "0");

interface Props {
  variant: LandingVariant;
  pickMode: PickMode;
  /** pickMode 가 "scroll" 일 때 내려갈 박스의 id. 박스가 없으면 null. */
  anchor: string | null;
}

export function RisingMatch({ variant, pickMode, anchor }: Props): JSX.Element {
  const { t, lang } = useT();

  const target = { variant, pickMode, anchor };

  return (
    <div className={s.fit}>
      <div className={s.frame} data-testid="landing-frame">
        {LANDING_MATCHES.map((m) => (
          <div
            key={`glow-${m.order}`}
            className={`${s.an} ${s.glow}${m.order === 1 ? ` ${s.glowFirst}` : ""}`}
            style={{ "--d": `${matchDelayS(m.order)}s`, "--glow": m.glow } as CSSProperties}
            aria-hidden="true"
          />
        ))}

        {/* 장면 — 배경 · 엔트리 · VS. 1440×800 고정 좌표를 통째로 줄인다. */}
        <div className={s.stage} data-testid="landing-stage">
          {LANDING_MATCHES.map((m) => {
            const bgA = backdropImagePos(m.geo.A);
            const bgB = backdropImagePos(m.geo.B);
            const fgA = entryImagePos(m.geo.A, "A");
            const fgB = entryImagePos(m.geo.B, "B");
            return (
              <div
                key={m.order}
                className={`${s.match}${m.order === 1 ? ` ${s.first}` : ""}`}
                style={{ "--d": `${matchDelayS(m.order)}s` } as CSSProperties}
                data-testid={`landing-match-${m.order}`}
                aria-hidden="true"
              >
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

      {/* 겹 3 — 제목 · [참가하기] · 작은 그림 4장.
          넓은 화면: 장면 위에 같은 1440×800 좌표로 겹친다. 좁은 화면(휴대폰): 장면 아래로 내려 폭 가득(시안 M-mobile). */}
      <div className={s.info}>
        {LANDING_MATCHES.map((m) => (
          <div
            key={m.order}
            className={`${s.match} ${s.infoMatch}${m.order === 1 ? ` ${s.first}` : ""}`}
            style={{ "--d": `${matchDelayS(m.order)}s` } as CSSProperties}
          >
            <p className={`${s.an} ${s.caption}`} data-testid={`landing-title-${m.order}`}>
              <span className={s.tag}>
                {no(m.order)} / {TOTAL}
              </span>
              <span className={s.title}>{m.title[lang]}</span>
            </p>
            <a
              className={`${s.an} ${s.pick}`}
              href={pickHref(target, m)}
              onClick={(e) => onPick(e, target, m)}
              data-testid={`landing-pick-${m.order}`}
            >
              {t("landing.pick")}
            </a>
            <div className={s.thumbs} aria-hidden="true" data-testid={`landing-thumbs-${m.order}`}>
              {LANDING_MATCHES.map((th, i) => (
                <span
                  key={th.order}
                  className={`${s.an} ${s.thumb} ${THUMB_ANIM[i]}${th.order === m.order ? ` ${s.thumbOn}` : ""}`}
                  style={{ "--x": `${thumbLeft(i)}px` } as CSSProperties}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={th.art.s} alt="" />
                  <span className={`${s.tag} ${s.thumbNo}`}>{no(th.order)}</span>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
