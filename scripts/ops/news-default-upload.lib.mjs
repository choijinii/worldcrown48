/**
 * PRESS-1 PR 3 — 폴더 사진 올리기 · 내리기의 판단(순수 · 설계 5-6 · 5-3a). 파일 · 실서비스를 부르지 않는다.
 *
 * mjs 는 ts 공용 모듈(lib/news/articlePhoto.ts · articleDoc.ts)을 읽지 못하므로 같은 상수 · 규칙을 여기에 한 번 더 둔다.
 * 둘이 어긋나지 않는지는 lib/__tests__/ops/newsDefaultUpload.test.ts 가 맞대 본다.
 *
 * NEWS-11 PR 2(원장 D-166) — 21개 밖의 폴더 · 폴더 안 폴더도 받는다. 출처 = ① 파일 이름 "사진=…" ② 폴더의 출처.txt 첫 줄
 * ③ _sources.csv(CC 라이선스) ④ 없으면 올리지 않고 "출처 없음"(→ 아래 대표 2026-12-21 로 바뀜). 맥이 저장한 자모 분리 이름은 표준 한글(NFC)로 읽는다.
 *
 * 대표 결정 2026-12-21(원장 D-166 일부 바뀜) — 출처로 거르지 않는다: ④ 셋 다 없거나 csv 라이선스가 허락 밖이면 **출처 빈칸으로 올리고**
 * "출처 빈칸"으로 보고한다(대표가 뉴스데스크 검수 때 기사마다 적는다 · 빈칸이면 발행 전 빨강). 파일 이름은 영어 "Photo=…"도 읽는다.
 * 분야 폴더 바로 아래 사진은 그 분야 이름 폴더(kpop · creator · celeb)로 받는다.
 */

/** lib/news/articleDoc.ts PRESS_PHOTO_KEYWORDS 와 같다. */
export const ALLOWED_KEYWORDS = {
  kpop: ["default", "comeback", "chart", "reverse-run", "debut", "stage", "broadcast", "award", "concert", "fandom", "challenge"],
  creator: ["default", "record", "collab", "youtube", "sns", "cover", "revenue", "business", "event", "challenge"],
  celeb: ["default"],
};

export const IMAGE_EXT = /\.(jpe?g|png|webp|avif)$/i;

/** 맥이 저장한 자모 분리 한글(NFD)을 표준 한글(NFC)로 — id · 폴더 이름 · 출처 글은 모두 이 모양으로. */
export const nfc = (s) => String(s ?? "").normalize("NFC");

/** 걷지 않는 폴더 — 점으로 시작 · 사본 폴더(_d · _t 등 밑줄로 시작) · 웹 페이지 저장 폴더(*_files). */
export const isSkippedDir = (name) => {
  const n = nfc(name);
  return n.startsWith(".") || n.startsWith("_") || n.endsWith("_files");
};

/**
 * 파일 이름의 출처 글 — "사진=…" · "사진 = …" · "Photo=…"(대소문자 상관없음) 뒤의 글. 맥 파인더가 "/"를 ":"로 저장한 것은 "/"로 되돌리고,
 * 끝의 일련번호(01 · 02 · "(2)" — 세 자리까지)는 뗀다. 네 자리 숫자(연도 등)는 남긴다. 없으면 null.
 */
export function creditFromFileName(file) {
  const base = nfc(file).replace(/\.[^.]+$/, "");
  const m = /(?:사진|photo)\s*=\s*(.*)$/i.exec(base);
  if (!m) return null;
  const t = m[1]
    .replace(/:/g, "/")
    .replace(/\s*\(\d+\)$/, "")
    .replace(/(?<!\d)[\s_-]*\d{1,3}$/, "")
    .trim();
  return t || null;
}

/** 출처.txt 의 첫 줄(BOM · 빈 줄 건너뜀). 없으면 null. */
function firstLine(txt) {
  if (typeof txt !== "string") return null;
  const line = nfc(txt.replace(/^\uFEFF/, ""))
    .split(/\r?\n/)
    .map((x) => x.trim())
    .find((x) => x !== "");
  return line || null;
}

/** 사진 한 장의 출처 — 파일 이름 → 출처.txt → csv 줄 → null(출처 없음). */
export function creditFor({ file, sourcesTxt, csvRow }) {
  const fromFile = creditFromFileName(file);
  if (fromFile) return { from: "file", credit: fromFile };
  const fromTxt = firstLine(sourcesTxt);
  if (fromTxt) return { from: "txt", credit: fromTxt };
  if (csvRow) return { from: "csv", row: csvRow };
  return null;
}

/**
 * 분야 폴더 아래 트리({ files, dirs: { 이름: 트리 } }) → 그림이 하나라도 있는 폴더 목록(깊이 우선 · 이름 순).
 * keyword = 분야 폴더에서의 길("라이징스타2027/유사랑_이즈나") · dir = 실제 디스크 이름 길(맥 이름 그대로 — 읽을 때 쓴다).
 */
export function listPhotoFolders(tree, prefix = "", dirPrefix = "") {
  const out = [];
  for (const name of Object.keys(tree?.dirs ?? {}).sort((a, b) => (nfc(a) < nfc(b) ? -1 : nfc(a) > nfc(b) ? 1 : 0))) {
    if (isSkippedDir(name)) continue;
    const node = tree.dirs[name];
    const keyword = prefix ? `${prefix}/${nfc(name)}` : nfc(name);
    const dir = dirPrefix ? `${dirPrefix}/${name}` : name;
    if ((node.files ?? []).some((f) => IMAGE_EXT.test(f) && !f.startsWith("."))) out.push({ keyword, dir, files: node.files });
    out.push(...listPhotoFolders(node, keyword, dir));
  }
  return out;
}
/** 분야 폴더 하나의 사진 폴더 목록 — 분야 폴더 바로 아래 그림은 그 분야 이름 폴더(keyword = 분야 · dir = "") 맨 앞에. */
export function listCategoryFolders(category, tree) {
  const own = (tree?.files ?? []).some((f) => IMAGE_EXT.test(f) && !f.startsWith("."));
  return [...(own ? [{ keyword: nfc(category), dir: "", files: tree.files }] : []), ...listPhotoFolders(tree)];
}
const CSV_HEAD = ["file", "title", "creator", "license", "license_version", "source", "landing_url", "query"];
const CC = "https://creativecommons.org";

/** lib/news/articlePhoto.ts licenseDisplay 와 같다(이름 · 주소만). 허락 밖이면 null. */
export function licenseOf(license, version) {
  const v = String(version ?? "").trim();
  switch (String(license ?? "").trim().toLowerCase()) {
    case "by":
      return { name: `CC BY ${v}`.trim(), url: `${CC}/licenses/by/${v}/` };
    case "by-sa":
      return { name: `CC BY-SA ${v}`.trim(), url: `${CC}/licenses/by-sa/${v}/` };
    case "cc0":
      return { name: "CC0", url: `${CC}/publicdomain/zero/1.0/` };
    case "pdm":
      return { name: "Public Domain", url: `${CC}/publicdomain/mark/1.0/` };
    default:
      return null;
  }
}

/** lib/news/articlePhoto.ts defaultPhotoId 와 같다 — 겹친 폴더의 "/"는 "~"(Firestore 문서 id 에 "/"를 못 쓴다). */
export const photoIdOf = (category, keyword, file) => `${category}_${nfc(keyword).replace(/\//g, "~")}_${nfc(file).replace(/\.[^.]+$/, "")}`;

/** `_sources.csv` 읽기 — 첫 글자 BOM · 큰따옴표 · "" · 칸 안의 쉼표와 줄바꿈 · CRLF. 머리 줄은 버린다. */
export function parseCsv(text) {
  const s = String(text ?? "").replace(/^﻿/, "");
  const records = [];
  let rec = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      rec.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i += 1;
      rec.push(cell);
      records.push(rec);
      rec = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || rec.length > 0) {
    rec.push(cell);
    records.push(rec);
  }
  return records
    .filter((r) => r.some((c) => c.trim() !== ""))
    .slice(1)
    .map((r) => Object.fromEntries(CSV_HEAD.map((k, i) => [k, r[i] ?? ""])));
}

/** 폴더 하나의 계획. */
/** 빼는 사진 목록(news-default-exclude.json · "{분야}/{키워드}/{파일}")에서 그 폴더의 파일 이름만. */
export function excludedFor(list, category, keyword) {
  const head = `${category}/${keyword}/`;
  return list.filter((x) => typeof x?.path === "string" && x.path.startsWith(head)).map((x) => x.path.slice(head.length));
}

/** @param {{ category: string, keyword: string, rows: Record<string, string>[], files: string[], sourcesTxt?: string | null, exclude?: string[] }} a */
export function planFolder({ category, keyword, rows, files, sourcesTxt = null, exclude = [] }) {
  const out = { category, keyword, upload: [], skippedNoFile: 0, noCredit: [], badLicense: [], excluded: [] };
  const skip = new Set(exclude.map(nfc));
  const images = files.filter((f) => IMAGE_EXT.test(f) && !f.startsWith("."));
  const have = new Map(images.map((f) => [nfc(f), f]));
  const byFile = new Map();
  for (const row of rows) {
    if (!row.file || byFile.has(nfc(row.file))) continue;
    byFile.set(nfc(row.file), row);
    if (!have.has(nfc(row.file))) out.skippedNoFile += 1;
  }
  for (const name of [...have.keys()].sort()) {
    const file = have.get(name);
    if (skip.has(name)) {
      out.excluded.push(name);
      continue;
    }
    const c = creditFor({ file, sourcesTxt, csvRow: byFile.get(name) ?? null });
    // 대표 2026-12-21 — 출처가 없거나 허락 밖 라이선스여도 출처 빈칸으로 올린다(보고만 한다).
    if (!c) {
      out.noCredit.push(name);
      out.upload.push({ file: name, diskFile: file, from: "none", credit: "" });
      continue;
    }
    if (c.from === "csv" && !licenseOf(c.row.license, c.row.license_version)) {
      out.badLicense.push(name);
      out.upload.push({ file: name, diskFile: file, from: "none", credit: "" });
      continue;
    }
    // file = 디스크 이름(읽을 때) · name = 표준 한글 이름(id · Storage 자리 · 기록).
    out.upload.push(c.from === "csv" ? { file: name, diskFile: file, from: "csv", row: c.row } : { file: name, diskFile: file, from: c.from, credit: c.credit });
  }
  return out;
}

/**
 * csv 한 줄(또는 NEWS-11 출처 글) → `news_default_photos/{photoId}` 문서(lib/news/articlePhoto.ts DefaultPhotoDoc 모양).
 * 출처 글 사진 = credit 칸 · CC 칸은 빈 글(지면은 "사진: {출처}" · 자동 첫 사진에는 고르지 않는다).
 */
/** @param {{ category: string, keyword: string, row?: Record<string, string> | null, credit?: string, file?: string, url: string, thumbUrl: string, originalPath: string }} a */
export function photoDocFrom({ category, keyword, row = null, credit = "", file = "", url, thumbUrl, originalPath }) {
  if (!row) {
    const name = nfc(file);
    return {
      photoId: photoIdOf(category, keyword, name),
      category,
      keyword: nfc(keyword),
      file: name,
      url,
      thumbUrl,
      originalPath,
      author: "",
      license: "",
      licenseVersion: "",
      licenseName: "",
      licenseUrl: "",
      sourcePageUrl: "",
      title: name.replace(/\.[^.]+$/, ""),
      source: "folder",
      credit: String(credit ?? "").trim(),
    };
  }
  const lic = licenseOf(row.license, row.license_version);
  if (!lic) throw new Error(`license not allowed: ${row.file} (${row.license})`);
  return {
    photoId: photoIdOf(category, keyword, row.file),
    category,
    keyword,
    file: row.file,
    url,
    thumbUrl,
    originalPath,
    author: row.creator ?? "",
    license: String(row.license).trim().toLowerCase(),
    licenseVersion: row.license_version ?? "",
    licenseName: lic.name,
    licenseUrl: lic.url,
    sourcePageUrl: row.landing_url ?? "",
    title: row.title ?? "",
    source: row.source ?? "",
  };
}

/** Storage 자리 — 원본 · 지면용 사본(_d) · 작은 사본(_t). */
export function storagePaths(category, keyword, file) {
  const dir = `news-default/${category}/${nfc(keyword)}`;
  const id = photoIdOf(category, keyword, file);
  return { original: `${dir}/${nfc(file)}`, display: `${dir}/_d/${id}.jpg`, thumb: `${dir}/_t/${id}.jpg` };
}

export function summarize(plans) {
  const lines = ["폴더 | 올릴 것 | 파일 이름 | 출처.txt | csv | 출처 빈칸 | 건너뜀(파일 없음) | 보고"];
  let total = 0;
  let noCredit = 0;
  const empty = [];
  for (const p of plans) {
    total += p.upload.length;
    noCredit += p.upload.filter((u) => u.from === "none").length;
    const by = (f) => p.upload.filter((u) => u.from === f).length;
    const notes = [];
    if (p.noCredit?.length) notes.push(`출처 빈칸: ${p.noCredit.join(", ")}`);
    if (p.excluded?.length) notes.push(`대표가 뺌: ${p.excluded.join(", ")}`);
    if (p.badLicense?.length) notes.push(`허락 밖 라이선스(출처 빈칸으로 올림): ${p.badLicense.join(", ")}`);
    if (p.unreadable?.length) notes.push(`읽지 못한 그림: ${p.unreadable.join(", ")}`);
    if (p.upload.length === 0) empty.push(`${p.category}/${p.keyword}`);
    lines.push(`${p.category}/${p.keyword} | ${p.upload.length} | ${by("file")} | ${by("txt")} | ${by("csv")} | ${by("none")} | ${p.skippedNoFile} | ${notes.join(" · ") || "-"}`);
  }
  lines.push(`합계 올릴 것: ${total} · 출처 빈칸: ${noCredit}`);
  if (empty.length) lines.push(`올릴 사진이 없는 폴더: ${empty.join(", ")}`);
  return lines.join("\n");
}

const sameFolder = (photos, category, keyword) =>
  photos.filter((p) => p.category === category && p.keyword === keyword).sort((a, b) => (a.photoId < b.photoId ? -1 : a.photoId > b.photoId ? 1 : 0));

function toArticlePhoto(d) {
  // lib/news/articlePhoto.ts toArticlePhoto 와 같다 — 출처 글 사진 · 출처 빈칸 사진(CC 라이선스 없음)은 credit · 안내 글 없음(isDefault false).
  const credit = typeof d.credit === "string" ? d.credit.trim() : "";
  if (credit || !String(d.licenseName ?? "").trim()) {
    return { url: d.url, author: "", licenseName: "", licenseUrl: "", sourcePageUrl: "", isDefault: false, kind: "folder", credit, thumbUrl: d.thumbUrl, photoId: d.photoId, keyword: d.keyword };
  }
  return {
    url: d.url,
    author: d.author,
    licenseName: d.licenseName,
    licenseUrl: d.licenseUrl,
    sourcePageUrl: d.sourcePageUrl,
    isDefault: true,
    kind: "folder",
    thumbUrl: d.thumbUrl,
    photoId: d.photoId,
    keyword: d.keyword,
  };
}

/**
 * 폴더 사진 한 장 내리기(권리자 요청 · D-83). 그 사진을 뺀 목록에서 기사 키워드 폴더 → default 폴더의 첫 사진으로 바꾸고,
 * 그것도 없으면 사진을 비운다(photo: null). 발행된 기사도 지면을 바로 바꾼다 — 고친 판을 거치지 않는다.
 * NEWS-11(D-167) — 본문 사진으로 쓰였으면 세 판 모두 같은 폴더의 다른 사진으로, 없으면 그 조각을 뺀다(default 로 바꾸지 않는다).
 * 돌려주는 기사 · 고친 판 줄 = { slug, photo?(첫 사진을 쓸 때만), body?(본문에 쓸 때만) }.
 */
export function planTakedown({ photoId, photos, articles, revisions }) {
  // 기록이 이미 지워졌어도(앞 실행이 중간에 멈춤) 다시 돌릴 수 있게, 자리는 photoId("{분야}_{폴더}_{파일 이름}" · 폴더의 "/"는 "~")에서도 읽는다.
  // (폴더 이름에 "_"가 든 새 폴더는 기록이 있어야 자리를 정확히 안다 — 기록은 파일을 지운 뒤에 지운다.)
  const [idCat = "", idKw = "", ...idRest] = String(photoId).split("_");
  const record = photos.find((p) => p.photoId === photoId) ?? null;
  const target = record ?? { category: idCat, keyword: idKw.replace(/~/g, "/") };
  const base = record ? record.file.replace(/\.[^.]+$/, "") : idRest.join("_");
  const rest = photos.filter((p) => p.photoId !== photoId);
  const firstPhoto = (x) => {
    const cat = x.category ?? target.category;
    const own = sameFolder(rest, cat, x.photo?.keyword ?? x.photoKeyword ?? target.keyword);
    const pick = own[0] ?? sameFolder(rest, cat, "default")[0] ?? null;
    return pick ? toArticlePhoto(pick) : null;
  };
  // 본문 사진은 그 사진 칸에 적힌 폴더를 먼저 본다 — 기록이 이미 지워졌고 폴더 이름에 "_"가 있어도 정확하다.
  const bodyPick = (b) => sameFolder(rest, target.category, b.photo?.keyword ?? target.keyword)[0] ?? null;
  const bodyUses = (body) => !!body && ["ko", "en", "es"].some((l) => (body[l] ?? []).some((b) => b?.type === "photo" && b.photo?.photoId === photoId));
  const newBody = (body) => {
    const out = { ...body };
    for (const l of ["ko", "en", "es"]) {
      if (!Array.isArray(body[l])) continue;
      out[l] = body[l].flatMap((b) => {
        if (b?.type !== "photo" || b.photo?.photoId !== photoId) return [b];
        const pick = bodyPick(b);
        return pick ? [{ ...b, photo: toArticlePhoto(pick) }] : [];
      });
    }
    return out;
  };
  const uses = (x) => x.photo?.photoId === photoId || bodyUses(x.body);
  const change = (x) => ({
    slug: x.slug,
    ...(x.photo?.photoId === photoId ? { photo: firstPhoto(x) } : {}),
    ...(bodyUses(x.body) ? { body: newBody(x.body) } : {}),
  });
  const dir = `news-default/${target.category}/${target.keyword}`;
  return {
    found: !!record,
    paths: [...(record?.originalPath ? [record.originalPath] : []), `${dir}/_d/${photoId}.jpg`, `${dir}/_t/${photoId}.jpg`],
    /** 원본 파일 자리의 앞머리 — 확장자가 무엇이든 이 앞머리로 지운다. */
    originalPrefix: `${dir}/${base}.`,
    articles: articles.filter(uses).map(change),
    revisions: revisions.filter(uses).map(change),
  };
}
