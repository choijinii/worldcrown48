/**
 * LOCKER-1 PR C — 내 크라운 카드 줄(지시서 §4-8 · 설계 2026-12-03 · 새 글자 6줄 대표 승인 12-03).
 *   카드 수: 한국어 "{n}장" · 영어/스페인어는 1장일 때 단수(1 card · 1 tarjeta), 그 밖은 복수.
 */
import { describe, expect, it } from "vitest";
import { resolveMessage } from "@/lib/i18n/messages";
import { cardCountKey, formatCardDate, lockerCardData, toLockerCard, LOCKER_CARDS_PAGE } from "@/lib/locker/lockerCards";

function count(lang: "ko" | "en" | "es", n: number): string {
  return resolveMessage(lang, cardCountKey(n), { n });
}

describe("카드 수 글자 — 단수 · 복수(대표 12-03)", () => {
  it("영어: 1 card · 2 cards · 0 cards · 24 cards", () => {
    expect(count("en", 1)).toBe("1 card");
    expect(count("en", 2)).toBe("2 cards");
    expect(count("en", 0)).toBe("0 cards");
    expect(count("en", 24)).toBe("24 cards");
  });
  it("스페인어: 1 tarjeta · 2 tarjetas · 0 tarjetas", () => {
    expect(count("es", 1)).toBe("1 tarjeta");
    expect(count("es", 2)).toBe("2 tarjetas");
    expect(count("es", 0)).toBe("0 tarjetas");
  });
  it("한국어는 수와 상관없이 {n}장", () => {
    expect(count("ko", 1)).toBe("1장");
    expect(count("ko", 2)).toBe("2장");
  });
});

describe("승인된 나머지 5줄", () => {
  it("3언어 글자 그대로", () => {
    const rows: [Parameters<typeof resolveMessage>[1], string, string, string][] = [
      ["locker.cards.share", "공유하기", "Share", "Compartir"],
      ["locker.cards.prev", "이전 카드", "Previous card", "Tarjeta anterior"],
      ["locker.cards.next", "다음 카드", "Next card", "Tarjeta siguiente"],
      ["locker.close", "닫기", "Close", "Cerrar"],
    ];
    for (const [k, ko, en, es] of rows) {
      expect([resolveMessage("ko", k), resolveMessage("en", k), resolveMessage("es", k)]).toEqual([ko, en, es]);
    }
    expect(resolveMessage("ko", "locker.cards.alt", { name: "Seora" })).toBe("Seora 크라운 카드");
    expect(resolveMessage("en", "locker.cards.alt", { name: "Seora" })).toBe("Seora Crown Card");
    expect(resolveMessage("es", "locker.cards.alt", { name: "Seora" })).toBe("Crown Card de Seora");
  });
  it("칸 제목 · 빈 상태(부록 A)", () => {
    expect(resolveMessage("ko", "locker.cards.title")).toBe("내 크라운 카드");
    expect(resolveMessage("es", "locker.cards.title")).toBe("Mis Crown Cards");
    expect(resolveMessage("ko", "locker.cards.empty")).toBe("아직 크라운 카드가 없어요. 첫 대회를 완주해 보세요.");
    expect(resolveMessage("en", "locker.cards.empty")).toBe("No Crown Cards yet. Complete your first tournament.");
  });
});

describe("toLockerCard — 카드 문서 읽기", () => {
  const ms = Date.UTC(2026, 10, 23, 16, 30); // 11-24 01:30 KST
  const good = {
    voterUid: "u1",
    tournamentId: "t1",
    runIndex: 2,
    championContestantId: "c9",
    tournamentTitle: "여름 무대 48",
    tournamentCategory: "KPOP",
    createdAt: { toMillis: () => ms },
  };
  it("필요한 칸을 옮긴다", () => {
    expect(toLockerCard("u1_t1_r2", good)).toEqual({
      id: "u1_t1_r2",
      tournamentId: "t1",
      championContestantId: "c9",
      tournamentTitle: "여름 무대 48",
      category: "KPOP",
      createdAtMs: ms,
      serialLabel: "",
    });
  });
  it("일련번호 표시 글(CARD-NO-1) — 있으면 그대로 · 없거나 글이 아니면 빈 글", () => {
    expect(toLockerCard("x", { ...good, serialLabel: "No. 26N-0000002" })?.serialLabel).toBe("No. 26N-0000002");
    expect(toLockerCard("x", good)?.serialLabel).toBe("");
    expect(toLockerCard("x", { ...good, serialLabel: 7 })?.serialLabel).toBe("");
  });
  it("엔트리 id 나 대회 id 가 없으면 null(줄에서 뺀다)", () => {
    expect(toLockerCard("x", { ...good, championContestantId: "" })).toBeNull();
    expect(toLockerCard("x", { ...good, tournamentId: undefined })).toBeNull();
  });
  it("카테고리 · 시각이 없으면 null 칸", () => {
    const c = toLockerCard("x", { ...good, tournamentCategory: undefined, createdAt: undefined });
    expect(c?.category).toBeNull();
    expect(c?.createdAtMs).toBeNull();
  });
  it("한 번에 24장", () => {
    expect(LOCKER_CARDS_PAGE).toBe(24);
  });
});

describe("formatCardDate — 한국 시각 날짜", () => {
  it("2026.11.24 모양(KST)", () => {
    expect(formatCardDate(Date.UTC(2026, 10, 23, 16, 30))).toBe("2026.11.24");
  });
  it("시각이 없으면 빈 글", () => {
    expect(formatCardDate(null)).toBe("");
  });
});

describe("lockerCardData — 카드 그림 재료", () => {
  const card = { id: "u1_t1", tournamentId: "t1", championContestantId: "c9", tournamentTitle: "여름 무대 48", category: "KPOP", createdAtMs: 1, serialLabel: "" };
  const champ = { name: "서라", nameI18n: { ko: "서라", en: "Seora", es: "Seora" } };
  it("카드 이름은 영어 · 제목은 카드에 적힌 대회 이름 · 대회 문서를 못 읽으면 캠페인 = 대회 id", () => {
    const d = lockerCardData(card, champ, null, "ko");
    expect(d.name).toBe("Seora");
    expect(d.displayName).toBe("서라");
    expect(d.title).toBe("여름 무대 48");
    expect(d.url).toBe("worldcrown48.com/arena/t1/champion");
    expect(d.campaign).toBe("t1");
  });
  it("대회 문서를 읽으면 캠페인 이름표", () => {
    expect(lockerCardData(card, champ, { campaignSlug: "summer_48" }, "en").campaign).toBe("summer_48");
  });
  it("엔트리 문서가 없으면(지워짐) 이니셜 ? 카드", () => {
    const d = lockerCardData(card, null, null, "en");
    expect(d.initial).toBe("?");
    expect(d.photoUrl).toBeUndefined();
  });
});

describe("LOCKER_CARD_FORMAT", () => {
  it("카드 줄 · 크게 보는 창의 그림은 세로 9:16 스토리형(시안 정본 · 대표 눈검사 2026-12-04)", async () => {
    const { LOCKER_CARD_FORMAT } = await import("@/lib/locker/lockerCards");
    const { FORMATS } = await import("@/lib/crown/formats");
    expect(LOCKER_CARD_FORMAT).toBe("story");
    expect(FORMATS[LOCKER_CARD_FORMAT].w / FORMATS[LOCKER_CARD_FORMAT].h).toBeCloseTo(9 / 16, 5);
  });
});
