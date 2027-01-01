/**
 * NewsPolicyEditor — TIOZ 편집 방침 화면(PRESS-1 PR 2-2 · 추가지시1 결정 K · 원장 D-104 4층).
 *
 * 따로 떼어 둔 부품 — PR 4 에서 설정창으로 그대로 옮긴다. 판단은 서버(saveNewsPolicy · newsPolicyCore):
 * 30줄 · 200자 · 이유 필수 · 종류 이름을 서버가 거절하고, 화면은 거절 이유(details.code)를 기존 알림으로 보인다.
 *
 * 줄마다 규칙 · 이유 · 쓸 기사 종류(외신 · 개막 · 결과 · 주간 — 비우면 전체) · 더한 날짜(서버가 붙임) · − (규칙 빼기).
 * 이 화면이 모르는 칸(NEWS-3 결정 S 의 group · enabled · 승인 문구가 아직 없는 종류)은 손대지 않고 그대로 돌려보낸다.
 */
"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import type { MessageKey } from "@/lib/i18n/messages";
import { showToast } from "@/lib/toast";
import { getCrownLockStatus, getNewsPolicy, saveNewsPolicy, type CrownLockStatus, type NewsPolicyLine } from "@/lib/news/newsClient";
import { errorToastText, togglePolicyKind } from "@/lib/news/deskState";
import styles from "./newsdesk.module.css";

export const POLICY_MAX_LINES = 30;
/** 승인 문구가 있는 종류만 고르게 한다(거름 단추와 같은 낱말). */
const KIND_CHOICES = ["press", "open", "result", "weekly"] as const;

export function NewsPolicyEditor(): JSX.Element {
  const { t, lang } = useT();
  const [lines, setLines] = useState<NewsPolicyLine[] | null>(null);
  const [busy, setBusy] = useState(false);
  /** NEWS-15 — 크라운 카드 언급 잠금(보기만). 못 불러오면 줄을 그리지 않는다. */
  const [crown, setCrown] = useState<CrownLockStatus | null>(null);

  useEffect(() => {
    let alive = true;
    void getNewsPolicy()
      .then((r) => alive && setLines(r.lines))
      .catch((e) => {
        // 못 불러오면 null 그대로 — [규칙 더하기] · [저장]이 꺼져 있어 빈 목록으로 있던 줄을 덮어쓰지 못한다.
        console.error("[NewsPolicyEditor] load", e);
        showToast(errorToastText(e));
      });
    void getCrownLockStatus()
      .then((c) => alive && setCrown(c ?? null))
      .catch((e) => console.error("[NewsPolicyEditor] crown lock", e));
    return () => {
      alive = false;
    };
  }, []);

  /** 천 단위 구분 — 스페인어는 점(1.204), 한국어 · 영어는 쉼표. */
  const num = (v: number) => String(v).replace(/\B(?=(\d{3})+$)/g, lang === "es" ? "." : ",");
  const list = lines ?? [];
  const set = (i: number, patch: Partial<NewsPolicyLine>) =>
    setLines((ls) => (ls ?? []).map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function save(): Promise<void> {
    setBusy(true);
    try {
      setLines(await saveNewsPolicy(list));
      showToast("저장되었습니다.");
    } catch (e) {
      console.error("[NewsPolicyEditor] save", e);
      showToast(errorToastText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.panel} data-testid="news-policy">
      <div className={styles.panelLabel}>{t("newsdesk.policy.title")}</div>
      <div className={styles.usage} data-testid="policy-count">
        {t("newsdesk.policy.count", { n: list.length })}
      </div>
      {crown ? (
        <div className={styles.usage} data-testid="crown-lock">
          {crown.locked || crown.unlockedAt === null
            ? t("newsdesk.crownLock.locked", { n: num(crown.fans), m: num(crown.tournaments) })
            : t("newsdesk.crownLock.unlocked", { date: new Date(crown.unlockedAt + 9 * 3_600_000).toISOString().slice(0, 10) })}
        </div>
      ) : null}

      {list.map((line, i) => (
        <div key={i} className={styles.policyRow} data-testid="policy-row">
          <button
            type="button"
            className={`${styles.iconBtn} ${styles.queueX}`}
            aria-label={t("newsdesk.policy.remove")}
            title={t("newsdesk.policy.remove")}
            onClick={() => setLines((ls) => (ls ?? []).filter((_, j) => j !== i))}
            data-testid="policy-remove"
          >
            −
          </button>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>{t("newsdesk.policy.rule")}</label>
            <textarea
              className={styles.textarea}
              value={line.text}
              onChange={(e) => set(i, { text: e.target.value })}
              data-testid="policy-text"
            />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>{t("newsdesk.policy.reason")}</label>
            <input
              className={styles.input}
              value={line.reason}
              onChange={(e) => set(i, { reason: e.target.value })}
              data-testid="policy-reason"
            />
          </div>
          <div className={styles.field}>
            <div className={styles.fieldLabel}>{t("newsdesk.policy.kinds")}</div>
            <div className={styles.policyKinds}>
              {KIND_CHOICES.map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={(line.kinds ?? []).includes(k)}
                    onChange={() => setLines((ls) => (ls ?? []).map((l, j) => (j === i ? togglePolicyKind(l, k) : l)))}
                    data-testid={`policy-kind-${k}`}
                  />{" "}
                  {t(`newsdesk.filter.${k}` as MessageKey)}
                </label>
              ))}
            </div>
          </div>
          {line.addedAt ? <div className={styles.hint}>{line.addedAt}</div> : null}
        </div>
      ))}

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.btn}
          onClick={() => setLines((ls) => [...(ls ?? []), { text: "", reason: "" }])}
          disabled={lines === null || list.length >= POLICY_MAX_LINES}
          data-testid="policy-add"
        >
          {t("newsdesk.policy.add")}
        </button>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnPrimary}`}
          onClick={() => void save()}
          disabled={busy || lines === null}
          data-testid="policy-save"
        >
          {t("newsdesk.save")}
        </button>
      </div>
    </div>
  );
}
