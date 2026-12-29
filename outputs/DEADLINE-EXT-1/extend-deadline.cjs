// 대회 하나의 tournamentDeadline 만 바꾼다. 기본은 읽기만(--write 없으면 쓰지 않음).
// 사용: node extend-deadline.cjs <대회id> <새 마감 ISO> [--expect-old <옛 ISO>] [--allow-public] [--write]
// 쓰기는 숨김(hidden) 대회만. 공개(active) 대회는 --allow-public 이 있을 때만 쓴다(DEADLINE-EXT-2 · 대표 승인 2026-12-27).
// 그 밖의 상태(draft · ended 등)는 언제나 멈춘다.
const path = require("path");

function parseArgs(argv) {
  const [id, newIso] = argv;
  const ei = argv.indexOf("--expect-old");
  return {
    id,
    newIso,
    write: argv.includes("--write"),
    allowPublic: argv.includes("--allow-public"),
    expectOld: ei > 0 ? argv[ei + 1] : null,
  };
}

/** 쓰기 전 멈춤 판정. 못 쓰면 던진다. */
function checkWritable({ status, allowPublic, expectOld, oldMs }) {
  if (status === "active") {
    if (!allowPublic) throw new Error("공개 대회라 멈춤 — 쓰려면 --allow-public");
  } else if (status !== "hidden") {
    throw new Error(`상태가 ${String(status)} 라 멈춤(숨김 · 공개만 씀)`);
  }
  if (expectOld && Date.parse(expectOld) !== oldMs) throw new Error("옛 마감이 예상과 다름 — 멈춤");
}

const kst = (ms) => new Date(ms + 9 * 3600e3).toISOString().replace("T", " ").slice(0, 16) + " KST";
const toMs = (v) => (typeof v === "number" ? v : v?.toMillis?.());

async function main() {
  const { id, newIso, write, allowPublic, expectOld } = parseArgs(process.argv.slice(2));
  const admin = require(path.join(process.env.FUNCTIONS_DIR, "node_modules/firebase-admin"));
  admin.initializeApp({ credential: admin.credential.cert(require(process.env.KEY_FILE)) });
  const db = admin.firestore();
  const ref = db.collection("tournaments").doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new Error("대회 없음");
  const d = snap.data();
  const old = d.tournamentDeadline;
  const oldMs = toMs(old);
  const newMs = Date.parse(newIso);
  console.log(JSON.stringify({ id, title: d.title, status: d.status, mediaKind: d.mediaKind ?? null,
    oldType: typeof old === "number" ? "number" : old?.constructor?.name, oldIso: new Date(oldMs).toISOString(), oldKst: kst(oldMs),
    newIso: new Date(newMs).toISOString(), newKst: kst(newMs), closedEarlyAt: d.closedEarlyAt ?? null }, null, 1));
  if (!write) return console.log("읽기만 했다(--write 없음).");
  checkWritable({ status: d.status, allowPublic, expectOld, oldMs });
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (toMs(s.get("tournamentDeadline")) !== oldMs) throw new Error("읽은 뒤 마감이 바뀜 — 멈춤");
    if (s.get("status") !== d.status) throw new Error("읽은 뒤 상태가 바뀜 — 멈춤");
    tx.update(ref, { tournamentDeadline: typeof old === "number" ? newMs : admin.firestore.Timestamp.fromMillis(newMs) });
  });
  const afterMs = toMs((await ref.get()).get("tournamentDeadline"));
  console.log("썼다:", kst(afterMs), new Date(afterMs).toISOString());
}

module.exports = { parseArgs, checkWritable };

if (require.main === module) {
  main().catch((e) => { console.error("오류:", e.message); process.exit(1); });
}
