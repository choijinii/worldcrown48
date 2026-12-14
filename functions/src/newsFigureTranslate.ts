/**
 * newsFigureTranslate — 그림 · 요약 띠 글자 자동 번역의 Firestore · AI 어댑터(NEWS-7 ② · 판단은 core/newsFigureTranslateCore).
 * onNewsCheck 가 저장마다 부른다. apiKey 가 없으면(시험 서버 · AI 꺼짐) 늘 상한 = 부르지 않음.
 * 하루 상한은 노랑 검사 하루 기록 문서(news_proof_usage/{KST 날짜})의 figureTranslateCount 칸으로 센다.
 */
import Anthropic from "@anthropic-ai/sdk";
import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { kstDate } from "./core/voteRecord";
import { HAIKU_MODEL } from "./core/models";
import { PROOF_USAGE_COLLECTION } from "./core/newsProofCore";
import { FIGURE_TRANSLATE_DAILY_LIMIT, FIGURE_TRANSLATE_USAGE_FIELD, type FigureTranslateDeps } from "./core/newsFigureTranslateCore";

const FIGURE_MAX_TOKENS = 1024;

export function figureTranslateDeps(apiKey: string | undefined): FigureTranslateDeps {
  const anthropic = apiKey ? new Anthropic({ apiKey }) : null;
  return {
    reserveCall: async () => {
      if (!anthropic) return false;
      const ref = adminDb.collection(PROOF_USAGE_COLLECTION).doc(kstDate());
      return adminDb.runTransaction(async (tx) => {
        const n = Number((await tx.get(ref)).get(FIGURE_TRANSLATE_USAGE_FIELD) ?? 0);
        if (n >= FIGURE_TRANSLATE_DAILY_LIMIT) return false;
        tx.set(ref, { [FIGURE_TRANSLATE_USAGE_FIELD]: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        return true;
      });
    },
    createMessage: async (prompt) => {
      const resp = await anthropic!.messages.create({
        model: HAIKU_MODEL,
        max_tokens: FIGURE_MAX_TOKENS,
        messages: [{ role: "user", content: prompt }],
      });
      logger.info("news figure translate usage", { model: HAIKU_MODEL, input: resp.usage?.input_tokens, output: resp.usage?.output_tokens });
      const block = resp.content.find((b) => b.type === "text");
      return block && block.type === "text" ? block.text : "";
    },
    logError: (message, err) => logger.warn(message, { message: (err as Error | null)?.message }),
  };
}
