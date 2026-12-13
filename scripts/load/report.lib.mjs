/**
 * LOAD-1 결과 보고서(순수). 입력 = 지휘자(run-load.mjs)의 result.json · 출력 = 대표용 md · CSV.
 *
 * 합격선(지시서 §4 · 의도: 실서비스 한도에 부딪히기 전에 알 수 있게 한도의 절반 안팎에서 끝나야 한다)
 *   · 발표 한 번 270초 이하(540초의 50%) · 최고 메모리 360MiB 이하(512MiB 의 70%)
 *   · 증분 = 처음부터 다시 센 값(불일치 0) · 게스트 판 0건 반영
 *   · 차트 기록(ranking_archive)이 캐시를 쓴 발표 수만큼 · 선택 수 · 합계 · 영상 · 그림 주소 칸 없음
 * 이 숫자가 정하지 않는 것: 실서비스 함수 설정(메모리 · 시간 · 대기 대수)을 바꿀지.
 */

export const LIMITS = { msMax: 270_000, rssMbMax: 360 };

const fmtInt = (n) => Math.round(n).toLocaleString("en-US");
const sec = (ms) => (ms / 1000).toFixed(1);

const isPending = (p) => p.mode === "recount-pending";
/** 판정에 쓰는 불일치 수(다시 세기 진행 중이면 0). */
export const mismatchOf = (p) => (isPending(p) ? 0 : p.mismatch?.total ?? 0);

/** 발표 한 번 판정. */
export function judgePublish(p) {
  const reasons = [];
  if (p.ms > LIMITS.msMax) reasons.push("시간 270초 넘음");
  if (p.peakRssMb > LIMITS.rssMbMax) reasons.push("메모리 360MiB 넘음");
  // 다시 세기가 예산 안에 안 끝난 발표는 옛 누적으로 캐시를 쓴다(계정 삭제 뒤면 잠시 다른 것이 정상) —
  // 불일치는 도우미가 마친 뒤의 검산이 판정한다.
  if (!isPending(p)) {
    if (mismatchOf(p) > 0) reasons.push(`불일치 ${p.mismatch.total}`);
    if ((p.guestRunsCounted ?? 0) > 0) reasons.push("게스트 판이 차트에 들어감");
  }
  if (p.archive && p.archive.count !== p.archive.expected) reasons.push("차트 기록 수가 발표 수와 다름");
  if (p.archive && p.archive.badKeys > 0) reasons.push("차트 기록에 들어가면 안 되는 칸");
  return { pass: reasons.length === 0, reasons };
}

const MODE_KO = {
  increment: "증분",
  recount: "처음부터 다시 세기",
  "final-recount": "마지막 다시 세기 끝",
  "recount-pending": "다시 세기 이어서(예산 끝)",
};
const SHADOW_KO = { match: "검산 일치", mismatch: "검산 다름", skipped: "검산 꺼짐" };
/** 그림자 비교(발표 안의 검산) 상태 — 처음부터 다 센 발표는 같은 일을 다시 하지 않아 건너뛴다. */
const shadowKo = (p) =>
  p.shadow === "skipped" && p.mode !== "increment" ? "검산 생략(전부 셈)" : p.shadow === "skipped" ? "검산 꺼짐(5만 건 이상)" : SHADOW_KO[p.shadow] ?? p.shadow;

function isFinalGroup(p) {
  return p.label === "final" || String(p.label).startsWith("helper");
}

function describe(p) {
  const what = p.label === "final" ? "마지막 발표" : String(p.label).includes("helper") ? "이어 세기 도우미" : `발표 ${p.label}`;
  const ev = p.event ? `${p.event} 뒤 ` : "";
  return `${ev}${what} ${MODE_KO[p.mode] ?? p.mode}(읽은 문서 ${fmtInt(p.readsTotal)}건 · ${shadowKo(p)})`;
}

/** 단계마다 한 줄 + 마지막 다시 세기 한 줄. */
export function summarizeStages(publishes) {
  const groups = new Map();
  for (const p of publishes) {
    const key = isFinalGroup(p) ? `final:${p.stage}` : `stage:${p.stage}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  return Array.from(groups.entries()).map(([key, ps]) => {
    const stage = ps[0].stage;
    const judged = ps.map((p) => ({ p, j: judgePublish(p) }));
    const reasons = Array.from(new Set(judged.flatMap((x) => x.j.reasons)));
    return {
      title: key.startsWith("final") ? `마지막 다시 세기(${fmtInt(stage)}판)` : `${fmtInt(stage)}판`,
      maxMs: Math.max(...ps.map((p) => p.ms)),
      maxRssMb: Math.max(...ps.map((p) => p.peakRssMb)),
      mismatch: ps.reduce((s, p) => s + mismatchOf(p), 0),
      pass: reasons.length === 0,
      reasons,
      comment: ps.map(describe).join(" → "),
    };
  });
}

/** 대표용 md — 맨 앞이 쉬운 요약 표. */
export function renderReport(result) {
  const { meta = {}, publishes = [] } = result;
  const rows = summarizeStages(publishes);
  const out = [];
  out.push(`# LOAD-1 차트 증분 집계 부하 시험 결과 (${meta.date ?? ""})`);
  out.push("");
  out.push("발표를 여러 번 돌려 잰 값입니다. 판정 기준: 발표 한 번 270초 이하 · 최고 메모리 360MiB 이하 · 불일치 0.");
  out.push("");
  out.push("| 단계 | 실행 시간(초) | 최고 메모리(MiB) | 불일치 수 | 합격/불합격 | 한 줄 해설 |");
  out.push("|---|---:|---:|---:|---|---|");
  for (const r of rows) {
    const verdict = r.pass ? "합격" : "불합격";
    const why = r.pass ? r.comment : `${r.reasons.join(" · ")} — ${r.comment}`;
    out.push(`| ${r.title} | ${sec(r.maxMs)} | ${Math.round(r.maxRssMb)} | ${r.mismatch} | ${verdict} | ${why} |`);
  }
  out.push("");
  out.push("- 실행 시간 · 최고 메모리 = 그 단계 발표 가운데 가장 큰 값. 불일치 수 = 엔트리별 숫자 · 차트 순서를 옛 방식(기록 전부를 처음부터 다시 세기)과 맞대 다른 곳의 수.");
  out.push("- ⚠ 시간은 에뮬레이터(내 컴퓨터 안의 가짜 Firebase)에서 잰 값입니다. 에뮬레이터는 큰 조회가 실서비스보다 느린 편이라 실서비스 시간과 같지 않습니다. 읽은 문서 수와 메모리는 실서비스와 거의 같게 봅니다.");
  out.push("");
  out.push("## 발표마다");
  out.push("");
  out.push("| 단계 | 발표 | 누적 판 | 기록 문서 | 방식 | 시간(초) | 최고 메모리(MiB) | 시작 메모리(MiB) | 읽은 문서 | 쓴 문서 | 검산 | 불일치 | 차트 기록 |");
  out.push("|---:|---|---:|---:|---|---:|---:|---:|---:|---:|---|---:|---|");
  for (const p of publishes) {
    out.push(
      `| ${fmtInt(p.stage)} | ${p.label}${p.event ? ` (${p.event})` : ""} | ${fmtInt(p.runsCum)} | ${fmtInt(p.votesInDb)} | ${MODE_KO[p.mode] ?? p.mode} | ${sec(p.ms)} | ${Math.round(p.peakRssMb)} | ${Math.round(p.baseRssMb)} | ${fmtInt(p.readsTotal)} | ${fmtInt(p.writes)} | ${shadowKo(p)} | ${isPending(p) ? `(진행 중 ${p.mismatch?.total ?? 0})` : mismatchOf(p)} | ${p.archive ? `${p.archive.count}/${p.archive.expected}` : "-"} |`,
    );
  }
  out.push("");
  out.push(`씨앗 ${meta.seed ?? "-"} · 시험 대회 ${meta.tid ?? "-"} · 같은 씨앗으로 다시 돌리면 같은 기록이 나옵니다.`);
  return out.join("\n") + "\n";
}

const CSV_COLS = [
  "stage", "label", "event", "runsCum", "votesInDb", "mode", "ms", "peakRssMb", "baseRssMb", "peakHeapMb",
  "readsTotal", "reads.created", "reads.relinked", "reads.runFetch", "reads.recount", "reads.shadow", "reads.count",
  "writes", "shadow", "cacheWritten", "mismatch.total", "guestRunsCounted", "archive.count", "archive.expected", "archive.badKeys",
];

export function renderCsv(result) {
  const get = (o, path) => path.split(".").reduce((x, k) => (x == null ? x : x[k]), o);
  const lines = [CSV_COLS.join(",")];
  for (const p of result.publishes ?? []) {
    lines.push(CSV_COLS.map((c) => {
      const v = get(p, c);
      return v === undefined || v === null ? "" : String(v).replace(/,/g, ";");
    }).join(","));
  }
  return lines.join("\n") + "\n";
}
