import type { TreatmentDetail } from "./types";
import { heroOnlyTreatmentSlugs, isTreatmentPageOpen } from "../treatments";
import { oligioTreatment } from "./oligio";
import { ondaTreatment } from "./onda";
import { shurinkTreatment } from "./shurink";
import { thermageFlxTreatment } from "./thermage-flx";
import { titaniumTreatment } from "./titanium";
import { tunefaceTreatment } from "./tuneface";
import { ultheraPrimeTreatment } from "./ulthera-prime";
import { xerfTreatment } from "./xerf";

export const treatmentDetails: TreatmentDetail[] = [thermageFlxTreatment, ultheraPrimeTreatment, xerfTreatment, titaniumTreatment, ondaTreatment, oligioTreatment, tunefaceTreatment, shurinkTreatment];

// An open page that shows its full body. Open pages without one (hero-only
// list, or no detail file yet) show the hero alone and stay out of search.
export function hasTreatmentBodyPage(slug: string) {
  return isTreatmentPageOpen(slug) && !heroOnlyTreatmentSlugs.has(slug) && treatmentDetails.some((treatment) => treatment.slug === slug);
}

// Full treatment pages (llms.txt lists only these).
export function getPublicTreatmentDetails() {
  return treatmentDetails.filter((treatment) => hasTreatmentBodyPage(treatment.slug));
}

export function getTreatmentDetail(category: string, slug: string) {
  return treatmentDetails.find((treatment) => treatment.category === category && treatment.slug === slug);
}

export type { TreatmentDetail } from "./types";
