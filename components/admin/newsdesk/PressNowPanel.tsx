/**
 * PressNowPanel — 뉴스데스크 머리의 [외신 종합] 칸 (원장 D-153 · 외신 결정 F 일부 바뀜).
 *
 *   카테고리(카테고리 데이터 · 공개된 것만) + 주제와 방향 한 줄(비워도 됨 · 200자) + [초안 만들기]
 *   → generatePressNow { categoryId, topic? } → 새 초안이 대기함에 들어오면 그 초안을 연다.
 *
 * 새 문구 없음 — "카테고리"(lab.category.label) · "주제와 방향" · "초안 만들기"(PRESS-1 추가지시 2 승인 문구) ·
 * 결과 안내는 기존 문구(이번 달 한도 · 초안 생성 실패). 검색 6번 · 한 달 한도 · 매치 · 승패 금지는 서버가 지킨다.
 */
"use client";

import { useId, useState } from "react";
import { generatePressNow } from "@/lib/news/newsClient";
import { PRESS_TOPIC_MAX } from "@/lib/news/articleDoc";
import { useT } from "@/lib/i18n/useT";
import { showToast } from "@/lib/toast";
import styles from "./newsdesk.module.css";

export interface PressNowCategory {
  id: string;
  name: { ko?: string; en?: string; es?: string };
}

/** 분야 글자 = 홈 분야 탭 · 기사 머리 줄과 같은 글자(영어 이름 대문자 — 예 K-POP). */
const areaName = (c: PressNowCategory) => (c.name.en || c.id).toUpperCase();

export function PressNowPanel({
  categories,
  limited,
  onCreated,
}: {
  categories: readonly PressNowCategory[];
  /** 이번 달 외신 한도에 닿았는가 — [초안 만들기]를 끈다. */
  limited: boolean;
  onCreated: (slug: string) => void;
}): JSX.Element {
  const { t } = useT();
  const id = useId();
  const [picked, setPicked] = useState("");
  const categoryId = picked || categories[0]?.id || "";
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleCreate(): Promise<void> {
    if (!categoryId) return;
    setBusy(true);
    try {
      const r = await generatePressNow(categoryId, topic);
      if (r.outcome === "created" && r.slug) {
        setTopic("");
        onCreated(r.slug);
      } else if (r.outcome === "limit") {
        showToast(t("newsdesk.limitReached"));
      } else {
        showToast(t("newsdesk.error.generateFailed"));
      }
    } catch (e) {
      console.error("[PressNowPanel] generatePressNow", e);
      showToast(t("newsdesk.error.generateFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.pressNow} data-testid="press-now">
      <label className={styles.pressField}>
        <span className={styles.pressLabel} id={`${id}-cat`} data-testid="press-category-label">
          {t("lab.category.label")}
        </span>
        <select
          className={styles.pressSelect}
          aria-labelledby={`${id}-cat`}
          value={categoryId}
          onChange={(e) => setPicked(e.target.value)}
          disabled={busy}
          data-testid="press-category"
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {areaName(c)}
            </option>
          ))}
        </select>
      </label>
      <label className={`${styles.pressField} ${styles.pressTopicField}`}>
        <span className={styles.pressLabel} id={`${id}-topic`} data-testid="press-topic-label">
          {t("newsdesk.press.topic")}
        </span>
        <input
          type="text"
          className={styles.pressInput}
          aria-labelledby={`${id}-topic`}
          value={topic}
          maxLength={PRESS_TOPIC_MAX}
          onChange={(e) => setTopic(e.target.value)}
          disabled={busy}
          data-testid="press-topic"
        />
      </label>
      <button
        type="button"
        className={styles.btnPrimary}
        onClick={() => void handleCreate()}
        disabled={busy || limited || !categoryId}
        data-testid="press-create"
      >
        {t("newsdesk.press.create")}
      </button>
    </div>
  );
}
