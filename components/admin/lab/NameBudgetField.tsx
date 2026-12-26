"use client";
/**
 * NameBudgetField — The Lab 첫 화면 맨 아래 작은 칸 "이름 검색비 한 달 한도(달러)" (ENTRY-NAME 화면 PR A · 원장 D-170 · 승인 문구 8).
 * 저장은 서버 콜러블(관리자만 · 1~1000달러). 저장하지 못하면 칸을 원래 값으로 되돌린다.
 */
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import { saveNameLookupSettings, type NameLookupSettings } from "@/lib/lab/nameLookupSettings";
import { lab } from "./theme";

export function NameBudgetField({
  settings,
  onSaved,
}: {
  settings: NameLookupSettings | null;
  onSaved: (next: NameLookupSettings) => void;
}) {
  const { t } = useT();
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (settings) setValue(String(settings.monthlyBudgetUsd));
  }, [settings]);
  if (!settings) return null;
  const n = Number(value);
  const changed = value.trim() !== "" && Number.isFinite(n) && n !== settings.monthlyBudgetUsd;
  const valid = Number.isFinite(n) && n >= 1 && n <= 1000;

  async function save() {
    if (!changed || !valid || saving) return;
    setSaving(true);
    try {
      onSaved(await saveNameLookupSettings(n));
    } catch {
      setValue(String(settings!.monthlyBudgetUsd));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section data-testid="name-budget-field" style={{ marginTop: 32, display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: lab.textSub }}>
      <label htmlFor="name-budget-input">{t("lab.officialName.budgetLabel")}</label>
      <input
        id="name-budget-input"
        data-testid="name-budget-input"
        type="number"
        min={1}
        max={1000}
        step="0.01"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void save();
        }}
        style={{
          width: 80,
          padding: "4px 6px",
          borderRadius: "var(--radius-border)",
          border: `1px solid ${valid ? lab.border : lab.crimson}`,
          background: lab.surfaceElev,
          color: lab.text,
          fontSize: 12,
        }}
      />
      <button
        type="button"
        data-testid="name-budget-save"
        disabled={!changed || !valid || saving}
        onClick={() => void save()}
        style={{
          padding: "4px 10px",
          borderRadius: "var(--radius-border)",
          border: `1px solid ${lab.gold}`,
          background: "transparent",
          color: lab.gold,
          fontSize: 12,
          cursor: !changed || !valid || saving ? "default" : "pointer",
          opacity: !changed || !valid || saving ? 0.5 : 1,
        }}
      >
        {t("lab.officialName.budgetSave")}
      </button>
    </section>
  );
}
