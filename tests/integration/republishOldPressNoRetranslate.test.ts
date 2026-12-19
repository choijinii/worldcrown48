/**
 * 통합 — 2026-12-19 이름 고침(원장 D-168 보충): 고친 판 → [다시 발행] 작업본(revisionWorkDoc) → 비교 기준(translationBase) →
 * 번역할지(needsTranslation) → 사진 자리 맞추기(photoSynced)를 실제 d138a6 모양(translatedKo 없는 옛 외신)으로 한 줄로 잇는다.
 *   · 사진만 넣은 고친 판 = 번역하지 않음 · 대표가 넣은 스페인어 제목 · RESCENE · Won-i 그대로
 *   · 한국어 글자를 고친 고친 판 = 번역함
 */
import { describe, expect, it } from "vitest";
import { revisionWorkDoc } from "@/lib/news/articleRevision";
import { needsTranslation, photoSynced, translationBase } from "@/lib/news/translateOnPublish";
import type { ArticleBlock } from "@/lib/news/articleDoc";

const ES_TITLE = "'안녕하세요원이입니다잘부탁드립니다', el canal de YouTube más popular de Corea en 2026";
const lead = (text: string) => ({ type: "lead", text }) as ArticleBlock;
const para = (text: string) => ({ type: "paragraph", text }) as ArticleBlock;
const photo = { type: "photo", photo: { url: "https://firebasestorage.googleapis.com/v0/b/b/o/news-photos%2Farticles%2F20261210-d138a6%2Fbody-1.jpg?alt=media", kind: "upload", credit: "유튜브 코리아" } } as unknown as ArticleBlock;

const article = {
  slug: "20261210-d138a6",
  status: "published",
  origin: "cron_press",
  title: { ko: "안녕하세요원이입니다, 2026년 한국 유튜브 최고 인기 크리에이터 1위", en: "'안녕하세요원이입니다잘부탁드립니다' Named Top Korean YouTube Creator of 2026", es: ES_TITLE },
  subhead: { ko: "리센느 원이의 개인 채널이 1위에 올랐다", en: "YouTube ranked RESCENE member Won-i's personal channel first", es: "El canal personal de Won-i de RESCENE fue el primero" },
  body: {
    ko: [lead("구독자 수가 공개됐다."), para("이 채널은 리센느 멤버 원이의 개인 채널이다."), para("리센느는 4개 부문에 올랐다.")],
    en: [lead("A list was released."), para("The channel belongs to Won-i, a member of RESCENE."), para("RESCENE appeared in all four categories.")],
    es: [lead("Se publicó una lista."), para("El canal pertenece a Won-i, miembro de RESCENE."), para("RESCENE apareció en las cuatro categorías.")],
  },
};
const at3 = (b: ArticleBlock[]) => [...b.slice(0, 3), photo];
const at2 = (b: ArticleBlock[]) => [b[0], b[1], photo, b[2]];

describe("옛 외신(translatedKo 없음) [다시 발행] — 한국어 글자를 고쳤을 때만 번역", () => {
  it("본문 사진 한 장을 세 판에 넣은 고친 판 → 번역하지 않는다", () => {
    const revision = { title: article.title, subhead: article.subhead, body: { ko: at2(article.body.ko), en: at2(article.body.en), es: at2(article.body.es) } };
    const work = revisionWorkDoc(article, revision);
    expect(needsTranslation(work, translationBase(article, revision))).toBe(false);
    expect((work.title as { es: string }).es).toBe(ES_TITLE);
  });

  it("한국어 판에만 사진을 넣었어도 번역하지 않고, 영어 · 스페인어 판의 같은 자리에 맞춘다", () => {
    const revision = { title: article.title, subhead: article.subhead, body: { ko: at2(article.body.ko), en: article.body.en, es: article.body.es } };
    const work = revisionWorkDoc(article, revision);
    expect(needsTranslation(work, translationBase(article, revision))).toBe(false);
    expect(photoSynced(at2(article.body.ko), article.body.es)).toEqual(at2(article.body.es));
    expect(photoSynced(at3(article.body.ko), article.body.en)).toEqual(at3(article.body.en));
  });

  it("영어 · 스페인어 제목만 고친 고친 판 → 번역하지 않는다", () => {
    const revision = { title: { ...article.title, es: ES_TITLE + " (2)" }, subhead: article.subhead, body: article.body };
    expect(needsTranslation(revisionWorkDoc(article, revision), translationBase(article, revision))).toBe(false);
  });

  it("한국어 글자를 고친 고친 판 → 번역한다", () => {
    const ko = [article.body.ko[0], para("이 채널은 리센느 멤버 원이의 개인 채널입니다."), article.body.ko[2]];
    const revision = { title: article.title, subhead: article.subhead, body: { ...article.body, ko } };
    expect(needsTranslation(revisionWorkDoc(article, revision), translationBase(article, revision))).toBe(true);
  });
});
