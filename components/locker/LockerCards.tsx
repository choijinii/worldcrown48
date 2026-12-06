"use client";

/**
 * LockerCards — 라커룸 "내 크라운 카드" 줄 · 크게 보는 창 · [공유하기] (LOCKER-1 PR C · 지시서 §4-8 · 시안 2a 카드 줄 · view 창).
 *
 *   줄: 1·2칸 폭 · 최근 것부터 · 한 화면 5장(휴대폰은 168px 칸) · ‹ › · 끝에 닿으면 다음 24장.
 *       그림 = 시안대로 세로 9:16 스토리형(story · 대표 눈검사 2026-12-04 — 4:5 는 지시서의 잘못) —
 *       화면에 들어온 카드만 브라우저가 그린다(서버 PNG 는 1200×630 뿐). 아래 줄 오른쪽 금색 "No. 26N-0000002" = 서버가 매긴 일련번호(CARD-NO-1 · 없으면 비움).
 *   창: 어두운 덮개 · "3 / 12" · 닫기 · ‹ › · 큰 카드 · 카테고리/날짜 · 금색 [공유하기] → 같은 창 안에서 지금 공유 흐름(ShareMenu · 사이트 다른 곳처럼 스토리가 먼저).
 *   빈 상태: "아직 크라운 카드가 없어요. …" + [참가하기] → The Pitch.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import type { Lang } from "@/lib/cookieConsent";
import { useEscapeClose } from "@/lib/ui/dismiss";
import { loadCategories } from "@/lib/taxonomy/loadCategories";
import type { CrownData } from "@/lib/crown/formats";
import { crownBlob, loadCrownImage } from "@/components/crown/CrownCanvasPreview";
import { ShareMenu } from "@/components/crown/ShareMenu";
import { LOCKER_CARD_FORMAT, cardCountKey, formatCardDate, lockerCardData, type LockerCard } from "@/lib/locker/lockerCards";
import {
  countMyCards,
  loadChampion,
  loadMyCards,
  loadTournamentCampaign,
  type CardCursor,
} from "@/lib/locker/lockerCardsClient";
import styles from "./lockerCards.module.css";

type CatNames = Record<string, Record<Lang, string>>;

function waitImage(img: HTMLImageElement | null): Promise<void> {
  if (!img || img.complete) return Promise.resolve();
  return new Promise((resolve) => {
    img.addEventListener("load", () => resolve(), { once: true });
    img.addEventListener("error", () => resolve(), { once: true });
  });
}

/** 카드 한 장의 그림(9:16 PNG 주소) · 이름 — 카드 id + 언어마다 한 번만 굽는다(줄과 창이 같이 쓴다). */
const baked = new Map<string, Promise<{ url: string | null; data: CrownData }>>();
function bake(card: LockerCard, lang: Lang): Promise<{ url: string | null; data: CrownData }> {
  const key = `${card.id}|${lang}`;
  let p = baked.get(key);
  if (!p) {
    p = (async () => {
      const champ = await loadChampion(card.championContestantId);
      const data = lockerCardData(card, champ, null, lang);
      const crown = loadCrownImage();
      await waitImage(crown);
      const blob = await crownBlob(LOCKER_CARD_FORMAT, data, crown).catch(() => null);
      return { url: blob ? URL.createObjectURL(blob) : null, data };
    })();
    baked.set(key, p);
  }
  return p;
}

function useBaked(card: LockerCard, lang: Lang, visible: boolean) {
  const [v, setV] = useState<{ url: string | null; data: CrownData } | null>(null);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    void bake(card, lang).then((r) => alive && setV(r));
    return () => {
      alive = false;
    };
  }, [card, lang, visible]);
  return v;
}

function catLabel(id: string | null, names: CatNames, lang: Lang): string {
  if (!id) return "";
  return names[id]?.[lang] || id;
}

export function LockerCards({ uid }: { uid: string }): JSX.Element {
  const { t, lang } = useT();
  const [cards, setCards] = useState<LockerCard[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [names, setNames] = useState<CatNames>({});
  const [open, setOpen] = useState<number | null>(null);
  const cursor = useRef<CardCursor>(null);
  const done = useRef(false);
  const busy = useRef(false);
  const scroller = useRef<HTMLUListElement>(null);

  const loadMore = useCallback(async () => {
    if (busy.current || done.current) return;
    busy.current = true;
    try {
      const r = await loadMyCards(uid, cursor.current);
      cursor.current = r.cursor;
      done.current = r.done;
      setCards((prev) => [...prev, ...r.cards.filter((c) => !prev.some((p) => p.id === c.id))]);
      setState("ready");
    } catch {
      setState((s) => (s === "loading" ? "failed" : s));
    } finally {
      busy.current = false;
    }
  }, [uid]);

  useEffect(() => {
    cursor.current = null;
    done.current = false;
    setCards([]);
    setState("loading");
    void loadMore();
    let alive = true;
    void countMyCards(uid).then((n) => alive && setTotal(n));
    void loadCategories()
      .then((all) => {
        if (!alive) return;
        const m: CatNames = {};
        for (const c of all) m[c.id] = c.name;
        setNames(m);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [uid, loadMore]);

  const n = total ?? cards.length;

  const onScroll = () => {
    const el = scroller.current;
    if (el && el.scrollLeft + el.clientWidth >= el.scrollWidth - el.clientWidth / 2) void loadMore();
  };
  const page = (dir: 1 | -1) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth, behavior: "smooth" });
  };

  return (
    <section className={styles.box} data-testid="locker-cards">
      <div className={styles.head}>
        <h2 className={styles.title}>{t("locker.cards.title")}</h2>
        {state === "ready" ? (
          <span className={styles.count} data-testid="locker-cards-count">
            {t(cardCountKey(n), { n })}
          </span>
        ) : null}
      </div>
      {state === "ready" && cards.length > 0 ? (
        <div className={styles.rail}>
          <button type="button" className={`${styles.arrow} ${styles.prev}`} aria-label={t("locker.cards.prev")} onClick={() => page(-1)} data-testid="locker-cards-prev">
            <Chevron dir="left" />
          </button>
          <ul className={styles.scroller} ref={scroller} onScroll={onScroll} data-testid="locker-cards-rail">
            {cards.map((c, i) => (
              <li key={c.id} className={styles.item}>
                <CardThumb card={c} lang={lang as Lang} cat={catLabel(c.category, names, lang as Lang)} onOpen={() => setOpen(i)} />
              </li>
            ))}
          </ul>
          <button type="button" className={`${styles.arrow} ${styles.next}`} aria-label={t("locker.cards.next")} onClick={() => page(1)} data-testid="locker-cards-next">
            <Chevron dir="right" />
          </button>
        </div>
      ) : null}
      {state === "ready" && cards.length === 0 ? (
        <div className={styles.empty} data-testid="locker-cards-empty">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/wc48-crown-circle-outline.svg" alt="" className={styles.emptyIcon} />
          <p className={styles.emptyText}>{t("locker.cards.empty")}</p>
          <Link href="/pitch" className={styles.gold} data-testid="locker-cards-cta">
            {t("pitch.card.cta")}
          </Link>
        </div>
      ) : null}
      {open !== null && cards[open] ? (
        <CardDialog
          cards={cards}
          index={open}
          total={n}
          names={names}
          onIndex={(i) => {
            setOpen(i);
            if (i >= cards.length - 2) void loadMore();
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </section>
  );
}

function CardThumb({ card, lang, cat, onOpen }: { card: LockerCard; lang: Lang; cat: string; onOpen: () => void }): JSX.Element {
  const { t } = useT();
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        setVisible(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);
  const v = useBaked(card, lang, visible);
  const alt = v ? t("locker.cards.alt", { name: v.data.displayName ?? v.data.name }) : "";
  return (
    <button ref={ref} type="button" className={styles.card} onClick={onOpen} data-testid="locker-card" data-card-id={card.id} aria-label={alt || undefined}>
      {v?.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={v.url} alt={alt} className={styles.cardImg} data-testid="locker-card-img" />
      ) : null}
      {cat ? <span className={styles.chip}>{cat}</span> : null}
      <span className={styles.foot}>
        <span>{formatCardDate(card.createdAtMs)}</span>
        {card.serialLabel ? (
          <span className={styles.serial} data-testid="locker-card-serial">
            {card.serialLabel}
          </span>
        ) : null}
      </span>
    </button>
  );
}

function CardDialog({
  cards,
  index,
  total,
  names,
  onIndex,
  onClose,
}: {
  cards: LockerCard[];
  index: number;
  total: number;
  names: CatNames;
  onIndex: (i: number) => void;
  onClose: () => void;
}): JSX.Element {
  const { t, lang } = useT();
  const card = cards[index];
  const v = useBaked(card, lang as Lang, true);
  const [share, setShare] = useState<CrownData | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEscapeClose(onClose);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  useEffect(() => setShare(null), [index]);

  const openShare = async () => {
    const [champ, tour] = await Promise.all([loadChampion(card.championContestantId), loadTournamentCampaign(card.tournamentId)]);
    setShare(lockerCardData(card, champ, tour, lang as Lang));
  };

  const alt = v ? t("locker.cards.alt", { name: v.data.displayName ?? v.data.name }) : "";
  const hasPrev = index > 0;
  const hasNext = index < cards.length - 1;
  const cat = catLabel(card.category, names, lang as Lang);

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={alt || t("locker.cards.title")}
        onClick={(e) => e.stopPropagation()}
        data-testid="locker-card-view"
      >
        <div className={styles.dlgTop}>
          <span className={styles.pos} data-testid="locker-card-pos">
            {index + 1} / {Math.max(total, cards.length)}
          </span>
          <button ref={closeRef} type="button" className={styles.close} aria-label={t("locker.close")} onClick={onClose} data-testid="locker-card-close">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        {share ? (
          <div className={styles.sharePanel} data-testid="locker-card-share">
            <ShareMenu
              data={share}
              onBack={() => setShare(null)}
              tournamentId={card.tournamentId}
              canSave
              category={card.category ?? undefined}
              standalone
            />
          </div>
        ) : (
          <>
            <div className={styles.stage}>
              <button type="button" className={styles.dlgArrow} aria-label={t("locker.cards.prev")} disabled={!hasPrev} onClick={() => onIndex(index - 1)} data-testid="locker-card-prev">
                <Chevron dir="left" />
              </button>
              <div className={styles.big}>
                {v?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.url} alt={alt} className={styles.bigImg} data-testid="locker-card-big" />
                ) : null}
              </div>
              <button type="button" className={styles.dlgArrow} aria-label={t("locker.cards.next")} disabled={!hasNext} onClick={() => onIndex(index + 1)} data-testid="locker-card-next">
                <Chevron dir="right" />
              </button>
            </div>
            <div className={styles.meta}>
              {cat ? <span className={styles.metaChip}>{cat}</span> : null}
              <span>{formatCardDate(card.createdAtMs)}</span>
              {card.serialLabel ? (
                <span className={styles.metaSerial} data-testid="locker-card-view-serial">
                  {card.serialLabel}
                </span>
              ) : null}
            </div>
            <button type="button" className={styles.shareBtn} onClick={() => void openShare()} data-testid="locker-card-share-open">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
              </svg>
              {t("locker.cards.share")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === "left" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}
