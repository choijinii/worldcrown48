/**
 * backfill-card-serials.lib — 지난 크라운 카드 일련번호 채우기 계획(순수 · CARD-NO-1).
 * 시험: functions/src/__tests__/backfillCardSerials.test.ts · tests/rules/card-serial.store.test.ts
 */

/**
 * cards: [{ id, voterUid, createdAtMs|null, hasSerial }] · numbered: 로그인 계정 uid 집합 · anonymous: 익명 계정 uid 집합.
 * 채울 카드 = 번호가 없고 · 로그인 계정 것이고 · 만든 시각이 있는 카드 — 만든 시각 순서(같으면 문서 id 순).
 */
export function planSerialBackfill(cards, numbered, anonymous) {
  const skipped = { anonymous: 0, missing: 0, noDate: 0, already: 0 };
  const todo = [];
  for (const c of cards) {
    if (c.hasSerial) skipped.already++;
    else if (c.voterUid && anonymous.has(c.voterUid)) skipped.anonymous++;
    else if (!c.voterUid || !numbered.has(c.voterUid)) skipped.missing++;
    else if (c.createdAtMs == null || !Number.isFinite(c.createdAtMs)) skipped.noDate++;
    else todo.push({ id: c.id, voterUid: c.voterUid, createdAtMs: c.createdAtMs });
  }
  todo.sort((a, b) => a.createdAtMs - b.createdAtMs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { todo, skipped };
}

/** 매긴(매길) 번호 목록 → 연도별 장수 · 첫 번호 · 끝 번호 · 등급 글자별 장수. */
export function summarizeAssigned(fields) {
  const byYear = new Map();
  for (const f of fields) {
    const year = 2000 + f.serialYear;
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push(f);
  }
  return [...byYear.keys()]
    .sort((a, b) => a - b)
    .map((year) => {
      const list = byYear.get(year).sort((a, b) => a.serialNo - b.serialNo);
      const grades = { "": 0, T: 0, C: 0, A: 0, N: 0 };
      for (const f of list) grades[f.serialGrade]++;
      return { year, count: list.length, first: list[0].serialLabel, last: list[list.length - 1].serialLabel, grades };
    });
}

/**
 * dry-run 요약 — 실제 실행과 같은 규칙(build = core/cardSerial 의 buildSerialFields)으로 번호 · 글자를 미리 매겨 본다.
 * badgesByUid: Map uid → users/{uid}.badges · lastByYear: Map 연도(네 자리) → 지금 카운터.
 */
export function summarizeSerialPlan(todo, badgesByUid, lastByYear, build) {
  const next = new Map(lastByYear);
  const fields = [];
  for (const c of todo) {
    const at = new Date(c.createdAtMs);
    const year = 2000 + build(at, undefined, 0).serialYear;
    const no = (next.get(year) ?? 0) + 1;
    next.set(year, no);
    fields.push(build(at, badgesByUid.get(c.voterUid), no));
  }
  return summarizeAssigned(fields);
}

export function formatSummaryLines(summary) {
  if (summary.length === 0) return ["  채울 장수 0"];
  return summary.flatMap((s) => [
    `  ${s.year}년: 채울 장수 ${s.count} · 첫 번호 ${s.first} · 끝 번호 ${s.last}`,
    `    등급 글자별: 없음 ${s.grades[""]} · T ${s.grades.T} · C ${s.grades.C} · A ${s.grades.A} · N ${s.grades.N}`,
  ]);
}
