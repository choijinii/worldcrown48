/**
 * PRESS-1 PR 3 — 추린 폴더 사진을 Storage `news-default/{분야}/{키워드}/` 로 올리고 사진마다 기록을 적는다 (설계 5-6).
 *
 *   node scripts/ops/news-default-upload.mjs --dir <후보 폴더>            # 미리 보기(기본) — 아무것도 올리지 않는다
 *   node scripts/ops/news-default-upload.mjs --dir <후보 폴더> --apply    # 실제 올림 — **대표 허락 뒤에만**
 *   … --only celeb                                                        # 그 분야만(다른 분야 사진은 다시 올리지 않는다)
 *
 * 후보 폴더 = `{분야}/{폴더}/`(폴더 안 폴더도 — NEWS-11 · 원장 D-166) 아래 그림 파일 + 출처. 대표 컴퓨터의
 * `outputs/news-default-candidates`(git 밖). 분야 = kpop · creator · celeb. 걷지 않는 폴더 = 점 · `_d` · `_t` · `*_files`(웹 페이지 저장).
 *
 *   출처 순서: ① 파일 이름 "사진=…" ② 그 폴더의 `출처.txt` 첫 줄 ③ `_sources.csv`(file · title · creator · license ·
 *   license_version · source · landing_url · query — CC 라이선스) ④ 셋 다 없으면 **출처 빈칸으로 올리고** "출처 빈칸"으로 보고
 *   (대표 2026-12-21 · 원장 D-166 일부 바뀜 — 대표가 뉴스데스크 검수 때 기사마다 적는다 · 파일 이름은 "Photo=…"도)
 *   올림 = 원본 + 지면용 사본 `_d/` 긴 변 1600 + 작은 사본 `_t/` 긴 변 600 · 사본은 JPEG(jpg · png · webp · avif)
 *   csv 에 있는데 파일 없음      → 건너뜀(대표가 버린 그림)
 *   허락 밖 라이선스 → 출처 빈칸으로 올리고 보고 · 읽지 못한 그림(너무 작음 포함) → 올리지 않고 보고
 *   분야 폴더 바로 아래 그림 → 그 분야 이름 폴더(`news-default/kpop/kpop/` · id `kpop_kpop_{파일}`)
 *   맥이 저장한 자모 분리 한글 이름은 표준 한글로 읽는다(id · Storage 자리 · 기록)
 *   Firestore 에만 있고 지금 폴더에 없는 사진 → 지우지 않고 보고(내리려면 news-default-takedown.mjs)
 *
 * 같은 사진은 같은 id(`{분야}_{폴더 길(/ → ~)}_{파일 이름}`)라 다시 돌려도 겹치지 않는다(덮어씀).
 * 사진은 자르거나 고치지 않는다 — 사본은 크기만 줄인다(functions 의 resizeToJpegs — 먼저 `cd functions && npm run build`).
 *
 * 인증: 실서비스는 FIREBASE_ADMIN_SDK_KEY(서비스 계정 JSON 원문 또는 base64 · 기존 ops 스크립트와 같은 이름).
 *       시험은 FIRESTORE_EMULATOR_HOST + FIREBASE_STORAGE_EMULATOR_HOST(실서비스에 닿지 않는다).
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALLOWED_KEYWORDS, excludedFor, isSkippedDir, listCategoryFolders, nfc, parseCsv, photoDocFrom, photoIdOf, planFolder, storagePaths, summarize } from "./news-default-upload.lib.mjs";

const PROJECT = "worldcrown48";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dirArg = args.indexOf("--dir");
const DIR = dirArg >= 0 ? args[dirArg + 1] : join(root, "outputs", "news-default-candidates");
const onlyArg = args.indexOf("--only");
const ONLY = onlyArg >= 0 ? (args[onlyArg + 1] ?? "") : null;
const EMU = !!process.env.FIRESTORE_EMULATOR_HOST && !!process.env.FIREBASE_STORAGE_EMULATOR_HOST;

if (!existsSync(DIR)) {
  console.error(`후보 폴더가 없다: ${DIR} — --dir 로 자리를 알려 준다`);
  process.exit(1);
}

if (ONLY !== null && !ALLOWED_KEYWORDS[ONLY]) {
  console.error(`--only 뒤에 분야가 없다: "${ONLY}" (${Object.keys(ALLOWED_KEYWORDS).join(" · ")})`);
  process.exit(1);
}

const coreJs = join(root, "functions", "lib", "core", "entryImageCore.js");
if (!existsSync(coreJs)) {
  console.error("functions 가 빌드되지 않았다 — 먼저 `cd functions` 에서 `npm run build` 를 돌린다");
  process.exit(1);
}
const { resizeToJpegs } = createRequire(join(root, "functions", "package.json"))(coreJs);

// 대표가 빼라고 한 사진 — 다시 돌려도 올라가지 않게 저장소에 적어 둔다(지금은 없음 · 유튜브 로고 사진은 고를 수 있게 둔다 — 대표 2026-12-09).
const EXCLUDE = JSON.parse(readFileSync(join(here, "news-default-exclude.json"), "utf8"));

const subdirs = (d) => readdirSync(d).filter((n) => !n.startsWith(".") && statSync(join(d, n)).isDirectory());
/** 폴더 트리 — { files, dirs: { 이름: 트리 } } · 걷지 않는 폴더는 들어가지 않는다(listPhotoFolders 도 한 번 더 거른다). */
function treeOf(d) {
  const files = [];
  const dirs = {};
  for (const n of readdirSync(d)) {
    const full = join(d, n);
    if (statSync(full).isDirectory()) {
      if (!isSkippedDir(n)) dirs[n] = treeOf(full);
    } else files.push(n);
  }
  return { files, dirs };
}
/** 폴더 안의 출처.txt(맥 이름이어도) — 없으면 null. */
function sourcesTxtOf(folder, files) {
  const f = files.find((n) => nfc(n) === "출처.txt");
  return f ? readFileSync(join(folder, f), "utf8") : null;
}

// ── 1. 계획(파일을 읽어 사본까지 만들어 본다 — 읽지 못하는 그림을 미리 안다) ──
const plans = [];
const notCategory = [];
for (const catDir of subdirs(DIR)) {
  const category = nfc(catDir);
  if (ONLY !== null && category !== ONLY) continue;
  if (!ALLOWED_KEYWORDS[category]) {
    notCategory.push(catDir);
    continue;
  }
  for (const f of listCategoryFolders(category, treeOf(join(DIR, catDir)))) {
    const folder = f.dir ? join(DIR, catDir, f.dir) : join(DIR, catDir);
    const csvName = f.files.find((n) => nfc(n) === "_sources.csv");
    const rows = csvName ? parseCsv(readFileSync(join(folder, csvName), "utf8")) : [];
    const plan = planFolder({ category, keyword: f.keyword, rows, files: f.files, sourcesTxt: sourcesTxtOf(folder, f.files), exclude: excludedFor(EXCLUDE, category, f.keyword) });
    plan.unreadable = [];
    const ok = [];
    for (const u of plan.upload) {
      const bytes = readFileSync(join(folder, u.diskFile));
      try {
        ok.push({ ...u, bytes, copies: await resizeToJpegs(bytes) });
      } catch (e) {
        plan.unreadable.push(`${u.file}(${e?.code ?? "error"})`);
      }
    }
    plan.upload = ok;
    plans.push(plan);
  }
}
console.log(summarize(plans));
if (notCategory.length) console.log(`분야 폴더가 아니라 걷지 않음: ${notCategory.join(", ")}`);

// ── 2. 올리기 ──
if (!apply) {
  console.log("\n미리 보기만 했다. 실제로 올리려면 대표 허락 뒤 --apply.");
  process.exit(0);
}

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
const bucket = admin.storage().bucket();
const db = admin.firestore();
const ORIGIN = EMU ? `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}` : "https://firebasestorage.googleapis.com";
const publicUrl = (path, v) => `${ORIGIN}/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&v=${v}`;
const CACHE = "public,max-age=31536000";
const TYPE = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };

let done = 0;
const keep = new Set();
for (const plan of plans) {
  for (const u of plan.upload) {
    const p = storagePaths(plan.category, plan.keyword, u.file);
    const v = Date.now();
    const ext = u.file.split(".").pop().toLowerCase();
    await Promise.all([
      bucket.file(p.original).save(u.bytes, { resumable: false, metadata: { contentType: TYPE[ext] ?? "application/octet-stream", cacheControl: CACHE } }),
      bucket.file(p.display).save(u.copies.full, { resumable: false, metadata: { contentType: "image/jpeg", cacheControl: CACHE } }),
      bucket.file(p.thumb).save(u.copies.thumb, { resumable: false, metadata: { contentType: "image/jpeg", cacheControl: CACHE } }),
    ]);
    const doc = photoDocFrom({ category: plan.category, keyword: plan.keyword, row: u.row, credit: u.credit, file: u.file, url: publicUrl(p.display, v), thumbUrl: publicUrl(p.thumb, v), originalPath: p.original });
    await db.doc(`news_default_photos/${doc.photoId}`).set({ ...doc, uploadedAt: admin.firestore.FieldValue.serverTimestamp() });
    keep.add(photoIdOf(plan.category, plan.keyword, u.file));
    done += 1;
    if (done % 20 === 0) console.log(`  … ${done}장`);
  }
}
console.log(`올림: ${done}장`);

const stale = (await db.collection("news_default_photos").get()).docs.filter((d) => ONLY === null || d.get("category") === ONLY).map((d) => d.id).filter((id) => !keep.has(id));
if (stale.length) console.log(`Firestore 에만 있는 사진(지우지 않음 · 내리려면 news-default-takedown.mjs): ${stale.join(", ")}`);
