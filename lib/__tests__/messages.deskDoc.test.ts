/**
 * NEWS-4 PR 4b — 뉴스데스크 문서 편집기 화면 문구(승인본을 글자 그대로 고정).
 * 출처: 대표 승인 2026-12-09(10개 중 PR 4 몫 ④~⑩) · 2026-12-12(9줄 · 9번은 고쳐서 승인).
 * 한 줄로 승인된 글 가운데 화면에서 자리가 갈리는 것(버린 초안은 여기로 · 보관함 n / 빨강 n · 노랑 n /
 * 첫 그림 · 둘째 그림 / 리드 · 훅 / 데이터 / 킥 / 클로저)은 조각으로 나눠 넣었다 — 글자는 그대로.
 */
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/lib/i18n/messages";

const ROWS: [string, string, string, string][] = [
  ["newsdesk.auto.today", "오늘 자동 초안 {n} / {max}", "Auto drafts today {n} / {max}", "Borradores automáticos de hoy {n} / {max}"],
  ["newsdesk.rewrite.reply", "TIO 답 · {time}", "TIO's reply · {time}", "Respuesta de TIO · {time}"],
  [
    "newsdesk.rewrite.textOnly",
    "글이 아닌 요청(사진 자리 · 지면 배치)은 다시 쓰기로 할 수 없습니다 — 위 사진 · 그림 칸에서 바꿔 주세요.",
    "Requests that aren't about the text (photo placement · page layout) can't be done with Rewrite — change them in the photo and figure boxes above.",
    "Las solicitudes que no son de texto (posición de la foto · maquetación) no se pueden hacer con Reescribir: cámbialas en los recuadros de foto y gráfico de arriba.",
  ],
  ["newsdesk.reapply", "템플릿 다시 적용 {n}/3", "Reapply template {n}/3", "Reaplicar plantilla {n}/3"],
  ["newsdesk.photo.byAi", "AI가 고름", "Picked by AI", "Elegida por IA"],
  ["newsdesk.archive.note", "버린 초안은 여기로", "Discarded drafts go here", "Los borradores descartados van aquí"],
  ["newsdesk.archive.open", "보관함 {n}", "Archive {n}", "Archivo {n}"],
  [
    "newsdesk.figure.thirdNone",
    "셋째 그림(인포그래픽 2)은 데이터가 많을 때만 생깁니다 — 이 기사는 없음",
    "A third figure (infographic 2) appears only when there is a lot of data — none for this article",
    "El tercer gráfico (infografía 2) solo aparece cuando hay muchos datos: este artículo no tiene",
  ],
  ["newsdesk.template.name", "템플릿: {name}", "Template: {name}", "Plantilla: {name}"],
  ["newsdesk.publish.yellowLeft", "발행 — 노랑 {n} 남음", "Publish — {n} yellow left", "Publicar — quedan {n} amarillos"],
  ["newsdesk.queue.red", "빨강 {n}", "Red {n}", "Rojo {n}"],
  ["newsdesk.queue.yellow", "노랑 {n}", "Yellow {n}", "Amarillo {n}"],
  ["newsdesk.figure.first", "첫 그림", "First visual", "Primera imagen"],
  ["newsdesk.figure.second", "둘째 그림", "Second visual", "Segunda imagen"],
  ["newsdesk.figure.infographic", "인포그래픽", "Infographic", "Infografía"],
  ["newsdesk.tag.lead", "리드 · 훅", "Lead · Hook", "Entrada · Gancho"],
  ["newsdesk.tag.data", "데이터", "Data", "Datos"],
  ["newsdesk.tag.kick", "킥", "Kicker", "Remate"],
  ["newsdesk.tag.closer", "클로저", "Closer", "Cierre"],
  ["newsdesk.editHint", "글은 그 자리에서 고칩니다 · Enter = 새 문단", "Edit the text right here · Enter = new paragraph", "Edita el texto aquí mismo · Enter = párrafo nuevo"],
  [
    "newsdesk.figure.note",
    "그림 속 숫자도 발행 전 검사를 거칩니다 · 글자는 3언어 자동",
    "Numbers in the visual are checked before publishing · Text is translated into 3 languages",
    "Los números de la imagen se revisan antes de publicar · El texto se traduce a 3 idiomas",
  ],
  // 원장 D-153 — 외신 손 생성 칸(승인 2026-11-30 PRESS-1 추가지시 2 문구 그대로)
  ["newsdesk.press.topic", "주제와 방향", "Topic and direction", "Tema y enfoque"],
  ["newsdesk.press.create", "초안 만들기", "Create draft", "Crear borrador"],
  [
    "newsdesk.auto.queued",
    "오늘 자동 초안이 다 찼습니다. 대기 줄에 넣었고, 내일 새벽부터 차례대로 만들어집니다.",
    "Today's automatic drafts are full. It's in the queue and will be made in turn from early tomorrow.",
    "Los borradores automáticos de hoy están completos. Está en la cola y se creará por turno desde mañana temprano.",
  ],
];

describe("뉴스데스크 문서 편집기 문구 — 승인본 그대로", () => {
  it.each(ROWS)("%s", (key, ko, en, es) => {
    expect((MESSAGES as Record<string, unknown>)[key]).toEqual({ ko, en, es });
  });
  it("옛 초안 생성 칸의 하루 20건 문구는 지웠다", () => {
    expect((MESSAGES as Record<string, unknown>)["newsdesk.error.dailyLimit"]).toBeUndefined();
  });
});
