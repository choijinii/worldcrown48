/**
 * surveyGate — [설문 참여하기]를 눌렀을 때 무엇을 할지 고른다 (BETA-GATE-3 §3-1 · 대표 2026-12-10).
 *
 * 매치에 들어가는 길은 누구에게나 열려 있다. 베타 테스터가 되는 순간은 설문을 시작할 때다 — 그때 베타 신청을 하지 않은
 * 분에게만 큰 안내 창을 보여 준다. 창은 누른 사람에게만 뜬다(저절로 뜨지 않는다).
 *
 *   로그인 + 베타 신청 있음  → "open"         설문을 바로 새 창으로 연다(창 없음)
 *   로그인 + 베타 신청 없음  → "ask-join"     큰 안내 창 ②(로그인 됨) → 자동 베타 신청 → 설문
 *   로그인 안 함(익명 포함)  → "ask-sign-in"  큰 안내 창 ①(로그인 전) → 구글 로그인 → 자동 베타 신청 → 설문
 *   완주 화면 · 모집 마감 뒤 → "hidden"       단추를 그리지 않는다(BETA2_CLOSE_AT)
 *
 * 베타 신청을 한 사람 = 로그인 계정 메일이 신청 명단(beta2Applicants)에 있는 사람. 메일 칸에 메일을 적은 것만으로는
 * 로그인한 것으로 보지 않는다 — 남의 메일을 적을 수 있어서다. 신청 여부를 아직 모르면(확인 중 · 확인 실패) 신청 안 한
 * 것으로 본다: 창 ②의 자동 신청은 이미 신청한 분에게 아무것도 바꾸지 않는다.
 */
import { showRunSurvey } from "./survey";

export type SurveyAction = "hidden" | "open" | "ask-join" | "ask-sign-in";

/** 설문 단추가 놓인 자리. 완주 화면("run")만 모집 마감 뒤에 사라진다 — 나머지 자리는 그 화면이 스스로 닫는다. */
export type SurveyPlace = "run" | "other";

export interface SurveyGateInput {
  /** 구글 계정으로 로그인했는가(익명 계정은 로그인이 아니다). */
  signedIn: boolean;
  /** 로그인 계정의 메일이 베타 신청 명단에 있는가. 모르면 false. */
  applied: boolean;
  place?: SurveyPlace;
  closeAtMs?: number;
  nowMs?: number;
}

export function surveyAction(input: SurveyGateInput): SurveyAction {
  const { signedIn, applied, place = "other", closeAtMs, nowMs } = input;
  if (place === "run" && closeAtMs !== undefined && nowMs !== undefined && !showRunSurvey(closeAtMs, nowMs)) return "hidden";
  if (!signedIn) return "ask-sign-in";
  return applied ? "open" : "ask-join";
}

/** 창 ②의 계정 안내에 보이는 메일 — 앞 두 글자만 남긴다(ab***@gmail.com). 화면을 남이 봐도 주소가 다 드러나지 않게. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return "***";
  const local = email.slice(0, at);
  const keep = local.length > 2 ? 2 : 1;
  return `${local.slice(0, keep)}***${email.slice(at)}`;
}

/**
 * 구글 로그인이 다른 페이지로 다녀오는 길(팝업이 막힌 브라우저 · 아이폰 사파리)일 때 "설문을 시작하려던 중"을 기억하는 자리.
 * 탭 하나에만 남는 sessionStorage — 돌아오면 안내 창이 자동 베타 신청을 마치고 [설문 열기]를 보여 준 뒤 지운다.
 */
export const PENDING_SURVEY_KEY = "wc48_pending_survey";

/**
 * 베타 신청 직후 [구글로 로그인하기]로 넘어갈 때 적은 메일을 잠깐 기억하는 자리(§3-3). 구글 로그인 창에 그 메일을 미리
 * 골라 두고, 다른 계정으로 로그인했을 때 그 계정으로 한 번 더 자동 신청하는 데 쓴다. 탭 하나에만 남는 sessionStorage.
 */
export const APPLIED_HINT_KEY = "wc48_beta2_applied_hint";

/**
 * 랜딩 2차 베타 박스에서 신청을 마쳤지만 아직 로그인하지 않은 때 — 설문 링크 두 곳(마감 줄 아래 단추 · 로그인 버튼 아래 줄)을
 * 숨긴다(대표 2026-12-10 눈검사). 그때는 안내 문장과 [구글로 로그인하기] 하나만 보인다. 로그인이 끝나면 다시 보인다.
 * 신청 전의 박스(누구나 보는 박스)는 그대로다.
 */
export function hideSurveyUntilSignIn({ applied, signedIn }: { applied: boolean; signedIn: boolean }): boolean {
  return applied && !signedIn;
}
