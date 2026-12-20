export const keywordModifierLabels = {
  effect: "효과",
  maintenance: "유지·주기",
  shots: "샷수",
  price: "가격·비용",
  pain: "통증·마취",
  side_effects: "붓기·부작용",
  review: "후기·전후",
  comparison: "차이·비교",
  type: "종류",
  region: "지역",
} as const;

export type KeywordModifier = keyof typeof keywordModifierLabels;
export type KeywordSource = "naver_api" | "excel_upload";

export type KeywordVolume = {
  keyword: string;
  pc_volume: number;
  mobile_volume: number;
  competition: string | null;
  is_low_volume: boolean;
};

export type KeywordInput = KeywordVolume & { seed: string; source: KeywordSource };

export type ClassifiedKeyword = KeywordInput & {
  keyword_key: string;
  treatment_slug: string | null;
  modifier: KeywordModifier | null;
};

export type RootQuestionInput = {
  group_key: string;
  question: string;
  treatment_slug: string;
  treatment_slugs: string[];
  modifier: KeywordModifier | null;
  search_volume: number;
};

export type RootQuestion = Omit<RootQuestionInput, "group_key" | "treatment_slug"> & {
  id: string;
  group_key: string | null;
  treatment_slug: string | null;
  source: "naver" | "manual" | "reader";
  status: "draft" | "approved" | "rejected" | "archived";
  measured_at: string | null;
  glory_mentioned: boolean | null;
};

export type QuestionVariant = {
  id: string;
  root_question_id: string;
  question: string;
  intent: string | null;
  status: "draft" | "approved" | "rejected";
  search_volume: number | null;
};

export type QuestionRecommendation = {
  id: string;
  question: string;
  treatmentSlugs: string[];
  modifier: KeywordModifier | null;
  kind: "urgent" | "popular" | "reader" | "variant";
  searchVolume: number;
  reason: string;
  similar: boolean;
  intent?: string;
  missedCount?: number;
};

export const GEO_QUESTIONS_PATH = "/admin/geo?tab=questions";
export const MAX_KEYWORDS_PER_IMPORT = 10000;
