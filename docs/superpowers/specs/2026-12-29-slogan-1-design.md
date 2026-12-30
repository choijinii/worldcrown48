# SLOGAN-1 — 사이트 구호 하나로 (짧은 설계 · 대표 승인 2026-12-29)

**왜**: 예전 구호가 좋지 않았고, 한 구호를 꾸준히 써야 기억된다. 2027-03-29 까지 3개월 고정(쪽지 D-185).

**정해진 글자(대표 확정)**
- 구호: ko "최애를 고르는 아레나! 월드크라운48!" · en "Pick your fave! WorldCrown48!" · es "¡Elige tu favorito! ¡WorldCrown48!"
- 탭 제목: ko "월드크라운48 — 최애를 고르는 아레나!" · en "WorldCrown48 — Pick your fave!" · es "WorldCrown48 — ¡Elige tu favorito!"
- 미리보기 글(meta · og · twitter 같은 글 · 대표 승인 2026-12-29):
  ko "최애를 고르는 아레나! 월드크라운48! 전 세계 팬과 함께 엔트리 48개 가운데 하나를 골라 Champion에게 왕관을 씌우세요."
  en "Pick your fave! WorldCrown48! The global fan arena — crown your Champion."
  es "¡Elige tu favorito! ¡WorldCrown48! La arena global de fans: corona a tu Champion."

**방법들**
- (고름) 글자를 `lib/landing/slogan.ts` 한 곳에 두고, 화면 큰 제목은 MESSAGES `landing.intro.tagline`, 탭 제목·미리보기는 `landingMetadata(lang)` 이 만든다. `/` 와 `/launch` 페이지가 `generateMetadata` 로 `?lang=` 을 읽는다.
- (안 고름) 브라우저에서 document.title 을 바꾸기 — 검색·공유 미리보기는 서버 HTML 만 보므로 meta 는 못 바꾼다.
- (안 고름) 언어 쿠키로 서버에서 언어 정하기 — 지금 사이트는 언어를 브라우저에서 정한다(쿠키 없음). 새 구조라 범위 밖.

**한계(보고)**: 주소에 `?lang=` 이 없으면 탭 제목·미리보기는 영어. 화면 큰 제목은 지금처럼 브라우저 언어를 따른다.

**범위**: 옛 구호 4개 글자 그대로 3곳 + 대문자 "WHO RULES THE WORLD?" 2곳(/beta 바닥 줄은 새 구호 ko, 안 쓰는 MESSAGES 키 `launch.hero.line1·2` 는 지움). "48 contestants, one crown"(피치 소개)은 목록 밖이라 그대로. docs/ · marketing/ · _archive/ · outputs/ 옛 기록 그대로. 다른 문구·배치·디자인·배너 그대로.
