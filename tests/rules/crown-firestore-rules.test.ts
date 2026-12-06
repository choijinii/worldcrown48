/**
 * Firestore Rules — C-2 Crown Card (crown_cards collection).
 *
 * Runs against the emulator (CI: firebase emulators:exec; locally needs Java 21).
 * Posture (handoff 부록 B): crown_cards are written ONLY by onChampionConfirmed
 * (admin SDK). A Voter may read their OWN card and any `featured == true` card
 * (MVP-2 Hall of Fame); every client write is denied so a Champion can't be forged.
 */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { collection, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc, where } from "firebase/firestore";

const VOTER = "voter-uid";
const OTHER = "other-uid";

let testEnv: RulesTestEnvironment;

function card(voterUid = VOTER, featured = false) {
  return {
    id: `${voterUid}_t1`,
    voterUid,
    tournamentId: "t1",
    championContestantId: "c7",
    tournamentTitle: "Strikers of the Century",
    tournamentCategory: "FOOTBALL",
    imageUrl: "https://storage.example/crown-cards/t1/" + voterUid + ".png",
    format: "link",
    featured,
  };
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "wc48-crown-rules",
    firestore: {
      rules: readFileSync("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});
afterAll(async () => testEnv.cleanup());
beforeEach(async () => testEnv.clearFirestore());

describe("crown_cards — owner/featured read", () => {
  it("lets a Voter read their OWN Crown Card", async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `crown_cards/${VOTER}_t1`), card(VOTER));
    });
    const db = testEnv.authenticatedContext(VOTER).firestore();
    await assertSucceeds(getDoc(doc(db, `crown_cards/${VOTER}_t1`)));
  });

  it("DENIES reading another Voter's (non-featured) Crown Card", async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `crown_cards/${OTHER}_t1`), card(OTHER));
    });
    const db = testEnv.authenticatedContext(VOTER).firestore();
    await assertFails(getDoc(doc(db, `crown_cards/${OTHER}_t1`)));
  });

  it("lets anyone signed-in read a featured Crown Card (Hall of Fame)", async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `crown_cards/${OTHER}_t1`), card(OTHER, true));
    });
    const db = testEnv.authenticatedContext(VOTER).firestore();
    await assertSucceeds(getDoc(doc(db, `crown_cards/${OTHER}_t1`)));
  });

  it("DENIES an unauthenticated read", async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `crown_cards/${VOTER}_t1`), card(VOTER));
    });
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, `crown_cards/${VOTER}_t1`)));
  });
});

// LOCKER-1 PR C — 라커룸 "내 크라운 카드" 목록: 카드에 적힌 주인(voterUid)이 나면 목록으로 읽는다.
describe("crown_cards — 내 카드 목록(LOCKER-1 PR C)", () => {
  async function seed() {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `crown_cards/${VOTER}_t1`), { ...card(VOTER), createdAt: new Date(1) });
      await setDoc(doc(c.firestore(), `crown_cards/${VOTER}_t2_r2`), { ...card(VOTER), id: `${VOTER}_t2_r2`, createdAt: new Date(2) });
      await setDoc(doc(c.firestore(), `crown_cards/${OTHER}_t1`), { ...card(OTHER), createdAt: new Date(3) });
    });
  }

  it("내 카드만 고르는 목록(voterUid == 나 · 최근 것부터)은 허용", async () => {
    await seed();
    const db = testEnv.authenticatedContext(VOTER).firestore();
    const snap = await assertSucceeds(
      getDocs(query(collection(db, "crown_cards"), where("voterUid", "==", VOTER), orderBy("createdAt", "desc"), limit(24))),
    );
    expect(snap.docs.map((d) => d.id)).toEqual([`${VOTER}_t2_r2`, `${VOTER}_t1`]);
  });

  it("남의 카드를 고르는 목록은 거절", async () => {
    await seed();
    const db = testEnv.authenticatedContext(VOTER).firestore();
    await assertFails(getDocs(query(collection(db, "crown_cards"), where("voterUid", "==", OTHER))));
  });

  it("주인을 고르지 않은 전체 목록은 거절", async () => {
    await seed();
    const db = testEnv.authenticatedContext(VOTER).firestore();
    await assertFails(getDocs(query(collection(db, "crown_cards"), limit(5))));
  });

  it("내 카드 수 세기(같은 조건 count)는 허용 · 남의 카드 수는 거절", async () => {
    await seed();
    const db = testEnv.authenticatedContext(VOTER).firestore();
    const n = await assertSucceeds(getCountFromServer(query(collection(db, "crown_cards"), where("voterUid", "==", VOTER))));
    expect(n.data().count).toBe(2);
    await assertFails(getCountFromServer(query(collection(db, "crown_cards"), where("voterUid", "==", OTHER))));
  });

  it("로그인하지 않으면 내 카드 목록도 거절", async () => {
    await seed();
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDocs(query(collection(db, "crown_cards"), where("voterUid", "==", VOTER))));
  });
});

describe("crown_cards — no client write (admin SDK only)", () => {
  it("DENIES a Voter creating their own Crown Card (forgery block)", async () => {
    const db = testEnv.authenticatedContext(VOTER).firestore();
    await assertFails(setDoc(doc(db, `crown_cards/${VOTER}_t1`), card(VOTER)));
  });

  it("DENIES a Voter overwriting an existing Crown Card", async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `crown_cards/${VOTER}_t1`), card(VOTER));
    });
    const db = testEnv.authenticatedContext(VOTER).firestore();
    await assertFails(
      setDoc(doc(db, `crown_cards/${VOTER}_t1`), { ...card(VOTER), tournamentTitle: "hacked" }),
    );
  });
});

describe("CARD-NO-1 — 일련번호는 서버만 쓴다", () => {
  it("주인도 자기 카드의 번호 필드를 못 쓴다", async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), `crown_cards/${VOTER}_t1`), card(VOTER));
    });
    const db = testEnv.authenticatedContext(VOTER).firestore();
    await assertFails(updateDoc(doc(db, `crown_cards/${VOTER}_t1`), { serialNo: 1, serialLabel: "No. 26-0000001" }));
    await assertFails(setDoc(doc(db, `crown_cards/${VOTER}_t9`), { ...card(VOTER), serialYear: 26, serialNo: 1, serialGrade: "N", serialLabel: "No. 26N-0000001" }));
  });
  it("카운터(card_serials)는 브라우저가 읽지도 쓰지도 못한다", async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), "card_serials/2026"), { last: 7 });
    });
    const me = testEnv.authenticatedContext(VOTER).firestore();
    const guest = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(me, "card_serials/2026")));
    await assertFails(getDoc(doc(guest, "card_serials/2026")));
    await assertFails(setDoc(doc(me, "card_serials/2026"), { last: 0 }));
    await assertFails(setDoc(doc(me, "card_serials/2027"), { last: 0 }));
  });
});
