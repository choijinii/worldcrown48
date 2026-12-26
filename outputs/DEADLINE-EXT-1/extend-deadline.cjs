// 대회 하나의 tournamentDeadline 만 바꾼다. 기본은 읽기만(--write 없으면 쓰지 않음).
// 사용: node extend-deadline.cjs <대회id> <새 마감 ISO> [--expect-old <옛 ISO>] [--write]
const path = require("path");
const admin = require(path.join(process.env.FUNCTIONS_DIR, "node_modules/firebase-admin"));
const [id, newIso] = process.argv.slice(2);
const write = process.argv.includes("--write");
const ei = process.argv.indexOf("--expect-old");
const expectOld = ei > 0 ? process.argv[ei + 1] : null;
admin.initializeApp({ credential: admin.credential.cert(require(process.env.KEY_FILE)) });
const db = admin.firestore();
const kst = (ms) => new Date(ms + 9 * 3600e3).toISOString().replace("T", " ").slice(0, 16) + " KST";
(async () => {
  const ref = db.collection("tournaments").doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new Error("대회 없음");
  const d = snap.data();
  const old = d.tournamentDeadline;
  const oldMs = typeof old === "number" ? old : old?.toMillis?.();
  const newMs = Date.parse(newIso);
  console.log(JSON.stringify({ id, title: d.title, status: d.status, mediaKind: d.mediaKind ?? null,
    oldType: typeof old === "number" ? "number" : old?.constructor?.name, oldIso: new Date(oldMs).toISOString(), oldKst: kst(oldMs),
    newIso: new Date(newMs).toISOString(), newKst: kst(newMs), closedEarlyAt: d.closedEarlyAt ?? null }, null, 1));
  if (!write) return console.log("읽기만 했다(--write 없음).");
  if (d.status !== "hidden") throw new Error("숨김 상태가 아니라 멈춤");
  if (expectOld && Date.parse(expectOld) !== oldMs) throw new Error("옛 마감이 예상과 다름 — 멈춤");
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const cur = s.get("tournamentDeadline");
    const curMs = typeof cur === "number" ? cur : cur?.toMillis?.();
    if (curMs !== oldMs) throw new Error("읽은 뒤 마감이 바뀜 — 멈춤");
    tx.update(ref, { tournamentDeadline: typeof old === "number" ? newMs : admin.firestore.Timestamp.fromMillis(newMs) });
  });
  const after = (await ref.get()).get("tournamentDeadline");
  const afterMs = typeof after === "number" ? after : after.toMillis();
  console.log("썼다:", kst(afterMs), new Date(afterMs).toISOString());
})().catch((e) => { console.error("오류:", e.message); process.exit(1); });
