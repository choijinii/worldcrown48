/**
 * LOCKER-1 PR A — 라커룸 문구는 대표 승인본 글자 그대로(지시서 §5 부록 A · 부록 B).
 * 표시 이름 안내 = 대표 2026-11-30 수정본. 금지 낱말: 표 · 투표 · 참가자 · 후보자 · 48명 · FIFA.
 */
import { describe, expect, it } from "vitest";
import { MESSAGES, type MessageKey } from "@/lib/i18n/messages";

const APPROVED: Record<string, [string, string, string]> = {
  // 부록 A (PR A 몫)
  "locker.profile.title": ["내 프로필", "My profile", "Mi perfil"],
  "locker.profile.nameLabel": ["표시 이름", "Display name", "Nombre visible"],
  "locker.profile.nameHint": ["라커룸에서 쓰는 내 이름이에요.", "This is your name in the Locker Room.", "Es tu nombre en el Locker Room."],
  "locker.profile.categoriesLabel": ["관심 카테고리", "Favorite categories", "Categorías favoritas"],
  "locker.profile.categoriesHint": [
    "좋아하는 카테고리를 골라 주세요. 여러 개 골라도 돼요.",
    "Pick the categories you love. You can choose more than one.",
    "Elige las categorías que te gustan. Puedes elegir varias.",
  ],
  "locker.save": ["저장", "Save", "Guardar"],
  "locker.profile.complete": ["개인 설정을 마쳤어요", "Profile complete", "Perfil completo"],
  "locker.news.title": ["관심 카테고리 뉴스", "News for you", "Noticias para ti"],
  // 부록 A (PR B 몫) · 배지 이름 · 부록 B 젬 2줄
  "locker.completed.title": ["완주 기록", "Completed", "Completadas"],
  "locker.completed.count": ["{n}번 완주", "{n} entries", "{n} participaciones"],
  "locker.badge.next": ["다음 배지: {badge} · {n}번 남음", "Next badge: {badge} · {n} to go", "Próxima insignia: {badge} · faltan {n}"],
  "locker.badge.amberExtra": [
    "+ 내가 만든 대회 중 1,000번 이상 완주된 대회 20개",
    "+ 20 of your tournaments completed 1,000+ times",
    "+ 20 de tus torneos completados más de 1.000 veces",
  ],
  "locker.badges.title": ["내 배지", "My badges", "Mis insignias"],
  "locker.badges.none": [
    "100번 완주하면 첫 배지를 받아요.",
    "Complete 100 entries to earn your first badge.",
    "Completa 100 participaciones para ganar tu primera insignia.",
  ],
  "locker.badge.congrats": ["축하해요! {badge}을 받았어요.", "Congratulations! You earned the {badge}.", "¡Felicidades! Ganaste la {badge}."],
  "locker.badge.turquoise": ["터쿼이즈 크라운", "Turquoise Crown", "Corona Turquesa"],
  "locker.badge.crimson": ["크림슨 크라운", "Crimson Crown", "Corona Carmesí"],
  "locker.badge.amber": ["앰버 크라운", "Amber Crown", "Corona Ámbar"],
  "locker.badge.navy": ["네이비 크라운", "Navy Crown", "Corona Marino"],
  "locker.gems.title": ["내 젬 · 토너먼트 만들기", "My Gems · Create a tournament", "Mis Gems · Crear un torneo"],
  "locker.gems.soon": ["크라운 젬은 곧 열려요.", "Crown Gems are coming soon.", "Las Crown Gems llegarán pronto."],
  "locker.gems.soonDesc": ["10번 완주하면 첫 젬을 받아요.", "Complete 10 entries to earn your first Gem.", "Completa 10 participaciones para ganar tu primera Gem."],
  // 부록 B
  "locker.settings.open": ["설정 수정", "Edit settings", "Editar ajustes"],
  "locker.settings.title": ["계정 설정", "Account settings", "Ajustes de la cuenta"],
  "locker.settings.email": ["이메일", "Email", "Correo electrónico"],
  "locker.privacy.title": ["개인정보", "Privacy", "Privacidad"],
  "locker.cookie.label": ["쿠키 동의", "Cookie consent", "Consentimiento de cookies"],
  "locker.cookie.change": ["바꾸기", "Change", "Cambiar"],
  "locker.cookie.alwaysOn": ["항상 켜짐", "Always on", "Siempre activas"],
  "locker.cookie.on": ["켜짐", "On", "Activadas"],
  "locker.cookie.off": ["꺼짐", "Off", "Desactivadas"],
  "locker.cookie.lastSaved": ["마지막 저장: {date}", "Last saved: {date}", "Último guardado: {date}"],
  "locker.newsEmail.label": ["소식 메일", "News emails", "Correos de novedades"],
  "locker.newsEmail.desc": ["새 대회 · 소식을 메일로 받기", "Get new tournaments and news by email", "Recibir nuevos torneos y novedades por correo"],
  "locker.myData.label": ["내 정보 보기", "View my data", "Ver mis datos"],
  "locker.myData.view": ["보기", "View", "Ver"],
  "locker.myData.title": ["내 정보", "My data", "Mis datos"],
  "locker.myData.desc": [
    "월크48에 저장된 내 정보예요.",
    "This is the data WorldCrown48 keeps about you.",
    "Estos son los datos que WorldCrown48 guarda sobre ti.",
  ],
  "locker.myData.joined": ["가입한 날", "Joined", "Fecha de registro"],
  "locker.myData.consentSaved": ["동의를 저장한 날", "Consent saved", "Consentimiento guardado"],
  "locker.logout": ["로그아웃", "Log out", "Cerrar sesión"],
  // [계정 삭제] 버튼 — 대표 승인 2026-11-30(누르면 지금의 삭제 창 그대로)
  "locker.delete": ["계정 삭제", "Delete account", "Eliminar cuenta"],
  "locker.logout.confirm": ["로그아웃할까요?", "Log out?", "¿Cerrar sesión?"],
  "locker.cancel": ["취소", "Cancel", "Cancelar"],
  "locker.close": ["닫기", "Close", "Cerrar"],
  "locker.photo.upload": ["사진 올리기", "Upload photo", "Subir foto"],
  "locker.photo.change": ["사진 바꾸기", "Change photo", "Cambiar foto"],
  "locker.photo.remove": ["사진 지우기", "Remove photo", "Quitar foto"],
  // LOCKER-FIX-2 — 사진 실패 안내 세 줄(대표 승인 2026-12-09)
  "locker.photo.tooBig": ["20MB 이하 사진만 올릴 수 있어요.", "Photos must be 20MB or smaller.", "Las fotos deben pesar 20MB o menos."],
  "locker.photo.badType": ["jpg · png · webp 사진만 올릴 수 있어요.", "Only jpg, png, or webp photos can be uploaded.", "Solo se pueden subir fotos jpg, png o webp."],
  "locker.photo.failed": [
    "사진을 올리지 못했어요. 잠시 뒤 다시 해 주세요.",
    "We couldn't upload your photo. Please try again in a moment.",
    "No pudimos subir tu foto. Inténtalo de nuevo en un momento.",
  ],
  "locker.name.rule": ["2~24자 · 한글, 영문, 숫자만 쓸 수 있어요.", "2–24 characters · letters and numbers only.", "2–24 caracteres · solo letras y números."],
  "locker.name.short": ["2자 이상 써 주세요.", "Please use at least 2 characters.", "Usa al menos 2 caracteres."],
  "locker.guest.signInTitle": ["로그인하고 내 라커룸을 열어 보세요", "Sign in to open your Locker Room", "Inicia sesión para abrir tu Locker Room"],
  "locker.guest.signInDesc": [
    "완주 기록 · 배지 · 크라운 카드를 한곳에서 볼 수 있어요.",
    "See your completions, badges and Crown Cards in one place.",
    "Ve tus participaciones, insignias y Crown Cards en un solo lugar.",
  ],
  "locker.guest.relogin": [
    "로그인이 풀렸나요? 같은 구글 계정으로 다시 로그인하면 배지 · 완주 기록 · 크라운 카드가 그대로 있어요.",
    "Signed out? Sign in again with the same Google account and your badges, completions and Crown Cards will still be here.",
    "¿Se cerró tu sesión? Vuelve a entrar con la misma cuenta de Google y tus insignias, participaciones y Crown Cards seguirán aquí.",
  ],
  "locker.zero.hint": [
    "기록이 보이지 않나요? 전에 쓰던 구글 계정이 맞는지 확인해 주세요.",
    "Can't see your records? Check that this is the Google account you used before.",
    "¿No ves tus registros? Comprueba que es la cuenta de Google que usabas antes.",
  ],
  "locker.zero.otherAccount": ["다른 계정으로 로그인", "Sign in with another account", "Entrar con otra cuenta"],
  "locker.zero.lostAccount": [
    "구글 계정을 쓸 수 없게 되었다면 hello@worldcrown48.com 으로 알려 주세요.",
    "If you can no longer use your Google account, let us know at hello@worldcrown48.com.",
    "Si ya no puedes usar tu cuenta de Google, avísanos en hello@worldcrown48.com.",
  ],
};

describe("라커룸 문구 — 승인본 글자 그대로(3언어)", () => {
  for (const [key, [ko, en, es]] of Object.entries(APPROVED)) {
    it(key, () => {
      expect(MESSAGES[key as MessageKey]).toEqual({ ko, en, es });
    });
  }
});

describe("라커룸 문구 — 금지 낱말 없음", () => {
  it("표 · 투표 · 참가자 · 후보자 · 48명 · FIFA", () => {
    for (const key of Object.keys(MESSAGES).filter((k) => k.startsWith("locker."))) {
      const m = MESSAGES[key as MessageKey] as { ko: string; en: string; es?: string };
      for (const s of [m.ko, m.en, m.es ?? ""]) {
        // '표시'(display)는 승인 낱말 — 그 밖의 '표'(투표 포함)를 막는다.
        expect(s, key).not.toMatch(/표(?!시)|참가자|후보자|48명|FIFA/);
      }
    }
  });
});
