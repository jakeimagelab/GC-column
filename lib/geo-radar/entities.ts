import { hasGloryAddress, isGloryName, isOtherGloryBranch, normalizeAddress, normalizeClinicName } from "./clinics";
import type { GeoClinic, GeoMention } from "./measureTypes";

type ExtractedMention = Omit<GeoMention, "id" | "response_id" | "run_id">;
type Candidate = { name: string; start: number; end: number; known: boolean };

export function isGloryCitation(url: string) {
  try {
    const hostname = new URL(url).hostname.toLowerCase().replace(/\.$/, "");
    return hostname === "gloryclinic.kr" || hostname.endsWith(".gloryclinic.kr");
  } catch { return false; }
}

const compact = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const branchPattern = /(?:글로리(?:피부과)?(?:의원|클리닉|피부과)|glory\s*(?:dermatology|clinic))(?:\s*[（(]?\s*(?:명동|제주|언주역|언주|강남|논현)(?:\s*(?:지점|점))?\s*[）)]?|\s+[가-힣]{2,8}(?:지점|점)(?=\s|[,.():]|$))?/giu;
const namedClinicPattern = /[가-힣A-Za-z0-9&·.-]{1,30}(?:[ \t]+(?=(?:피부과의원|피부과|의원|병원|클리닉|성형외과|Dermatology|Clinic|Hospital)))?(?:피부과의원|피부과|의원|병원|클리닉|성형외과|Dermatology|Clinic|Hospital)(?:\s+[가-힣]{2,8}(?:점|지점)(?=\s|[,.():]|$))?/giu;
const genericName = /^(?:근처|주변|지역|서울|강남|언주역|유명한|좋은|추천|전문|가까운|동네|일반|다른|피부|의료|대학|종합|개인)(?:피부과|의원|병원|클리닉)$/u;

function scanCandidates(raw: string, clinics: GeoClinic[], aiNames: string[]) {
  const candidates: Candidate[] = [];
  // Prefer the complete branch name over a substring matching a registered alias.
  for (const match of raw.matchAll(branchPattern)) candidates.push({ name: match[0].trim(), start: match.index!, end: match.index! + match[0].length, known: true });
  const characters: string[] = [];
  const positions: number[] = [];
  for (let index = 0; index < raw.length; index++) {
    const value = compact(raw[index]);
    if (value) { characters.push(value); positions.push(index); }
  }
  const scan = characters.join("");
  const names = new Set(clinics.flatMap((clinic) => [clinic.canonical_name, ...clinic.aliases]).map(compact).filter((name) => name.length >= 3));
  for (const name of names) {
    for (let index = scan.indexOf(name); index !== -1; index = scan.indexOf(name, index + name.length)) {
      const start = positions[index], end = positions[index + name.length - 1] + 1;
      if (end - start > name.length + 20 || /\n/.test(raw.slice(start, end))) continue;
      candidates.push({ name: raw.slice(start, end), start, end, known: true });
    }
  }
  for (const name of aiNames) {
    if (!name || name.length > 100 || genericName.test(name.replace(/\s/g, "")) || normalizeClinicName(name).length < 3) continue;
    for (let start = raw.indexOf(name); start >= 0; start = raw.indexOf(name, start + name.length)) candidates.push({ name, start, end: start + name.length, known: true });
  }
  for (const match of raw.matchAll(namedClinicPattern)) {
    const name = match[0].trim();
    if (genericName.test(name.replace(/\s/g, "")) || normalizeClinicName(name).length < 4) continue;
    candidates.push({ name, start: match.index!, end: match.index! + match[0].length, known: false });
  }
  // Longest overlapping known name wins. Keep the original answer order for rank.
  const selected: Candidate[] = [];
  for (const candidate of candidates.sort((a, b) => Number(b.known) - Number(a.known) || (b.end - b.start) - (a.end - a.start) || a.start - b.start)) {
    if (!selected.some((item) => item.start < candidate.end && candidate.start < item.end)) selected.push(candidate);
  }
  return selected.sort((a, b) => a.start - b.start);
}

function localContext(raw: string, candidates: Candidate[], index: number) {
  const candidate = candidates[index];
  const lineStart = raw.lastIndexOf("\n", candidate.start - 1) + 1;
  const nextLine = raw.indexOf("\n", candidate.end);
  const lineEnd = nextLine < 0 ? raw.length : nextLine;
  const previous = candidates[index - 1], next = candidates[index + 1];
  const start = Math.max(lineStart, previous?.end ?? 0, candidate.start - 80);
  // Permit address immediately below a listed hospital, never another hospital's evidence.
  const end = Math.min(next?.start ?? raw.length, Math.max(lineEnd, candidate.end + 90), candidate.end + 240);
  return raw.slice(start, end).trim().slice(0, 500);
}

export function extractClinicMentions(rawResponse: string, clinics: GeoClinic[], aiNames: string[] = []): ExtractedMention[] {
  // Strip URLs from the name scan but preserve their positions and source snippets.
  const raw = rawResponse.normalize("NFKC");
  const searchable = raw.replace(/https?:\/\/[^\s)\]]+/g, (url) => " ".repeat(url.length));
  const candidates = scanCandidates(searchable, clinics, aiNames);
  const output: ExtractedMention[] = [];
  const seen = new Set<string>();
  for (const [index, candidate] of candidates.entries()) {
    const name = candidate.name.replace(/[*_`]/g, "").trim();
    const key = normalizeClinicName(name);
    const snippet = localContext(raw, candidates, index);
    const matching = clinics.filter((clinic) => [clinic.normalized_name, clinic.canonical_name, ...clinic.aliases].some((alias) => normalizeClinicName(alias) === key));
    const gloryCandidate = isGloryName(name) || matching.some((clinic) => clinic.is_glory);
    const possibleGlory = gloryCandidate && !isOtherGloryBranch(name, snippet);
    let matched: GeoClinic | undefined;
    let proposed: GeoClinic | undefined;
    if (gloryCandidate) {
      const adjacentCitation = (snippet.match(/https?:\/\/[^\s)\]]+/g) ?? []).some(isGloryCitation);
      if (possibleGlory && (hasGloryAddress(`${name} ${snippet}`) || adjacentCitation)) matched = clinics.find((clinic) => clinic.is_glory);
      if (possibleGlory && !matched) proposed = clinics.find((clinic) => clinic.is_glory);
      if (!possibleGlory) matched = matching.find((clinic) => !clinic.is_glory && (isOtherGloryBranch(clinic.canonical_name, clinic.address) || !!clinic.address && normalizeAddress(snippet).includes(normalizeAddress(clinic.address))));
    } else {
      // An exact but ambiguous name needs an address or phone before it is assigned.
      const located = matching.filter((clinic) => clinic.address && normalizeAddress(snippet).includes(normalizeAddress(clinic.address)));
      if (located.length === 1) matched = located[0];
      else if (matching.length === 1 && !matching[0].is_glory) matched = matching[0];
      else proposed = matching[0];
      if (!matched && !proposed && key.length >= 4) {
        proposed = clinics.find((clinic) => !clinic.is_glory && (clinic.normalized_name.includes(key) || key.includes(clinic.normalized_name)));
      }
    }
    const unique = matched ? `clinic:${matched.id}` : `raw:${key}`;
    if (seen.has(unique)) continue;
    seen.add(unique);
    output.push({ raw_name: name, rank: output.length + 1, clinic_id: matched?.id ?? null, proposed_clinic_id: proposed?.id ?? null,
      status: matched ? "matched" : "review", confidence: matched ? 1 : proposed ? 0.65 : 0.4, snippet, possible_glory: possibleGlory });
  }
  return output;
}
