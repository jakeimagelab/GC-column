import type { Category } from "../types";

export type ReviewableValue = {
  value: string;
  needsReview?: boolean;
};

export type TreatmentFaq = {
  q: string;
  a: string;
  needsReview?: boolean;
};

export type TreatmentImage = {
  src: string;
  alt: string;
};

export type TreatmentHeroData = {
  eyebrow: string;
  title: string;
  titleEn?: string;
  oneLiner: string;
  chips: Array<{
    label: string;
    value: string;
    needsReview?: boolean;
  }>;
  image: {
    src?: string;
    alt: string;
  };
};

export type TreatmentGlance = {
  lead: string;
  items: Array<{
    label: string;
    value: string;
    needsReview?: boolean;
  }>;
  video?: {
    src?: string;
    label: string;
  };
};

export type TreatmentForYou = {
  recommend: string[];
  consultFirst: string[];
  needsReview?: boolean;
};

// A label on a skin cross-section figure (표피, 진피 ...). `top` is a CSS
// percentage of the figure height; `mobileTop` replaces it on phones.
export type TreatmentLayerLabel = {
  label: string;
  top: string;
  mobileTop?: string;
};

// One step of the illustrated mechanism (docs/mockups/treatments/11-thermage-page.html).
export type TreatmentMechanismStep = {
  title: string;
  // Each entry is one line, as in the mockup.
  lines: string[];
  base: string;
  fx: string;
  vibration?: boolean;
  layers?: TreatmentLayerLabel[];
};

// Text steps (string) keep the older numbered list; illustrated steps
// (TreatmentMechanismStep) show the handpiece figures and need `handpiece`.
export type TreatmentMechanism = {
  lead?: string;
  steps: string[] | TreatmentMechanismStep[];
  handpiece?: { src: string; width: number; height: number };
  needsReview?: boolean;
  illustration?: {
    src?: string;
    alt: string;
  };
};

export function isIllustratedMechanism(mechanism: TreatmentMechanism): mechanism is TreatmentMechanism & { steps: TreatmentMechanismStep[]; handpiece: NonNullable<TreatmentMechanism["handpiece"]> } {
  return Boolean(mechanism.handpiece) && mechanism.steps.length > 0 && mechanism.steps.every((step) => typeof step !== "string");
}

// A device figure in the compare section, in the order of `columns` after
// the first ("구분") column.
export type TreatmentCompareFigure = {
  base: string;
  fx: string;
  color: string;
  device: { src: string; alt: string; width: number; height: number };
};

export type TreatmentCompare = {
  caption?: string;
  illustration?: TreatmentImage;
  columns: string[];
  rows: Array<{
    label: string;
    values: string[];
    // Bold value (주로 닿는 층) in the figure compare.
    strong?: boolean;
    needsReview?: boolean;
  }>;
  highlightColumn: number;
  // When present, the table becomes the figure compare.
  figures?: TreatmentCompareFigure[];
  layers?: TreatmentLayerLabel[];
  columnLink?: {
    href: string;
    label: string;
  };
};

export type TreatmentHandpieceTips = {
  handpiece: {
    src?: string;
    alt: string;
    title: string;
    desc: string;
  };
  tips: Array<{
    name: string;
    size: string;
    area: string;
    src?: string;
  }>;
  scrollTips?: TreatmentTipStep[];
  // When present, the section becomes the white face-zoom section.
  zoom?: TreatmentTipZoom;
  intro?: string;
  imageCredit?: string;
  note: string;
  noteNeedsReview?: boolean;
};

export type TreatmentTipStep = {
  name: string;
  size: string;
  areas: string[];
  desc: string;
  productImage?: string;
  handpieceImage: string;
  glow: string;
};

export type TreatmentZoomTip = {
  name: string;
  size: string;
  areas: string[];
  desc: string;
  image: string;
  color: string;
};

// One photo that zooms from the whole face to the eye area while the section
// is pinned. The photo is laid out at 960 x 720; `eye` is a point in that box.
export type TreatmentTipZoom = {
  image: { src: string; width: number; height: number };
  label: string;
  eye: { x: number; y: number };
  scale: { desktop: number; mobile: number };
  // Share of the zoom after which the second tip shows.
  switchAt: number;
  tips: [TreatmentZoomTip, TreatmentZoomTip];
};

// 어떤 분께 맞을까요? (separate from forYou, which waits for 원장 확인)
export type TreatmentSuits = {
  items: Array<{
    image: TreatmentImage;
    title: string;
    desc: string;
  }>;
};

// 이런 고민이라면, 다른 시술이 맞습니다
export type TreatmentAlternatives = {
  cards: Array<{
    slug: string;
    name: string;
    text: string;
    color: string;
    tone: "light" | "dark";
    background: string;
    device: { src: string; alt: string; width: number; height: number };
  }>;
  note: string;
  noteStrong: string;
  columnLink?: {
    href: string;
    label: string;
  };
};

export type TreatmentGenuineItem = {
  title: string;
  desc: string;
  needsReview?: boolean;
};

export type TreatmentProduct = {
  name: string;
  desc: string;
  needsReview?: boolean;
};

export type TreatmentArea = {
  area: string;
  note: string;
  needsReview?: boolean;
};

export type TreatmentStep = {
  step: number;
  title: string;
};

export type TreatmentDoctor = {
  name: string;
  title: string;
  reviewedAt: string;
  needsReview?: boolean;
  careers: string[];
};

type TreatmentDetailBase = {
  slug: string;
  category: Category["slug"];
  name: string;
  nameEn: string;
  kind: "device" | "injection";
  accent: string;
  accentSoft: string;
  accentLight: string;
  hero: TreatmentHeroData;
  shortAnswer?: { question: string; answer: string };
  updatedAt?: string;
  directorPhoto?: TreatmentImage;
  glance: TreatmentGlance;
  forYou?: TreatmentForYou;
  process: TreatmentStep[];
  totalTime: ReviewableValue;
  painResult?: {
    pain: ReviewableValue & { label: string };
    result: ReviewableValue & { label: string };
  };
  promise: {
    backgroundImage?: string;
    backgroundAlt?: string;
    quote: string;
    signature: string;
    items: [string, string, string];
  };
  care?: {
    before: string[];
    after: string[];
    needsReview?: boolean;
  };
  faq: TreatmentFaq[];
  relatedColumnSlug?: string;
  relatedConcerns: Array<{
    label: string;
    href: string;
  }>;
  bodyLocation?: ReviewableValue;
  doctor: TreatmentDoctor;
  sources: Array<{
    label: string;
    href: string;
  }>;
};

export type DeviceTreatmentDetail = TreatmentDetailBase & {
  kind: "device";
  mechanism?: TreatmentMechanism;
  compare?: TreatmentCompare;
  suits?: TreatmentSuits;
  alternatives?: TreatmentAlternatives;
  handpieceTips?: TreatmentHandpieceTips;
  genuine?: TreatmentGenuineItem[];
};

export type InjectionTreatmentDetail = TreatmentDetailBase & {
  kind: "injection";
  products?: TreatmentProduct[];
  areas?: TreatmentArea[];
  duration?: ReviewableValue;
};

export type TreatmentDetail = DeviceTreatmentDetail | InjectionTreatmentDetail;
