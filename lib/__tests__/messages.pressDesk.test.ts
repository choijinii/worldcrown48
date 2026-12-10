/**
 * PRESS-1 PR 2-2 — 뉴스데스크 화면 문구(승인본을 글자 그대로 고정).
 * 출처: 원 지시서 §5(11-26) · 본 지시서 §5(11-27) · 추가지시1 결정 K(11-27) · 11-27 [경고 풀기] · 12-01 AI-Report 꼬리 · 12-02 "검사 중 …".
 */
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/lib/i18n/messages";

const ROWS: [keyof typeof MESSAGES, string, string, string][] = [
  ["newsdesk.checking", "검사 중 …", "Checking…", "Comprobando…"],
  ["newsdesk.clearWarning", "경고 풀기", "Clear warning", "Quitar aviso"],
  ["newsdesk.warning", "확인 필요: {term}", "Check: {term}", "Revisar: {term}"],
  ["newsdesk.filter.all", "전체", "All", "Todo"],
  ["newsdesk.filter.press", "외신", "World press", "Prensa internacional"],
  ["newsdesk.filter.open", "개막", "Opening", "Apertura"],
  ["newsdesk.filter.result", "결과", "Result", "Resultado"],
  ["newsdesk.filter.weekly", "주간", "Weekly", "Semanal"],
  ["newsdesk.template.press", "외신 종합", "World press roundup", "Resumen de prensa internacional"],
  ["newsdesk.para.add", "아래에 단락 더하기", "Add paragraph below", "Añadir párrafo debajo"],
  ["newsdesk.para.remove", "이 단락 빼기", "Remove this paragraph", "Quitar este párrafo"],
  ["newsdesk.discard", "버리기", "Discard", "Descartar"],
  ["newsdesk.rewrite", "다시 쓰기", "Rewrite", "Reescribir"],
  ["newsdesk.rewrite.hint", "고칠 점을 한두 줄로 적어 주세요.", "Tell TIO what to fix in a line or two.", "Indica a TIO qué corregir en una o dos líneas."],
  ["newsdesk.rewrite.count", "다시 쓰기 {n}/2", "Rewrites {n}/2", "Reescrituras {n}/2"],
  ["newsdesk.limitReached", "이번 달 한도에 닿아 TIO가 초안 쓰기를 멈췄습니다.", "TIO has paused drafting: this month's limit was reached.", "TIO ha pausado los borradores: se alcanzó el límite de este mes."],
  ["newsdesk.sources.title", "TIO가 읽은 출처", "Sources TIO read", "Fuentes que leyó TIO"],
  ["newsdesk.policy.title", "TIOZ 편집 방침", "TIOZ editorial rules", "Normas editoriales de TIOZ"],
  ["newsdesk.policy.rule", "규칙", "Rule", "Norma"],
  ["newsdesk.policy.reason", "이유", "Reason", "Motivo"],
  ["newsdesk.policy.kinds", "쓸 기사 종류(비우면 전체)", "Article types (blank = all)", "Tipos de artículo (vacío = todos)"],
  ["newsdesk.policy.add", "규칙 더하기", "Add rule", "Añadir norma"],
  ["newsdesk.policy.remove", "규칙 빼기", "Remove rule", "Quitar norma"],
  ["newsdesk.policy.count", "규칙 {n}/30", "Rules {n}/30", "Normas {n}/30"],
  ["newsdesk.save", "저장", "Save", "Guardar"],
  ["newsdesk.photo.folder", "사진 폴더", "Photo folder", "Carpeta de fotos"],
  // PROOF-FIX-1 — 노랑 단추 둘(ko 는 원장 D-126 그대로) · [다시 발행]이 막힌 이유 줄
  ["newsdesk.proof.fix", "제안대로 고치기", "Apply suggestion", "Aplicar sugerencia"],
  ["newsdesk.proof.keep", "그대로 두기", "Keep as is", "Dejar como está"],
  [
    "newsdesk.republish.blocked",
    "처리하지 않은 경고가 남아 있어 다시 발행할 수 없습니다. 위쪽 경고를 모두 처리해 주세요.",
    "Can't republish. Some warnings are still open. Resolve every warning above first.",
    "No se puede volver a publicar. Quedan avisos sin resolver. Resuelve primero todos los avisos de arriba.",
  ],
  [
    "news.aiReport",
    "✦ AI-Report · WorldCrown48 뉴스데스크가 검수했습니다",
    "✦ AI-Report · reviewed by the WorldCrown48 News Desk",
    "✦ AI-Report · revisado por la mesa de noticias de WorldCrown48",
  ],
];

describe("PRESS-1 PR 2-2 approved desk copy", () => {
  for (const [key, ko, en, es] of ROWS) {
    it(key, () => {
      const e = MESSAGES[key] as { ko: string; en: string; es: string };
      expect([e.ko, e.en, e.es]).toEqual([ko, en, es]);
    });
  }
});
