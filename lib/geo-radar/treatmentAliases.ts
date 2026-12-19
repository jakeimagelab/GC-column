import { getTreatment, treatments } from "@/content/treatments";

// Keep the search aliases and the doctor's usual treatment names in one place.
const aliases: Record<string, string[]> = {
  "ulthera-prime": ["울쎄라", "울쎄라프라임", "울쎄라피프라임", "울세라", "울쎄라피", "ulthera", "ultherapy", "ultherapyprime"],
  "thermage-flx": ["써마지", "써마지FLX", "아이써마지", "서마지", "thermage", "thermageFLX"],
  xerf: ["세르프", "XERF", "세르프리프팅", "제르프"],
  onda: ["온다", "온다리프팅", "온다레이저", "onda", "ondalifting"],
  titanium: ["티타늄", "티타늄리프팅", "티타늄레이저", "titanium"],
  shurink: ["슈링크", "슈링크유니버스", "shurink"],
  tuneface: ["튠페이스", "tuneface"],
  oligio: ["올리지오", "올리지오X", "oligio"],
  inmode: ["인모드", "인모드FX", "인모드포마", "inmode"],
  curejet: ["큐어젯", "큐어제트", "curejet"],
  "revlite-si": ["레블라이트", "레블라이트SI", "revlite"],
  "selec-ipl": ["셀렉IPL", "셀렉", "selecipl"],
  "secret-rf": ["시크릿RF", "시크릿레이저", "secretrf"],
  agnes: ["아그네스", "agnes"],
  rejuran: ["리쥬란", "리쥬란힐러", "아이리쥬란", "리쥬란아이", "리쥬란HB", "rejuran"],
  lituo: ["리투오", "lituo"],
  "stem-cell": ["줄기세포주사", "줄기세포시술"],
  botox: ["보톡스", "보툴리눔톡신", "스킨보톡스", "더모톡신", "botox"],
  filler: ["필러", "filler"],
  "custom-skin-booster": ["스킨부스터", "맞춤스킨부스터"],
  "neck-wrinkle-filler": ["목주름필러", "목필러"],
  "hand-filler": ["손등필러"],
  "eye-area-filler": ["눈위눈밑필러", "눈밑필러", "눈위필러"],
  "earlobe-filler": ["귓볼필러", "귀필러"],
};

const preferredNames: Record<string, string> = {
  "ulthera-prime": "울쎄라", "thermage-flx": "써마지", xerf: "세르프",
  onda: "온다리프팅", titanium: "티타늄리프팅", shurink: "슈링크",
};

export const featuredTreatmentSlugs = ["ulthera-prime", "thermage-flx", "xerf", "onda", "titanium", "shurink"];

export function treatmentQuestionName(slug: string) {
  return preferredNames[slug] ?? getTreatment(slug)?.name ?? slug;
}

export const searchAdSeeds = [
  ...featuredTreatmentSlugs.map(treatmentQuestionName),
  ...treatments.filter(({ categorySlug }) => categorySlug === "injection").map(({ slug }) => treatmentQuestionName(slug)),
];

export function compactTopic(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

const treatmentAliasEntries = treatments.flatMap((treatment) =>
  [...new Set([treatment.name, treatment.menuName, ...(aliases[treatment.slug] ?? [])].filter((value): value is string => Boolean(value)).map(compactTopic))]
    .map((alias) => ({ alias, slugs: [treatment.slug] })),
);

// Combined searches still belong to both treatments, even when abbreviated.
export const treatmentAliases = [...treatmentAliasEntries,
  { alias: "울써마지", slugs: ["ulthera-prime", "thermage-flx"] },
].sort((a, b) => b.alias.length - a.alias.length);
