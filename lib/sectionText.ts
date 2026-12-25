// Whether a section has something to read, decided in one place for the page's
// own test (isPublishable, content/columns.ts), the publish window
// (lib/columnPublishCheck.ts) and heading groups (lib/columnWebzine.ts).
// A section's first paragraph is stored as `lead`, the rest as `body`; when
// paragraphs are joined in the editor all of the text can end up in the lead.
//
// Imports types only: content/columns.ts and lib/columnWebzine.ts both need it.

import type { ColumnArticleSection } from "@/content/types";

const REVIEW = /\s*\[(?:원장 확인|광고 검토)\]/g;

export function withoutReviewMarkers(text: string) {
  return text.replace(REVIEW, "").trim();
}

// A section paragraph still waiting for the doctor's confirmation.
export function isWebHidden(text: string) {
  return text.includes("[원장 확인]");
}

type SectionText = Pick<ColumnArticleSection, "lead" | "body">;

export function sectionParagraphs(section: SectionText): string[] {
  return section.lead === undefined ? section.body : [section.lead, ...section.body];
}

//  - "readable": at least one paragraph visitors can read
//  - "waiting": there are paragraphs, all of them held back by [원장 확인]
//  - "empty": no paragraphs (blank ones and lone notes do not count)
export function sectionTextState(section: SectionText): "readable" | "waiting" | "empty" {
  const paragraphs = sectionParagraphs(section);
  if (paragraphs.some((text) => !isWebHidden(text) && withoutReviewMarkers(text.replace(/^> /, "")))) return "readable";
  return paragraphs.some(isWebHidden) ? "waiting" : "empty";
}
