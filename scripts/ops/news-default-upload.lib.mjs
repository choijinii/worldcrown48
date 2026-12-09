/**
 * PRESS-1 PR 3 — 폴더 사진 올리기 · 내리기의 판단(순수 · 설계 5-6 · 5-3a). 파일 · 실서비스를 부르지 않는다.
 *
 * mjs 는 ts 공용 모듈(lib/news/articlePhoto.ts · articleDoc.ts)을 읽지 못하므로 같은 상수 · 규칙을 여기에 한 번 더 둔다.
 * 둘이 어긋나지 않는지는 lib/__tests__/ops/newsDefaultUpload.test.ts 가 맞대 본다.
 */

/** lib/news/articleDoc.ts PRESS_PHOTO_KEYWORDS 와 같다. */
export const ALLOWED_KEYWORDS = {
  kpop: ["default", "comeback", "chart", "reverse-run", "debut", "stage", "broadcast", "award", "concert", "fandom", "challenge"],
  creator: ["default", "record", "collab", "youtube", "sns", "cover", "revenue", "business", "event", "challenge"],
};

export const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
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

/** lib/news/articlePhoto.ts defaultPhotoId 와 같다. */
export const photoIdOf = (category, keyword, file) => `${category}_${keyword}_${file.replace(/\.[^.]+$/, "")}`;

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

export function planFolder({ category, keyword, rows, files, allowedKeywords, exclude = [] }) {
  const out = { category, keyword, upload: [], skippedNoFile: 0, noCsvRow: [], badLicense: [], excluded: [], badKeyword: false };
  const skip = new Set(exclude);
  const images = files.filter((f) => IMAGE_EXT.test(f) && !f.startsWith("."));
  if (!allowedKeywords.includes(keyword)) {
    out.badKeyword = true;
    return out;
  }
  const have = new Set(images);
  const seen = new Set();
  for (const row of rows) {
    if (!row.file || seen.has(row.file)) continue;
    seen.add(row.file);
    if (!have.has(row.file)) {
      out.skippedNoFile += 1;
      continue;
    }
    if (skip.has(row.file)) {
      out.excluded.push(row.file);
      continue;
    }
    if (!licenseOf(row.license, row.license_version)) {
      out.badLicense.push(row.file);
      continue;
    }
    out.upload.push({ file: row.file, row });
  }
  out.noCsvRow = images.filter((f) => !seen.has(f)).sort();
  return out;
}

/** csv 한 줄 → `news_default_photos/{photoId}` 문서(lib/news/articlePhoto.ts DefaultPhotoDoc 모양). */
export function photoDocFrom({ category, keyword, row, url, thumbUrl, originalPath }) {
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
  const dir = `news-default/${category}/${keyword}`;
  const id = photoIdOf(category, keyword, file);
  return { original: `${dir}/${file}`, display: `${dir}/_d/${id}.jpg`, thumb: `${dir}/_t/${id}.jpg` };
}

export function summarize(plans) {
  const lines = ["분야/키워드 | 올릴 것 | 건너뜀(파일 없음) | 보고"];
  let total = 0;
  const empty = [];
  for (const p of plans) {
    total += p.upload.length;
    const notes = [];
    if (p.badKeyword) notes.push("키워드 목록에 없는 폴더 — 통째로 올리지 않음");
    if (p.noCsvRow.length) notes.push(`csv 줄 없음: ${p.noCsvRow.join(", ")}`);
    if (p.excluded?.length) notes.push(`대표가 뺌: ${p.excluded.join(", ")}`);
    if (p.badLicense.length) notes.push(`허락 밖 라이선스: ${p.badLicense.join(", ")}`);
    if (p.unreadable?.length) notes.push(`읽지 못한 그림: ${p.unreadable.join(", ")}`);
    if (p.upload.length === 0 && !p.badKeyword) empty.push(`${p.category}/${p.keyword}`);
    lines.push(`${p.category}/${p.keyword} | ${p.upload.length} | ${p.skippedNoFile} | ${notes.join(" · ") || "-"}`);
  }
  lines.push(`합계 올릴 것: ${total}`);
  if (empty.length) lines.push(`빈 폴더(같은 분야 default 가 대신 들어감): ${empty.join(", ")}`);
  return lines.join("\n");
}

const sameFolder = (photos, category, keyword) =>
  photos.filter((p) => p.category === category && p.keyword === keyword).sort((a, b) => (a.photoId < b.photoId ? -1 : a.photoId > b.photoId ? 1 : 0));

function toArticlePhoto(d) {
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
 */
export function planTakedown({ photoId, photos, articles, revisions }) {
  // 기록이 이미 지워졌어도(앞 실행이 중간에 멈춤) 다시 돌릴 수 있게, 자리는 photoId("{분야}_{키워드}_{파일 이름}")에서도 읽는다.
  const [idCat = "", idKw = "", ...idRest] = String(photoId).split("_");
  const record = photos.find((p) => p.photoId === photoId) ?? null;
  const target = record ?? { category: idCat, keyword: idKw };
  const base = record ? record.file.replace(/\.[^.]+$/, "") : idRest.join("_");
  const rest = photos.filter((p) => p.photoId !== photoId);
  const replace = (x) => {
    const cat = x.category ?? target.category;
    const own = sameFolder(rest, cat, x.photo?.keyword ?? x.photoKeyword ?? target.keyword);
    const pick = own[0] ?? sameFolder(rest, cat, "default")[0] ?? null;
    return { slug: x.slug, photo: pick ? toArticlePhoto(pick) : null };
  };
  const uses = (x) => x.photo?.photoId === photoId;
  const dir = `news-default/${target.category}/${target.keyword}`;
  return {
    found: !!record,
    paths: [...(record?.originalPath ? [record.originalPath] : []), `${dir}/_d/${photoId}.jpg`, `${dir}/_t/${photoId}.jpg`],
    /** 원본 파일 자리의 앞머리 — 확장자가 무엇이든 이 앞머리로 지운다. */
    originalPrefix: `${dir}/${base}.`,
    articles: articles.filter(uses).map(replace),
    revisions: revisions.filter(uses).map(replace),
  };
}
