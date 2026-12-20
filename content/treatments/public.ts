import { containsPlaceholder } from "../columns";
import type { TreatmentDetail, TreatmentFaq } from "./types";

export function isTreatmentTextPublic(text: string) {
  return Boolean(text.trim())
    && !/\[(원장 확인|광고 검토)\]/.test(text)
    && !containsPlaceholder(text);
}

export function getTreatmentShortAnswer(treatment: TreatmentDetail) {
  const answer = treatment.shortAnswer;
  return answer && isTreatmentTextPublic(answer.question) && isTreatmentTextPublic(answer.answer) ? answer : undefined;
}

export function getTreatmentReviewDate(treatment: TreatmentDetail) {
  const { reviewedAt } = treatment.doctor;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewedAt)) return undefined;
  const date = new Date(reviewedAt);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === reviewedAt ? reviewedAt : undefined;
}

export function getPublicTreatmentFaqs(faqs: TreatmentFaq[]) {
  return faqs.filter((faq) => !faq.needsReview && isTreatmentTextPublic(faq.q) && isTreatmentTextPublic(faq.a));
}
