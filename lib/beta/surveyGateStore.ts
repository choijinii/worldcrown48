/**
 * surveyGateStore — 큰 안내 창(SurveyGateModal)의 열림과 "이 계정이 베타 신청을 했는가"를 화면 전체가 함께 본다 (BETA-GATE-3).
 *
 * 창은 최상위 틀(app/layout.tsx)에 한 번만 놓인다. 로그인 직후 게스트 판을 옮긴 뒤 화면이 크라운 카드 페이지로 넘어가도
 * (AuthProvider) 창이 사라지지 않아야 해서다 — 창을 단추 옆에 두면 페이지가 바뀔 때 같이 사라진다.
 *
 * 신청 여부는 계정(uid)마다 한 번만 서버에 묻고 기억한다. 묻는 중 · 실패는 모르는 채 — 단추는 신청 안 한 것으로
 * 다룬다(surveyGate.ts). "신청했다"는 이 탭에 남긴다(sessionStorage · 계정 uid 하나) — 신청 직후 화면이 새로 떠도
 * 다시 묻지 않고 설문이 바로 열린다. 로그인 표지가 아니다: 누가 로그인했는지는 언제나 Firebase 가 말한다.
 *
 * 서버에 묻는 때는 화면이 뜰 때가 아니라 **설문 단추에 손이 갈 때**(마우스를 올림 · 초점 · 손가락이 닿음 — SurveyLink)다.
 * 설문을 누르지 않는 팬의 화면에서는 아무것도 부르지 않는다.
 */
import { create } from "zustand";
import { checkBeta2Applied } from "./joinBeta2";

export type AppliedState = "applied" | "none";

interface SurveyGateState {
  appliedByUid: Record<string, AppliedState>;
  /** 큰 안내 창이 열려 있는가. [설문 참여하기]를 누른 때 · 로그인하고 돌아온 때에만 열린다. */
  open: boolean;
  openModal: () => void;
  closeModal: () => void;
  /** 그 계정의 신청 여부를 (아직 모르면) 서버에 한 번 묻는다. */
  ensureApplied: (uid: string) => void;
  markApplied: (uid: string) => void;
}

const inFlight = new Set<string>();

/** 이 탭에서 "신청했다"로 확인된 계정(uid). */
const APPLIED_UID_KEY = "wc48_beta2_applied_uid";

function rememberedApplied(): Record<string, AppliedState> {
  try {
    const uid = typeof window === "undefined" ? null : sessionStorage.getItem(APPLIED_UID_KEY);
    return uid ? { [uid]: "applied" } : {};
  } catch {
    return {};
  }
}

function rememberApplied(uid: string): void {
  try {
    sessionStorage.setItem(APPLIED_UID_KEY, uid);
  } catch {
    // 저장이 막힌 브라우저 — 이 화면이 살아 있는 동안만 기억한다.
  }
}

export const useSurveyGateStore = create<SurveyGateState>((set, get) => ({
  appliedByUid: rememberedApplied(),
  open: false,
  openModal: () => set({ open: true }),
  closeModal: () => set({ open: false }),
  ensureApplied: (uid) => {
    if (get().appliedByUid[uid] !== undefined || inFlight.has(uid)) return;
    inFlight.add(uid);
    void checkBeta2Applied()
      .then((applied) => {
        // 그 사이 자동 신청이 끝나 "applied" 로 적혔으면 덮어쓰지 않는다.
        if (get().appliedByUid[uid] === "applied") return;
        if (applied) rememberApplied(uid);
        set((s) => ({ appliedByUid: { ...s.appliedByUid, [uid]: applied ? "applied" : "none" } }));
      })
      .catch(() => {
        // 확인 실패 — 모르는 채로 둔다(다음에 손이 갈 때 다시 묻는다). 단추는 큰 안내 창 ②로 간다.
      })
      .finally(() => inFlight.delete(uid));
  },
  markApplied: (uid) => {
    rememberApplied(uid);
    set((s) => ({ appliedByUid: { ...s.appliedByUid, [uid]: "applied" } }));
  },
}));
