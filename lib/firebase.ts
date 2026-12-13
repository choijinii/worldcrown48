/**
 * Firebase initialisation — single source of truth.
 *
 * Reads `NEXT_PUBLIC_FIREBASE_*` env vars and initialises once (singleton).
 * Used by:
 *   - components/launch/FeaturedTournament   — Firestore read (`tournaments` where featured==true)
 *   - components/launch/WaitlistForm         — callable registerWaitlist (PRE-REG-1 · 로그인 없이)
 *   - components/policy/CookieConsentProvider — Anonymous Auth uid + Firestore I/O
 *   - lib/cookieConsent                       — Firestore reads/writes on cookieConsents
 *   - lib/analytics                           — getAnalytics on the client
 *
 * Required env vars (set in `.env.local` / Vercel project):
 *   NEXT_PUBLIC_FIREBASE_API_KEY
 *   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
 *   NEXT_PUBLIC_FIREBASE_PROJECT_ID
 *   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
 *   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
 *   NEXT_PUBLIC_FIREBASE_APP_ID
 *   NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID   (optional — only needed for Analytics)
 */

import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  setPersistence,
  signInAnonymously,
  signInWithCustomToken,
  type Auth,
  type User,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, type Functions } from "firebase/functions";
import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";

/**
 * IMAGE-1 PR 1 — 에뮬레이터 E2E 판(playwright.emulator.config.ts)에서만 켠다. 빌드 때 값이 박히는
 * NEXT_PUBLIC_ 변수라 실서비스 번들에서는 이 분기가 늘 꺼져 있다.
 */
export const USE_EMULATORS = process.env.NEXT_PUBLIC_USE_EMULATORS === "1";
const EMU_HOST = "127.0.0.1";
export const EMULATOR_PORTS = { auth: 9099, firestore: 8080, functions: 5001, storage: 9199 } as const;

/** 화면에 나가는 Storage 공개 주소의 앞부분(에뮬레이터면 에뮬레이터). */
export function storageOriginForClient(): string | undefined {
  return USE_EMULATORS ? `http://${EMU_HOST}:${EMULATOR_PORTS.storage}` : undefined;
}

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

let app: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (app) return app;
  if (getApps().length > 0) {
    app = getApp();
    return app;
  }
  if (!config.apiKey || !config.projectId) {
    throw new Error(
      "Firebase env vars missing. Set NEXT_PUBLIC_FIREBASE_API_KEY and NEXT_PUBLIC_FIREBASE_PROJECT_ID at minimum (see lib/firebase.ts)."
    );
  }
  app = initializeApp(config);
  return app;
}

let db: Firestore | null = null;

export function getDb(): Firestore {
  if (db) return db;
  const fbApp = getFirebaseApp();
  // Auto-detect long-polling: the default WebChannel transport intermittently
  // fails with "[code=unavailable] Could not reach Cloud Firestore backend" in
  // headless/CI browsers and behind some proxies. Auto-detect keeps WebChannel
  // where it works and falls back to long-polling where it doesn't — safe for
  // production, and what makes the Arena load reliably under Playwright/CI.
  try {
    db = initializeFirestore(fbApp, {
      // Force long-polling: auto-detect still hit "[code=unavailable] Could not
      // reach Cloud Firestore backend" in headless CI (the detection round-trip
      // itself fails over WebChannel). Forcing skips WebChannel entirely.
      experimentalForceLongPolling: true,
    });
  } catch {
    // Already initialized (HMR / a prior getFirestore call) — reuse it.
    db = getFirestore(fbApp);
  }
  if (USE_EMULATORS) {
    try {
      connectFirestoreEmulator(db, EMU_HOST, EMULATOR_PORTS.firestore);
    } catch {
      /* 이미 연결됨(HMR) */
    }
  }
  return db;
}

let auth: Auth | null = null;
let persistenceReady: Promise<void> | null = null;

/**
 * AUTH-TAB-FIX (2026-12-11) — 브라우저에서는 로그인 정보를 처음부터 localStorage 에서 읽는다.
 *
 * 전에는 `getAuth()`(IndexedDB 먼저) 뒤에 `setPersistence(localStorage)`를 불렀다. 그러면 탭을 열 때마다 도구가
 * 로그인 정보를 localStorage → IndexedDB 로 옮기고, 서버에 계정을 확인한 뒤(accounts:lookup), 다시 localStorage 로
 * 되돌렸다. 그 사이에 먼저 열려 있던 탭이 보관함을 들여다보면 localStorage 가 비어 있어 "로그아웃됐다"고 읽었다 —
 * 로그인이 잠깐 풀렸다 붙으면서 관리자 화면이 처음 상태로 다시 그려졌다(e2e/emulator/auth-second-tab.spec.ts).
 *
 * localStorage 를 맨 앞에 두면 옮길 일이 없다. IndexedDB 를 뒤에 둔 것은 옮기던 도중에 탭을 닫은 사람의 로그인을
 * 한 번 되가져오기 위해서다. 팝업 · 리다이렉트 로그인 처리기는 `getAuth()`가 넣던 것과 같다.
 * 서버(SSR)와, 이미 만들어진 경우(개발 중 새로 고침)에는 `getAuth()` 그대로.
 */
function createAuth(app: FirebaseApp): Auth {
  if (typeof window === "undefined") return getAuth(app);
  try {
    return initializeAuth(app, {
      persistence: [browserLocalPersistence, indexedDBLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export function getAuthInstance(): Auth {
  if (auth) return auth;
  auth = createAuth(getFirebaseApp());
  if (USE_EMULATORS) {
    connectAuthEmulator(auth, `http://${EMU_HOST}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
    // 에뮬레이터 E2E 만 — 시험이 만든 토큰으로 관리자 계정에 들어간다(e2e/emulator/helpers.ts).
    if (typeof window !== "undefined") {
      const a = auth;
      (window as unknown as { __wc48SignIn?: (token: string) => Promise<unknown> }).__wc48SignIn = (token) =>
        signInWithCustomToken(a, token);
    }
  }
  // Handoff §9 trap 7 — persistence must be applied to the Auth instance
  // BEFORE signInWithPopup so the resulting session survives a tab close.
  // We fire-and-cache here so it's idempotent across the app and any caller
  // that needs to gate on completion can await ensureAuthReady().
  if (typeof window !== "undefined" && !persistenceReady) {
    persistenceReady = setPersistence(auth, browserLocalPersistence).catch(
      (err) => {
        if (process.env.NODE_ENV !== "production") {
          console.warn("[Auth] setPersistence failed:", err);
        }
      },
    );
  }
  return auth;
}

export function ensureAuthReady(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  getAuthInstance();
  return persistenceReady ?? Promise.resolve();
}

let functions: Functions | null = null;

/**
 * Functions client for callable hashIp().
 *
 * Region defaults to `asia-northeast3` (Seoul) to match the
 * `setGlobalOptions({ region: 'asia-northeast3' })` in functions/src/index.ts.
 * Override with NEXT_PUBLIC_FIREBASE_FUNCTIONS_REGION if the deployment
 * region changes.
 */
export function getFunctionsInstance(): Functions {
  if (functions) return functions;
  const region = process.env.NEXT_PUBLIC_FIREBASE_FUNCTIONS_REGION || "asia-northeast3";
  functions = getFunctions(getFirebaseApp(), region);
  if (USE_EMULATORS) connectFunctionsEmulator(functions, EMU_HOST, EMULATOR_PORTS.functions);
  return functions;
}

let storage: FirebaseStorage | null = null;

/**
 * Storage client for C-2 Crown Card assets.
 *
 * Bucket comes from `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` (already in the config
 * above). The client only ever READS Crown Card PNGs via the SDK (getDownloadURL
 * avoids the Storage CORS constraint — handoff §9 trap 8); writes are admin-SDK
 * only (onChampionConfirmed), enforced by storage.rules.
 */
export function getStorageInstance(): FirebaseStorage {
  if (storage) return storage;
  storage = getStorage(getFirebaseApp());
  if (USE_EMULATORS) connectStorageEmulator(storage, EMU_HOST, EMULATOR_PORTS.storage);
  return storage;
}

/**
 * 지금 브라우저에 이미 있는 사용자(구글 로그인 또는 예전에 만든 익명 계정)를 돌려준다.
 * **새 익명 계정은 절대 만들지 않는다** (ANON-1, 2026-10-04 대표 결정 — 제안 1).
 *
 * 쓰는 곳: 쿠키 동의 부품의 첫 화면 판단. 예전에는 여기서 `ensureAnonymousUid()` 를 불러
 * 아무 페이지나 열기만 해도 익명 계정이 하나씩 생겼다(검색 로봇·자동 테스트 브라우저 포함).
 * 서버(window 없음)에서는 null.
 */
export async function getExistingUser(): Promise<User | null> {
  if (typeof window === "undefined") return null;
  const a = getAuthInstance();
  await ensureAuthReady();
  await a.authStateReady();
  return a.currentUser;
}

/**
 * Resolve a uid for the current visitor, signing in anonymously if needed.
 *
 * ANON-1 (2026-10-04): 익명 계정을 **만들어도 되는 곳은 셋뿐**이다 —
 * ① 쿠키 동의를 저장할 때(버튼을 누른 순간) ② 아레나 입장 ③ 크라운 카드(챔피언) 페이지 입장.
 * 그 밖의 파일에서 이 함수를 부르면 `lib/__tests__/auth/anonCreationSites.test.ts` 가 막는다.
 *
 * Handoff §9 trap 9: the consent record needs a uid even before the visitor
 * has logged in. Firebase Anonymous Auth gives us a stable per-device uid
 * that can later be linked to a real account if the user signs up.
 *
 * Returns a Promise that resolves with the User once Auth is ready. On the
 * server (no window) this returns null — callers must guard.
 */
export async function ensureAnonymousUid(): Promise<User | null> {
  if (typeof window === "undefined") return null;
  const a = getAuthInstance();
  await ensureAuthReady();
  // authStateReady() (Firebase Web SDK v9.6+) resolves once the SDK has
  // finished the initial determination of auth state from persistence.
  // Without this gate, the signInAnonymously below races against the
  // cached-session restore on cold loads — if anonymous wins, a real
  // signed-in user is silently replaced by an anonymous one. (D-1.1 E2E
  // surfaced this; same race can hit real users on a cold page load.)
  await a.authStateReady();
  if (a.currentUser) return a.currentUser;
  const cred = await signInAnonymously(a);
  return cred.user;
}
