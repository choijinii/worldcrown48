/**
 * PRESS-1 PR 3 — 폴더 사진 한 장 내리기 (설계 5-3 · 권리자의 제지 · 경고가 왔을 때 · 원장 D-77 · D-83 24시간).
 *
 *   node scripts/ops/news-default-takedown.mjs <photoId>            # 미리 보기(기본) — 무엇이 바뀌는지만 보인다
 *   node scripts/ops/news-default-takedown.mjs <photoId> --apply    # 실제로 내림
 *
 * 하는 일: 그 사진의 기록(`news_default_photos/{photoId}`)과 Storage 파일 셋(원본 · 사본 둘)을 지우고,
 * 그 사진을 쓰는 기사(초안 · 발행 · 보관)와 고친 판의 사진을 같은 폴더의 다른 사진 → default 폴더 → 없으면 비움으로 바꾼다.
 * 발행된 기사도 지면을 바로 바꾼다(고친 판을 거치지 않는다 · 고친 시각을 적지 않는다). 되돌리기는 없다.
 *
 * 인증은 news-default-upload.mjs 와 같다(FIREBASE_ADMIN_SDK_KEY 또는 에뮬레이터 환경 변수).
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { planTakedown } from "./news-default-upload.lib.mjs";

const PROJECT = "worldcrown48";
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const photoId = args.find((a) => !a.startsWith("--"));
if (!photoId) {
  console.error("photoId 가 필요하다 — 예: kpop_concert_flickr_3a349a10");
  process.exit(1);
}

const EMU = !!process.env.FIRESTORE_EMULATOR_HOST && !!process.env.FIREBASE_STORAGE_EMULATOR_HOST;
const admin = createRequire(join(root, "functions", "package.json"))("firebase-admin");
if (EMU) {
  admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? "demo-wc48", storageBucket: process.env.NEWS_DEFAULT_BUCKET ?? "demo-wc48.appspot.com" });
} else {
  const raw = process.env.FIREBASE_ADMIN_SDK_KEY;
  if (!raw) {
    console.error("FIREBASE_ADMIN_SDK_KEY 가 없다 — 멈춘다");
    process.exit(1);
  }
  const sa = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
  if (sa.project_id !== PROJECT) {
    console.error(`열쇠의 프로젝트가 ${sa.project_id} — 멈춘다`);
    process.exit(1);
  }
  admin.initializeApp({ credential: admin.credential.cert(sa), storageBucket: process.env.NEWS_DEFAULT_BUCKET ?? `${PROJECT}.firebasestorage.app` });
}
const db = admin.firestore();
const bucket = admin.storage().bucket();

const target = await db.doc(`news_default_photos/${photoId}`).get();
if (!target.exists) {
  console.error(`그런 사진 기록이 없다: ${photoId}`);
  process.exit(1);
}
const category = target.get("category");
const photos = (await db.collection("news_default_photos").where("category", "==", category).get()).docs.map((d) => ({ ...d.data(), photoId: d.id }));
const rows = async (col) => (await db.collection(col).where("photo.photoId", "==", photoId).get()).docs.map((d) => ({ slug: d.id, ...d.data() }));
const articles = await rows("news");
// 고친 판에는 분야 · 키워드 칸이 없으므로 그 기사에서 읽어 온다.
const revisions = [];
for (const r of await rows("news_revisions")) {
  const a = await db.doc(`news/${r.slug}`).get();
  revisions.push({ ...r, category: a.get("category"), photoKeyword: a.get("photoKeyword") });
}

const plan = planTakedown({ photoId, photos, articles, revisions });
console.log(`지울 파일: ${plan.paths.join(" · ")}`);
for (const a of plan.articles) console.log(`기사 ${a.slug} → ${a.photo ? a.photo.photoId : "(사진 비움)"}`);
for (const r of plan.revisions) console.log(`고친 판 ${r.slug} → ${r.photo ? r.photo.photoId : "(사진 비움)"}`);
if (!apply) {
  console.log("\n미리 보기만 했다. 실제로 내리려면 --apply.");
  process.exit(0);
}

const del = admin.firestore.FieldValue.delete();
for (const a of plan.articles) await db.doc(`news/${a.slug}`).update({ photo: a.photo ?? del });
for (const r of plan.revisions) await db.doc(`news_revisions/${r.slug}`).update({ photo: r.photo });
await db.doc(`news_default_photos/${photoId}`).delete();
await Promise.all(plan.paths.map((p) => bucket.file(p).delete({ ignoreNotFound: true })));
console.log(`내림: ${photoId} · 기사 ${plan.articles.length}건 · 고친 판 ${plan.revisions.length}건`);
