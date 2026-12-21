#!/usr/bin/env node
/**
 * check-name-i18n.mjs — 열린 대회 엔트리의 영어·스페인어 이름 빈칸·한글 검사 (ENTRY-NAME-1).
 *
 * **읽기 전용.** 열쇠가 필요 없다 — 팬 화면과 같은 공개 읽기(Firestore REST)로 열린 대회와
 * 그 엔트리를 읽는다. 쓰는 일은 하지 않는다. 판정은 check-name-i18n.lib.mjs(단위 시험으로 고정).
 *
 * 결과가 0개면 끝 코드 0, 하나라도 있으면 1 — 자동 검사에 그대로 걸 수 있다.
 *
 * Usage:
 *   node functions/scripts/check-name-i18n.mjs              # 실서비스(worldcrown48)
 *   node functions/scripts/check-name-i18n.mjs --project <id>
 */
import { checkNameI18n } from "./check-name-i18n.lib.mjs";

function parseArgs(argv) {
  const out = { project: "worldcrown48" };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--project") out.project = argv[++i];
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return out;
}

function fromValue(v) {
  if (!v) return null;
  const [k, x] = Object.entries(v)[0];
  if (k === "mapValue") return fromFields(x.fields ?? {});
  if (k === "arrayValue") return (x.values ?? []).map(fromValue);
  if (k === "integerValue") return Number(x);
  if (k === "nullValue") return null;
  return x;
}

function fromFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, fromValue(v)]));
}

async function query(project, collection, field, value) {
  const url = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents:runQuery`;
  const body = {
    structuredQuery: {
      from: [{ collectionId: collection }],
      where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: value } } },
    },
  };
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok || !Array.isArray(json)) throw new Error(`${collection} 읽기 실패: ${JSON.stringify(json).slice(0, 300)}`);
  return json
    .filter((r) => r.document)
    .map((r) => ({ id: r.document.name.split("/").pop(), ...fromFields(r.document.fields ?? {}) }));
}

async function main() {
  const { project } = parseArgs(process.argv.slice(2));
  const tournaments = await query(project, "tournaments", "status", "active");
  const contestants = (await Promise.all(tournaments.map((t) => query(project, "contestants", "tournamentId", t.id)))).flat();
  const r = checkNameI18n(tournaments, contestants);
  const title = new Map(tournaments.map((t) => [t.id, t.title ?? ""]));
  console.log(`project: ${project} · 열린 대회 ${r.tournaments}개 · 엔트리 ${r.checked}개 · 문제 ${r.problems.length}개`);
  for (const p of r.problems) {
    console.log(`  · ${p.problem}  ${p.tournamentId} #${p.order} ${p.name}  (${p.id})  — ${title.get(p.tournamentId)}`);
  }
  process.exit(r.problems.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
