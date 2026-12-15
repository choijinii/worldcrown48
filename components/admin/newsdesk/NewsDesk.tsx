/**
 * NewsDesk — /admin/newsdesk 뉴스데스크 문서 편집기의 틀 (NEWS-4 PR 4b · 원장 D-137 · 캔버스 ④).
 *
 *   머리: News Desk · 이번 달 금액 · 오늘 자동 초안 n / 한도 · [TIOZ 편집 방침] · [외신 종합] · [/news 보기 ↗]
 *         [외신 종합] = 카테고리 + 주제와 방향 한 줄 + [초안 만들기](원장 D-153 · PressNowPanel)
 *   왼쪽: 초안 대기함(DraftQueue)      오른쪽: 문서 편집기(ArticleEditor)
 *
 * 옛 "초안 생성" 칸은 없다 — 초안은 서버가 템플릿을 입혀 만들고(하루 한도 · 넘치면 대기 줄), 사람은 대기함에서 골라
 * 지면 모양 그대로 마무리한다. 이 부품은 구독과 고르기만 한다 — 판단은 lib/news 의 시험된 함수에 있다.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getAutoDraftStatus,
  getPressUsage,
  subscribeAllArticles,
  subscribeArticleRevision,
  type ArticleRecord,
  type AutoDraftStatus,
  type PressUsage,
} from "@/lib/news/newsClient";
import { useT } from "@/lib/i18n/useT";
import { withTextRevision } from "@/lib/news/deskRevision";
import { loadCategories } from "@/lib/taxonomy/loadCategories";
import { needsLeaveConfirm } from "@/lib/news/deskUndo";
import { DraftQueue } from "./DraftQueue";
import { PressNowPanel, type PressNowCategory } from "./PressNowPanel";
import { ArticleEditor } from "./ArticleEditor";
import styles from "./newsdesk.module.css";

export function NewsDesk(): JSX.Element {
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  // NEWS-8 ① 후속 — 편집기에 저장하지 않은 고침이 있나(편집기가 알려 준다).
  const dirtyRef = useRef(false);
  const setDirty = useCallback((d: boolean) => {
    dirtyRef.current = d;
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<PressUsage | null>(null);
  const [auto, setAuto] = useState<AutoDraftStatus | null>(null);
  const [pressOpen, setPressOpen] = useState(false);
  const [categories, setCategories] = useState<PressNowCategory[]>([]);
  const { t } = useT();

  // [외신 종합] 카테고리 칸 — 카테고리 데이터 중 공개(live)된 것만 · 순서대로(서버도 live 만 받는다).
  useEffect(() => {
    let alive = true;
    void loadCategories()
      .then((cats) => {
        if (!alive) return;
        setCategories(cats.filter((c) => c.status === "live").sort((a, b) => a.order - b.order));
      })
      .catch((e) => console.error("[NewsDesk] loadCategories", e));
    return () => {
      alive = false;
    };
  }, []);

  // 이번 달 외신 금액 · 오늘 자동 초안 수 — 기사 목록이 바뀔 때(새 초안 · 다시 쓰기) 다시 읽는다.
  const articleCount = articles.length;
  useEffect(() => {
    let alive = true;
    void getPressUsage()
      .then((u) => alive && setUsage(u))
      .catch((e) => console.error("[NewsDesk] getPressUsage", e));
    void getAutoDraftStatus()
      .then((a) => alive && setAuto(a))
      .catch((e) => console.error("[NewsDesk] getAutoDraftStatus", e));
    return () => {
      alive = false;
    };
  }, [articleCount]);
  const limited = usage?.limited ?? false;

  useEffect(() => {
    return subscribeAllArticles(
      (list) => {
        setArticles(list);
        setError(null);
      },
      (e) => {
        // 원본 에러를 콘솔에 남겨 진단 가능하게 (permission-denied vs failed-precondition 등).
        console.error("[NewsDesk] 대기함 로드 실패:", e);
        setError("기사를 불러오지 못했어요. 운영자 권한/네트워크를 확인하세요.");
      },
    );
  }, []);

  const live = useMemo(() => articles.find((a) => a.slug === selectedSlug) ?? null, [articles, selectedSlug]);
  // NEWS-7 ③ — 발행된 기사는 고친 판(고친 글 · 그 글의 검사)을 지면 기사 위에 얹어 편집기에 보인다.
  const [revision, setRevision] = useState<{ slug: string; data: Record<string, unknown> | null } | null>(null);
  const liveSlug = live?.slug ?? null;
  const livePublished = live?.status === "published";
  useEffect(() => {
    setRevision(null);
    if (!liveSlug || !livePublished) return;
    return subscribeArticleRevision(
      liveSlug,
      (data) => setRevision({ slug: liveSlug, data }),
      (e) => console.warn("[NewsDesk] revision", e),
    );
  }, [liveSlug, livePublished]);
  const overlay = useMemo(
    () => (live ? withTextRevision(live, revision && revision.slug === live.slug ? revision.data : null) : null),
    [live, revision],
  );
  const selected = overlay?.record ?? null;

  // 대기함에서 다른 초안을 고를 때 — 고침이 있으면 브라우저 기본 확인 창(취소 = 머묾 · 고침 그대로).
  const pickFromQueue = (slug: string | null) => {
    if (needsLeaveConfirm(selectedSlug, slug, dirtyRef.current) && !window.confirm(t("newsdesk.leave.confirm"))) return;
    setSelectedSlug(slug);
  };

  return (
    <div className={styles.desk}>
      <header className={styles.head}>
        <div className={styles.headIn}>
          <div className={styles.headName}>
            <span className={styles.title}>News Desk</span>
            <span className={styles.sub}>승인제 뉴스 · 자동 발행 없음</span>
          </div>
          {usage ? (
            <span className={styles.pill}>
              이번 달{" "}
              <span className={styles.usage} data-testid="press-usage">
                ${usage.usd.toFixed(2)} / ${usage.limitUsd.toFixed(2)}
              </span>
            </span>
          ) : null}
          {auto ? (
            <span className={styles.pill} data-testid="auto-today" data-count={auto.count} data-max={auto.max}>
              {t("newsdesk.auto.today", { n: auto.count, max: auto.max })}
            </span>
          ) : null}
          <div className={styles.headLinks}>
            <a className={styles.headLink} href="/admin/newsdesk/policy" data-testid="desk-policy-link">
              {t("newsdesk.policy.title")}
            </a>
            <button
              type="button"
              className={styles.headLink}
              aria-expanded={pressOpen}
              onClick={() => setPressOpen((v) => !v)}
              data-testid="press-open"
            >
              {t("newsdesk.template.press")}
            </button>
            <a className={styles.headLink} href="/news" target="_blank" rel="noreferrer">
              /news 보기 ↗
            </a>
          </div>
          {pressOpen ? (
            <PressNowPanel
              categories={categories}
              limited={limited}
              onCreated={(slug) => {
                setPressOpen(false);
                setSelectedSlug(slug);
              }}
            />
          ) : null}
          {limited ? (
            <div className={styles.limitNote} role="status" data-testid="press-limit">
              {t("newsdesk.limitReached")}
            </div>
          ) : null}
        </div>
      </header>

      <div className={styles.layout}>
        <DraftQueue articles={articles} selectedSlug={selectedSlug} onSelect={pickFromQueue} />
        <main className={styles.main}>
          {error ? <div className={styles.empty}>{error}</div> : null}
          {selected ? (
            <ArticleEditor
              article={selected}
              textPending={overlay?.textPending ?? false}
              limited={limited}
              onSelect={setSelectedSlug}
              onDirtyChange={setDirty}
            />
          ) : (
            <div className={styles.panel}>
              <div className={styles.empty}>대기함에서 기사를 선택하세요.</div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
