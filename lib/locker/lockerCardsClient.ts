/**
 * lockerCardsClient — 라커룸 "내 크라운 카드" 읽기(LOCKER-1 PR C · 브라우저 · Playwright 로 시험).
 *
 * 목록 = crown_cards where voterUid == 나 · createdAt 최신순 · 24장씩(규칙 allow list voterUid · 색인
 * voterUid+createdAt). 카드 수 = 같은 조건 count(실패하면 null → 화면이 읽은 장수를 쓴다).
 * 엔트리 문서(contestants · 공개)는 id 마다 한 번만 읽는다. 대회 문서는 공유를 열 때만(캠페인 이름표).
 */
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import type { Contestant } from "@/lib/types/tournament";
import { LOCKER_CARDS_PAGE, toLockerCard, type LockerCard } from "./lockerCards";

export type CardCursor = QueryDocumentSnapshot | null;

export async function loadMyCards(
  uid: string,
  after: CardCursor,
): Promise<{ cards: LockerCard[]; cursor: CardCursor; done: boolean }> {
  const base = [where("voterUid", "==", uid), orderBy("createdAt", "desc")] as const;
  const q = after
    ? query(collection(getDb(), "crown_cards"), ...base, startAfter(after), limit(LOCKER_CARDS_PAGE))
    : query(collection(getDb(), "crown_cards"), ...base, limit(LOCKER_CARDS_PAGE));
  const snap = await getDocs(q);
  const cards: LockerCard[] = [];
  for (const d of snap.docs) {
    const c = toLockerCard(d.id, d.data() as Record<string, unknown>);
    if (c) cards.push(c);
  }
  return {
    cards,
    cursor: snap.docs[snap.docs.length - 1] ?? after,
    done: snap.docs.length < LOCKER_CARDS_PAGE,
  };
}

export async function countMyCards(uid: string): Promise<number | null> {
  try {
    const s = await getCountFromServer(query(collection(getDb(), "crown_cards"), where("voterUid", "==", uid)));
    return s.data().count;
  } catch {
    return null;
  }
}

type ChampionLike = Pick<Contestant, "name" | "nameI18n" | "media">;
const champions = new Map<string, Promise<ChampionLike | null>>();

/** 엔트리 문서 — 없거나 못 읽으면 null(이니셜 카드). */
export function loadChampion(id: string): Promise<ChampionLike | null> {
  let p = champions.get(id);
  if (!p) {
    p = getDoc(doc(getDb(), "contestants", id))
      .then((s) => (s.exists() ? (s.data() as ChampionLike) : null))
      .catch(() => null);
    champions.set(id, p);
  }
  return p;
}

/** 대회 캠페인 이름표 — 마감 · 숨김 대회는 규칙이 막으므로 null(캠페인 = 대회 id). */
export async function loadTournamentCampaign(id: string): Promise<{ campaignSlug?: string } | null> {
  try {
    const s = await getDoc(doc(getDb(), "tournaments", id));
    if (!s.exists()) return null;
    const slug = (s.data() as { campaignSlug?: unknown }).campaignSlug;
    return typeof slug === "string" && slug ? { campaignSlug: slug } : {};
  } catch {
    return null;
  }
}
