export type Category = {
  slug: "lifting" | "pigment" | "injection" | "filler";
  name: string;
  nameEn: string;
};

export type Treatment = {
  slug: string;
  name: string;
  menuName?: string;
  categorySlug: Category["slug"];
  desc: string;
  equipmentType?: string;
  brandColor?: string;
  /** A darker shade for text when brandColor is too light to read (온다). */
  brandTextColor?: string;
  detailPath: `/treatments/${Category["slug"]}/${string}`;
};

export type Doctor = {
  name: string;
  title: string;
  careers: string[];
  yearsLabel: string;
  promises: string[];
};

export type ColumnFaq = {
  q: string;
  a: string;
  summary?: string;
  summaryNeedsReview?: boolean;
  answeredAt?: string;
  needsReview?: boolean;
};

export type ColumnCallout = {
  eyebrow: string;
  title: string;
  body: string;
};

export type ColumnTwoCol = {
  items: Array<{
    eyebrow: string;
    title: string;
    body: string;
  }>;
};

export type ColumnFigureSize = "small" | "body" | "wide";
export type ColumnFigurePin = { x: number; y: number; label: string };
export type ColumnFigureCrop = { x: number; y: number; width: number; height: number; ratio: "free" | "3:2" | "2:3" | "16:9" | "1:1" };
export type ColumnFigureDetails = {
  size?: ColumnFigureSize;
  source?: string;
  pins?: ColumnFigurePin[];
  aiGenerated?: boolean;
  width?: number;
  height?: number;
  /** Editing only (자르기): the uncropped picture and the part of it shown, in its pixels. Never sent to the web. */
  original?: { src: string; width: number; height: number };
  crop?: ColumnFigureCrop;
};
export type ColumnFigureImage = ColumnFigureDetails & { src: string; alt: string; caption: string };

export type ColumnTextStyle = {
  font?: "sans" | "serif";
  size?: number;
  align?: "left" | "center" | "right" | "justify";
  letterSpacing?: number;
  lineHeight?: number;
  weight?: "normal" | "bold";
  fitLine?: boolean;
};

export type ColumnArticleSection = {
  kind?: "section";
  id: string;
  no: string;
  en?: string;
  heading: string;
  lead?: string;
  body: string[];
  headingStyle?: ColumnTextStyle;
  leadStyle?: ColumnTextStyle;
  bodyStyles?: (ColumnTextStyle | null)[];
  // 구절 (clause) breakdown per body[] paragraph, computed by computeClauseBreaks()
  // and cached on save (scripts/line-groups.mjs backfills existing rows).
  // Not read by the renderer (which recomputes live, cheaply, from the
  // exact text it renders) - this exists for the AI-assist/migration
  // workflow and so the data layer always has a canonical snapshot.
  clauseBreaks?: string[][];
  inlineFigures?: ColumnFigureImage[];
  callout?: ColumnCallout;
  twoCol?: ColumnTwoCol;
  table?: { caption?: string; head: string[]; rows: string[][] };
  additionalBlocks?: Array<
    | { type: "comparisonTable"; data: { caption?: string; head: string[]; rows: string[][] } }
    | { type: "calloutCard"; data: ColumnCallout }
    | { type: "twoCards"; data: ColumnTwoCol }
  >;
  figure?:
    | {
      kind: "layers";
      caption: string;
      needsReview?: boolean;
    }
    | (ColumnFigureImage & { kind: "image" });
};

export type ColumnImageSection = ColumnFigureImage & {
  kind: "image";
  ratio?: "16/9" | "4/5" | "original";
};

export type ColumnSection = ColumnArticleSection | ColumnImageSection;

export type Column = {
  /** Optional ProseMirror document, including emphasis not expressible in the legacy strings. */
  editorDoc?: import("@tiptap/core").JSONContent;
  status: "draft" | "published";
  draftOrigin?: "ai" | "ai-preview";
  slug: string;
  originalSlug?: string;
  categorySlug: Category["slug"];
  treatmentSlugs: string[];
  concerns: string[];
  primaryTreatment?: string;
  heroImage?: string;
  listImage?: string;
  heroOverlay?: string;
  title: string;
  titleStyle?: ColumnTextStyle;
  metaTitle?: string;
  metaDescription?: string;
  ogImage?: string;
  ogImageAlt?: string;
  legacyUrl?: string;
  questionSource?: string;
  summary: string;
  keyPoints: string[];
  key_sentences?: string[];
  shortAnswer?: {
    eyebrow: string;
    title: string;
    body: string[];
    titleStyle?: ColumnTextStyle;
    bodyStyles?: (ColumnTextStyle | null)[];
    note?: string;
  };
  photo: { src?: string | null; label: string; caption: string; alt: string };
  sections: ColumnSection[];
  judgement: { recommend: string[]; notRecommend: string[] };
  video?: {
    src: string;
    poster?: string;
    title?: string;
    duration?: string;
    uploadDate?: string;
    transcript: string;
  };
  precautions: string[];
  faqs: ColumnFaq[];
  faqTitle?: string;
  authorGreeting?: string;
  readNext?: Array<{ slug: string; label: string; title: string }>;
  reviewNotes?: { label: string; lines: string[] };
  references: string[];
  keywords: string[];
  author: string;
  reviewedAt?: string;
  reviewedAtNeedsReview?: boolean;
  publishedAt?: string;
  updatedAt?: string;
  readMinutes: number;
};
