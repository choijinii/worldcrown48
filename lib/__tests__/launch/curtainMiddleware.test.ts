/**
 * CURTAIN-1 통합 — middleware 를 NextRequest 로 직접 불러 307 · Location · 허용 · 관리자 쿠키,
 * 그리고 기존 /admin noindex 가 그대로인지 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { config, middleware } from "@/middleware";
import { signBetaPass } from "@/lib/launch/betaPass";
import { signReviewKey } from "@/lib/launch/reviewPass";

const BEFORE = new Date("2026-11-20T00:00:00Z");
const AFTER = new Date("2026-12-10T01:00:00Z");
const SECRET = "mw-test-secret";
const REVIEW_SECRET = "mw-review-secret";
const DAY = 86_400_000;

function req(path: string, cookie?: string): NextRequest {
  return new NextRequest(`https://worldcrown48.com${path}`, {
    headers: cookie ? { cookie } : {},
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(BEFORE);
  vi.stubEnv("LAUNCH_CURTAIN", "on");
  vi.stubEnv("LAUNCH_AT", "");
  vi.stubEnv("BETA_PASS_SECRET", SECRET);
  vi.stubEnv("REVIEW_PASS_SECRET", REVIEW_SECRET);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("커튼 켜짐 — 막는 길", () => {
  for (const p of ["/", "/arena/abc", "/records", "/news/1", "/account"]) {
    it(`${p} → 307 /launch`, async () => {
      const res = (await middleware(req(p)));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("https://worldcrown48.com/launch");
    });
  }
  it("쿼리(utm · lang)를 그대로 넘긴다", async () => {
    const q = "?utm_source=x&utm_medium=social&utm_campaign=prelaunch&utm_content=dm_test";
    const res = (await middleware(req(`/${q}`)));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`https://worldcrown48.com/launch${q}`);
  });
});

describe("커튼 켜짐 — 여는 길", () => {
  for (const p of ["/launch", "/launch?lang=ko", "/policies/privacy", "/admin/lab", "/og.jpg", "/robots.txt", "/sitemap.xml"]) {
    it(`${p} → 그대로`, async () => {
      const res = (await middleware(req(p)));
      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });
  }
  it("관리자 쿠키 wc48_preview=1 → / 그대로", async () => {
    const res = (await middleware(req("/", "wc48_preview=1")));
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });
});

describe("커튼 꺼짐", () => {
  it("LAUNCH_CURTAIN=off → / 그대로", async () => {
    vi.stubEnv("LAUNCH_CURTAIN", "off");
    expect((await middleware(req("/"))).status).toBe(200);
  });
  it("런칭 시각이 지나면 → / 그대로", async () => {
    vi.setSystemTime(AFTER);
    expect((await middleware(req("/"))).status).toBe(200);
  });
  it("LAUNCH_AT 을 과거로 두면 → / 그대로", async () => {
    vi.stubEnv("LAUNCH_AT", "2026-11-01T00:00:00Z");
    expect((await middleware(req("/"))).status).toBe(200);
  });
});

describe("기존 /admin noindex 회귀 없음", () => {
  it("/admin/lab 에 X-Robots-Tag", async () => {
    expect((await middleware(req("/admin/lab"))).headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });
  it("공개 길에는 X-Robots-Tag 없음", async () => {
    expect((await middleware(req("/launch"))).headers.get("x-robots-tag")).toBeNull();
  });
});

describe("matcher — 모든 페이지 길에 돈다(정적 파일 제외)", () => {
  it("넓어진 matcher", async () => {
    expect(config.matcher).toEqual(["/((?!_next/static|_next/image|.*\\..*).*)"]);
  });
});

describe("BETA-PASS-1 — 통과증 쿠키 wc48_beta", () => {
  const passFor = (expMs: number, secret = SECRET) => signBetaPass("uid-1", expMs, secret);

  it("/beta 는 쿠키 없이 열린다 · noindex", async () => {
    const res = await middleware(req("/beta"));
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  for (const p of ["/", "/arena/abc", "/arena/abc/ranking"]) {
    it(`유효한 통과증 → ${p} 그대로`, async () => {
      const t = await passFor(BEFORE.getTime() + DAY);
      const res = await middleware(req(p, `wc48_beta=${t}`));
      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });
  }

  it("아무 값이나 심은 쿠키 → /launch", async () => {
    for (const v of ["1", "uid-1.99999999999999.AAAA", "garbage"]) {
      const res = await middleware(req("/", `wc48_beta=${v}`));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("https://worldcrown48.com/launch");
    }
  });

  it("다른 비밀로 서명한 통과증 → /launch", async () => {
    const t = await passFor(BEFORE.getTime() + DAY, "attacker-secret");
    expect((await middleware(req("/", `wc48_beta=${t}`))).status).toBe(307);
  });

  it("만료 지난 통과증 → /launch", async () => {
    const t = await passFor(BEFORE.getTime() - 1);
    expect((await middleware(req("/", `wc48_beta=${t}`))).status).toBe(307);
  });

  it("비밀 환경 변수가 비어 있으면 어떤 통과증도 → /launch", async () => {
    const t = await passFor(BEFORE.getTime() + DAY);
    vi.stubEnv("BETA_PASS_SECRET", "");
    expect((await middleware(req("/", `wc48_beta=${t}`))).status).toBe(307);
  });

  it("관리자 쿠키 동작은 그대로(통과증 없이도 통과)", async () => {
    expect((await middleware(req("/", "wc48_preview=1"))).status).toBe(200);
  });

  it("런칭 시각이 지나면 /beta → / (307 · 쿼리 그대로)", async () => {
    vi.setSystemTime(AFTER);
    const res = await middleware(req("/beta?lang=ko"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://worldcrown48.com/?lang=ko");
  });
});

describe("REVIEW-PASS-1 — /review?k=<열쇠> · 쿠키 wc48_review", () => {
  const keyFor = (expMs: number, secret = REVIEW_SECRET) => signReviewKey(expMs, secret);
  const HOME = "https://worldcrown48.com/";
  const LAUNCH = "https://worldcrown48.com/launch";

  it("맞는 열쇠 → 307 / (쿼리 뗌) · Set-Cookie 속성 전부 · noindex", async () => {
    const exp = BEFORE.getTime() + 21 * DAY;
    const k = await keyFor(exp);
    const res = await middleware(req(`/review?k=${k}&lang=ko`));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(HOME);
    const sc = res.headers.get("set-cookie") ?? "";
    expect(sc).toContain(`wc48_review=${k}`);
    expect(sc).toMatch(/Path=\//);
    expect(sc).toMatch(new RegExp(`Max-Age=${21 * DAY / 1000}`));
    expect(sc).toMatch(/SameSite=Lax/i);
    expect(sc).toMatch(/Secure/);
    expect(sc).toMatch(/HttpOnly/i);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("/review/ (끝 빗금)도 같은 처리", async () => {
    const k = await keyFor(BEFORE.getTime() + DAY);
    const res = await middleware(req(`/review/?k=${k}`));
    expect(res.headers.get("location")).toBe(HOME);
  });

  const bad: Array<[string, () => Promise<string>]> = [
    ["열쇠 없음", async () => "/review"],
    ["빈 k", async () => "/review?k="],
    ["한 글자 고친 열쇠", async () => {
      const k = await keyFor(BEFORE.getTime() + DAY);
      return `/review?k=${k.slice(0, -1)}${k.at(-1) === "A" ? "B" : "A"}`;
    }],
    ["만료 지난 열쇠", async () => `/review?k=${await keyFor(BEFORE.getTime() - 1)}`],
    ["베타 비밀로 서명한 열쇠", async () => `/review?k=${await keyFor(BEFORE.getTime() + DAY, SECRET)}`],
  ];
  for (const [name, path] of bad) {
    it(`${name} → 307 /launch · 쿠키 없음`, async () => {
      const res = await middleware(req(await path()));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(LAUNCH);
      expect(res.headers.get("set-cookie")).toBeNull();
    });
  }

  it("비밀 환경 변수가 비어 있으면 맞던 열쇠도 → /launch", async () => {
    const k = await keyFor(BEFORE.getTime() + DAY);
    vi.stubEnv("REVIEW_PASS_SECRET", "");
    expect((await middleware(req(`/review?k=${k}`))).headers.get("location")).toBe(LAUNCH);
  });

  for (const p of ["/", "/arena/abc", "/arena/abc/ranking", "/news/1", "/records"]) {
    it(`유효한 wc48_review → ${p} 그대로`, async () => {
      const k = await keyFor(BEFORE.getTime() + DAY);
      const res = await middleware(req(p, `wc48_review=${k}`));
      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });
  }

  it("손으로 심은 · 만료된 · 다른 비밀의 wc48_review → /launch", async () => {
    const values = [
      "1",
      "garbage",
      `${BEFORE.getTime() + DAY}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`,
      await keyFor(BEFORE.getTime() - 1),
      await keyFor(BEFORE.getTime() + DAY, SECRET),
    ];
    for (const v of values) {
      const res = await middleware(req("/", `wc48_review=${v}`));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(LAUNCH);
    }
  });

  it("커튼 꺼짐 → /review 는 / 로(열쇠 상관없음 · 쿠키 안 심음)", async () => {
    vi.stubEnv("LAUNCH_CURTAIN", "off");
    const res = await middleware(req(`/review?k=${await keyFor(BEFORE.getTime() + DAY)}`));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(HOME);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("런칭 시각이 지나면 → /review 는 / 로", async () => {
    vi.setSystemTime(AFTER);
    const res = await middleware(req("/review?k=whatever"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(HOME);
  });

  it("관리자 · 베타 쿠키 동작 그대로 · /admin noindex 그대로", async () => {
    expect((await middleware(req("/", "wc48_preview=1"))).status).toBe(200);
    const t = await signBetaPass("uid-1", BEFORE.getTime() + DAY, SECRET);
    expect((await middleware(req("/", `wc48_beta=${t}`))).status).toBe(200);
    expect((await middleware(req("/admin/lab"))).headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });
});

describe("LANDING-1 — /apply 는 신청 박스로 바로 간다", () => {
  const Q = "?utm_source=email&utm_medium=mail&lang=es";

  it("런칭 전 → 307 /launch#beta · 쿼리 그대로 · noindex", async () => {
    const res = await middleware(req(`/apply${Q}`));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`https://worldcrown48.com/launch${Q}#beta`);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("런칭 뒤 → 307 /#beta · 쿼리 그대로", async () => {
    vi.setSystemTime(AFTER);
    const res = await middleware(req(`/apply${Q}`));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`https://worldcrown48.com/${Q}#beta`);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("커튼이 꺼져 있어도 런칭 전이면 /launch#beta", async () => {
    vi.stubEnv("LAUNCH_CURTAIN", "off");
    const res = await middleware(req("/apply"));
    expect(res.headers.get("location")).toBe("https://worldcrown48.com/launch#beta");
  });

  it("2차 베타가 닫힌 뒤(런칭 뒤)에는 조각 없이 첫 화면으로", async () => {
    vi.setSystemTime(new Date("2026-12-31T00:00:00+09:00"));
    const res = await middleware(req(`/apply${Q}`));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`https://worldcrown48.com/${Q}`);
  });

  it("옛 마감(12/20) 다음 날에도 신청 박스로 간다 — 마감이 12/30 으로 늘었다(원장 D-169)", async () => {
    vi.setSystemTime(new Date("2026-12-21T00:00:00+09:00"));
    expect((await middleware(req("/apply"))).headers.get("location")).toBe("https://worldcrown48.com/#beta");
  });

  it("2차 베타만 닫힌 런칭 전에는 사전 등록 박스로", async () => {
    vi.stubEnv("BETA2_CLOSE_AT", "2026-11-01T00:00:00+09:00");
    const res = await middleware(req("/apply"));
    expect(res.headers.get("location")).toBe("https://worldcrown48.com/launch#preregister");
  });

  it("끝 슬래시 · 아래 길도 같다", async () => {
    expect((await middleware(req("/apply/"))).headers.get("location")).toBe("https://worldcrown48.com/launch#beta");
    expect((await middleware(req("/apply/now?lang=ko"))).headers.get("location")).toBe(
      "https://worldcrown48.com/launch?lang=ko#beta",
    );
  });

  it("들어올 때 붙은 조각(#)은 버리고 신청 박스 조각을 단다", async () => {
    const res = await middleware(req("/apply?lang=ko#somewhere"));
    expect(res.headers.get("location")).toBe("https://worldcrown48.com/launch?lang=ko#beta");
  });

  it("/applyx 는 /apply 가 아니다 — 커튼에 걸린다", async () => {
    const res = await middleware(req("/applyx"));
    expect(res.headers.get("location")).toBe("https://worldcrown48.com/launch");
  });

  it("옮긴 피치 /pitch 는 런칭 전 커튼에 걸리고, 런칭 뒤에는 열린다", async () => {
    const res = await middleware(req("/pitch?lang=en"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://worldcrown48.com/launch?lang=en");
    vi.setSystemTime(AFTER);
    expect((await middleware(req("/pitch"))).status).toBe(200);
  });
});
