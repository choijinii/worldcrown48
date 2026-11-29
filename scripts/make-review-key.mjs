#!/usr/bin/env node
/**
 * 유튜브 심사 전용 링크 만들기 (REVIEW-PASS-1).
 *
 * 비밀은 명령 줄에 쓰지 않고 환경 변수로 받는다(화면 · 셸 기록에 남지 않게 — pbpaste 로 넣는다):
 *   REVIEW_PASS_SECRET="$(pbpaste)" node scripts/make-review-key.mjs [일수=21] [--base https://…]
 *
 * 찍는 것 = 붙여 넣을 수 있는 전체 주소 한 줄. 열쇠 형식은 lib/launch/reviewPass.ts 와 같다:
 *   `<만료 ms>.<HMAC-SHA256("<만료 ms>", REVIEW_PASS_SECRET) base64url>`
 * 끄기 = Vercel 에서 REVIEW_PASS_SECRET 값을 바꾸고 다시 배포(그때까지 나간 링크가 전부 죽는다).
 */
import { createHmac } from "node:crypto";

const DEFAULT_DAYS = 21;
const DAY_MS = 86_400_000;

function fail(msg) {
  console.error(`make-review-key: ${msg}`);
  process.exit(1);
}

const args = process.argv.slice(2);
let base = "https://www.worldcrown48.com"; // 실서비스 정본 주소(www 없는 주소는 308 로 www 에 넘어간다)
const rest = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--base") base = args[++i] ?? fail("--base 뒤에 주소가 없습니다");
  else rest.push(args[i]);
}

const secret = process.env.REVIEW_PASS_SECRET ?? "";
if (!secret) fail("환경 변수 REVIEW_PASS_SECRET 이 비어 있습니다");

const days = rest[0] === undefined ? DEFAULT_DAYS : Number(rest[0]);
if (!Number.isInteger(days) || days < 1 || days > 90) fail("일수는 1~90 사이의 정수여야 합니다");

const expMs = Date.now() + days * DAY_MS;
const mac = createHmac("sha256", secret).update(String(expMs)).digest("base64url");
const url = new URL("/review", base);
url.searchParams.set("k", `${expMs}.${mac}`);
console.log(url.href);
