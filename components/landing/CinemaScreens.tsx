"use client";

/**
 * 랜딩 페이지 2번 "영화관 스크린" (LANDING-1 §4-6 · 결정 A · PR B).
 *
 * 휘어진 스크린(대표 매치 수 × 2장 — 매치마다 두 번)이 천천히 흐른다. 마우스가 가운데 ±10% 에 있으면 멈추고,
 * 바깥으로 갈수록 빨라져 멈추지 않고 한 바퀴 돈다. 마우스를 떼면 다시 천천히 흐른다.
 * 휴대폰은 손가락으로 끌면 그만큼 돌아간다. 자리 계산 = lib/landing/cinemaGeometry.ts(시안 값).
 *
 * 흐름 값은 리액트 state 가 아니라 ref + style 직접 갱신 — 프레임마다 다시 그리지 않는다.
 * 프레임 반복(rAF)은 실제로 움직일 때만 돈다(LANDING-PERF-1 · 추가 지시 1 B-1): 빠르기가 0 으로 내려앉으면
 * (커서 가운데 · 움직임 줄이기 · 키보드 초점) 멈추고, 장면이 화면 밖이거나 탭이 숨겨지면 멈춘다.
 * 다시 움직일 일(커서 이동 · 커서 나감 · 초점 풀림 · 화면 안으로 돌아옴)이 생기면 다시 건다. 천천히 흐름은 그대로.
 * 움직임 줄이기면 스스로 흐르지 않고 마우스를 따라 돌지도 않는다(끌기 · 키보드로는 돌릴 수 있다).
 * 스크린을 누르면 1번 장면의 [참가하기]와 같다(components/landing/pick.ts).
 * 엔트리 이름은 화면에 쓰지 않는다(대표 2026-12-05). 익명 계정을 만들지 않는다(원장 D-41).
 */
import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { useT } from "@/lib/i18n/useT";
import {
  CINEMA,
  dragOffsetDelta,
  flowNeedsFrames,
  screenCount,
  screenPose,
  settleSpeed,
  screenTransform,
  speedFromPointer,
  type ScreenPose,
} from "@/lib/landing/cinemaGeometry";
import { LANDING_MATCHES, type LandingMatch } from "@/lib/landing/matches";
import { onPick, pickHref, type PickTarget } from "./pick";
import s from "./CinemaScreens.module.css";

/** 이만큼(px) 넘게 끌었으면 손을 뗄 때 스크린이 눌린 것으로 치지 않는다. */
const DRAG_CLICK_GUARD_PX = 8;

function poseStyle(p: ScreenPose) {
  return {
    transform: screenTransform(p),
    opacity: p.opacity.toFixed(2),
    zIndex: String(p.zIndex),
    filter: `brightness(${p.brightness.toFixed(2)})`,
    visibility: p.opacity > 0 ? "visible" : "hidden",
  } as const;
}

interface Props extends PickTarget {
  /** 대표 매치(서버가 넘긴다 · 기본 = LANDING_MATCHES). */
  matches?: readonly LandingMatch[];
}

export function CinemaScreens({ matches = LANDING_MATCHES, ...target }: Props): JSX.Element {
  const { t, lang } = useT();
  const count = screenCount(matches.length);
  const screens = Array.from({ length: count }, (_, i) => ({ i, match: matches[i % matches.length] }));
  const rootRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const screenRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  /** o = 흐름 값(칸) · v = 목표 빠르기 · cur = 지금 빠르기 · calm = 움직임 줄이기. */
  const flow = useRef({ o: 0, v: 0, cur: 0, calm: false, focused: false });
  const drag = useRef<{ id: number; x: number; moved: number } | null>(null);
  const suppressClick = useRef(false);
  /** 프레임 반복 — 돌고 있으면 rAF 번호, 아니면 0. 장면이 보이는가. */
  const loop = useRef({ raf: 0, last: 0, visible: true });

  function paint() {
    const { o } = flow.current;
    for (let i = 0; i < count; i++) {
      const el = screenRefs.current[i];
      if (el) Object.assign(el.style, poseStyle(screenPose(i, o, count)));
    }
    if (rootRef.current) rootRef.current.dataset.offset = o.toFixed(3);
  }

  function needsFrames() {
    const f = flow.current;
    return flowNeedsFrames({ cur: f.cur, target: f.v, dragging: drag.current !== null, visible: loop.current.visible });
  }

  function tick(now: number) {
    const L = loop.current;
    const f = flow.current;
    const dt = Math.min(0.05, (now - L.last) / 1000);
    L.last = now;
    f.cur = settleSpeed(f.cur, f.v, dt);
    if (f.cur !== 0) {
      f.o += f.cur * dt;
      paint();
    }
    L.raf = needsFrames() ? requestAnimationFrame(tick) : 0;
    if (rootRef.current) rootRef.current.dataset.looping = L.raf ? "true" : "false";
  }

  /** 반복이 필요하면(그리고 안 돌고 있으면) 건다. */
  function wake() {
    const L = loop.current;
    if (L.raf || !needsFrames()) return;
    L.last = performance.now();
    L.raf = requestAnimationFrame(tick);
    if (rootRef.current) rootRef.current.dataset.looping = "true";
  }

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const f = flow.current;
    const L = loop.current;
    f.calm = calm;
    f.v = f.cur = calm ? 0 : CINEMA.idleSpeed;
    const root = rootRef.current;
    if (root) {
      root.dataset.ready = "true";
      root.dataset.looping = "false";
    }
    const setVisible = (v: boolean) => {
      L.visible = v && !document.hidden;
      if (L.visible) wake();
    };
    let inView = true;
    const io = new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      setVisible(inView);
    });
    if (root) io.observe(root);
    const onVis = () => setVisible(inView);
    document.addEventListener("visibilitychange", onVis);
    wake();
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      cancelAnimationFrame(L.raf);
      L.raf = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const idle = () => (flow.current.calm || flow.current.focused ? 0 : CINEMA.idleSpeed);
  const usesDrag = (e: PointerEvent) => e.pointerType !== "mouse" || flow.current.calm;

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const f = flow.current;
    const d = drag.current;
    if (d && d.id === e.pointerId) {
      const dx = e.clientX - d.x;
      d.x = e.clientX;
      d.moved += Math.abs(dx);
      const scale = (sceneRef.current?.getBoundingClientRect().width ?? 0) / (sceneRef.current?.offsetWidth || 1);
      f.o += dragOffsetDelta(dx, scale || 1);
      paint();
      return;
    }
    if (usesDrag(e)) return;
    const r = e.currentTarget.getBoundingClientRect();
    f.v = speedFromPointer((e.clientX - r.left) / r.width - 0.5);
    wake();
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    suppressClick.current = false;
    if (!usesDrag(e)) return;
    drag.current = { id: e.pointerId, x: e.clientX, moved: 0 };
    flow.current.cur = 0;
  }

  function endDrag(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    suppressClick.current = d.moved > DRAG_CLICK_GUARD_PX;
    drag.current = null;
    flow.current.v = idle();
    wake();
  }

  function onPointerLeave(e: PointerEvent<HTMLDivElement>) {
    endDrag(e);
    if (e.pointerType === "mouse") flow.current.v = idle();
    wake();
  }

  function onClickCapture(e: MouseEvent<HTMLDivElement>) {
    if (!suppressClick.current) return;
    suppressClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  }

  /** 키보드로 옮겨 온 스크린을 한가운데로 — 가려진 스크린까지 차례로 닿게 한다. */
  function onFocus(i: number) {
    // 마우스 · 손가락으로 누를 때도 초점이 온다 — 그때 스크린을 옮기면 누름이 빗나간다. 키보드 초점만 따른다.
    if (!screenRefs.current[i]?.matches(":focus-visible")) return;
    const f = flow.current;
    f.focused = true;
    f.v = f.cur = 0;
    f.o += screenPose(i, f.o, count).u;
    paint();
  }

  function onBlur() {
    flow.current.focused = false;
    flow.current.v = idle();
    wake();
  }

  return (
    <div className={s.fit} ref={rootRef} data-testid="landing-cinema" data-offset="0.000">
      <div
        className={s.theater}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={onPointerLeave}
        onClickCapture={onClickCapture}
      >
        <p className={s.head} data-testid="landing-cinema-head">
          <span className={s.tag}>NOW SHOWING</span>
          <span className={s.headline}>{t("landing.cinema.head")}</span>
        </p>
        <div className={s.sceneBox}>
          <div className={s.scene} ref={sceneRef}>
            {screens.map(({ i, match }) => (
              <a
                key={i}
                ref={(el) => {
                  screenRefs.current[i] = el;
                }}
                className={s.screen}
                href={pickHref(target, match)}
                style={poseStyle(screenPose(i, 0, count))}
                draggable={false}
                onClick={(e) => onPick(e, target, match)}
                onFocus={() => onFocus(i)}
                onBlur={onBlur}
                data-testid={`landing-screen-${i}`}
                data-order={match.order}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={s.art} src={match.art.s} alt="" draggable={false} />
                <span className={s.shade} aria-hidden="true" />
                <span className={s.vs} aria-hidden="true">
                  VS
                </span>
                <span className={s.caption}>
                  <span className={s.title} data-testid={`landing-screen-title-${i}`}>
                    {match.title[lang]}
                  </span>
                  <span className={s.pick}>{t("landing.pick")} →</span>
                </span>
              </a>
            ))}
          </div>
        </div>
        <div className={s.seats} aria-hidden="true" />
      </div>
    </div>
  );
}
