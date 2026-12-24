import { getEquipmentItems, type SiteContent } from "@/content/site-content-types";
import { getTreatment, treatmentShortNames } from "@/content/treatments";

// The device row of the column compare box
// (docs/mockups/column/13-column-compare-box.html), read from the card text
// on screen only - stored text and data are never changed. Only two wordings
// get pictures: "A 단독" (A alone) and "A+B" / "A+B, 또는 A+C" (A with B, or
// with C). Any other mention of a treatment gets none, since a picture could
// change what the sentence means.

export type CompareMixDevice = { slug: string; name: string; color: string; src: string };
export type CompareMix = { devices: CompareMixDevice[]; joins: Array<"+" | "또는"> };

const NAMES: Array<[RegExp, string]> = [
  [/^울쎄라/, "ulthera-prime"],
  [/^써마지/, "thermage-flx"],
  [/^세르프/, "xerf"],
  [/^온다$/, "onda"],
];
const NAME = String.raw`(울쎄라(?:피)?(?:\s*프라임)?|써마지(?:\s*FLX)?|세르프(?:\s*\(XERF\))?|온다)`;
const COMBO = new RegExp(String.raw`(?<![가-힣A-Za-z])${NAME}\s*\+\s*${NAME}`, "g");
const SINGLE = new RegExp(String.raw`(?<![가-힣A-Za-z])${NAME}\s*단독`, "g");

function slugOf(name: string): string | undefined {
  return NAMES.find(([pattern]) => pattern.test(name.trim()))?.[1];
}

export function compareMixSlugs(body: string): { slugs: string[]; joins: CompareMix["joins"] } | null {
  const plain = body.replace(/\*\*|==/g, "").replace(/\[(?:광고 검토|원장 확인)\]/g, "");
  const combos = [...plain.matchAll(COMBO)];
  const singles = [...plain.matchAll(SINGLE)];
  if (combos.length && singles.length) return null;
  // Three-way chains (A+B+C) are not one of the two wordings.
  if (combos.some((match) => /^\s*\+/.test(plain.slice(match.index + match[0].length)) || /\+\s*$/.test(plain.slice(0, match.index)))) return null;
  if (combos.length === 1) {
    const [a, b] = [slugOf(combos[0][1]), slugOf(combos[0][2])];
    return a && b && a !== b ? { slugs: [a, b], joins: ["+"] } : null;
  }
  if (combos.length === 2) {
    const [a1, b1, a2, b2] = [slugOf(combos[0][1]), slugOf(combos[0][2]), slugOf(combos[1][1]), slugOf(combos[1][2])];
    const between = plain.slice(combos[0].index + combos[0][0].length, combos[1].index);
    if (!a1 || !b1 || !b2 || a1 !== a2 || b1 === b2 || b1 === a1 || b2 === a1) return null;
    return /^\s*,?\s*(?:또는|혹은)\s*$/.test(between) ? { slugs: [a1, b1, b2], joins: ["+", "또는"] } : null;
  }
  if (!combos.length && singles.length) {
    const slugs = new Set(singles.map((match) => slugOf(match[1])));
    const [only] = [...slugs];
    return slugs.size === 1 && only ? { slugs: [only], joins: [] } : null;
  }
  return null;
}

export function resolveCompareMix(body: string, content: SiteContent): CompareMix | null {
  const found = compareMixSlugs(body);
  if (!found) return null;
  let items: ReturnType<typeof getEquipmentItems> = [];
  try { items = getEquipmentItems(content); } catch { return null; }
  const devices: CompareMixDevice[] = [];
  for (const slug of found.slugs) {
    const color = getTreatment(slug)?.brandColor;
    const src = items.find((item) => item.id === slug)?.image.src;
    if (!color || !src) return null;
    devices.push({ slug, name: treatmentShortNames[slug] ?? slug, color, src });
  }
  return { devices, joins: found.joins };
}
