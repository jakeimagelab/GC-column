import { getText, isSiteContentEntry, type SiteContent } from "@/content/site-content-types";
import { DEFAULT_DOCTOR_EXPERIENCE_YEARS } from "./site";

export const DEFAULT_AI_IMAGE_DAILY_LIMIT = 40;

export function doctorExperienceYears(content: SiteContent) {
  const entry = content["doctor.experienceYears"];
  return isSiteContentEntry(entry) && entry.type === "text" && /^\d{1,2}$/.test(entry.value)
    ? entry.value : DEFAULT_DOCTOR_EXPERIENCE_YEARS;
}

export function columnTrustChips(content: SiteContent) {
  return getText(content, "column.detail.trustChips").split("\n").map((chip) => chip.trim()).filter(Boolean).slice(0, 3);
}
