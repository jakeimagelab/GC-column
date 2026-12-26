import type { Category } from "../types";

export type ReviewableValue = {
  value: string;
  needsReview?: boolean;
};

export type TreatmentFaq = {
  q: string;
  // "\n" breaks the line on wide screens only.
  a: string;
  // Phrases that end a line on phones (text appears once in the page). A
  // "\n" right after one of them breaks on every screen.
  mobileLineEnds?: string[];
  // Phrase of the question that ends its first line on phones.
  qMobileLineEnd?: string;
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
  // Words shown in bold in the lead (default 진피층).
  strong?: string;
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
  // Phones (760px and below): one picture of the same skin spot with this
  // step's effect, used instead of base and fx.
  mobile?: string;
  vibration?: boolean;
  layers?: TreatmentLayerLabel[];
};

// A step of the device-screen mechanism (docs/mockups/treatments/12-ulthera-page.html).
export type TreatmentScreenStep = {
  title: string;
  // Each entry is one line, as in the mockup.
  lines: string[];
};

// HOW IT WORKS as one pinned scene: the whole room and device, then into the
// device's monitor until the skin picture fills the screen, then the steps.
export type TreatmentMechanismScreen = {
  // The page's hero and AT A GLANCE are the opening of this scene, with the
  // same device picture, instead of sections of their own above it. The
  // column list under the hero is left out then.
  withHero?: boolean;
  room: string;
  device: { src: string; width: number; height: number };
  // The monitor inside the device picture, in its pixels.
  monitor: { x: number; y: number; width: number; height: number };
  skin: string;
  label: string;
  // Layer names on the right; `depth` shows from step 2 on.
  layers: Array<{ label: string; top: string; depth?: string }>;
  note: string;
};

// A step of the skin-descent mechanism (docs/mockups/treatments/13-xerf-page.html).
export type TreatmentDescentStep = {
  // The energy mode on the label above the title.
  tag: string;
  title: string;
  // Each entry is one line, as in the mockup.
  lines: string[];
};

// A layer on the depth ruler; top and height are shares of the skin picture.
export type TreatmentRulerLayer = { label: string; top: string; height: string };

// The page's hero, AT A GLANCE and HOW IT WORKS as one pinned scene: the skin
// cross-section rises from below to the hero's device and the energy goes
// down through it in three steps. The skin pictures are 3012 x 799 and match.
export type TreatmentMechanismDescent = {
  skin: string;
  // The energy of each step, on the same skin.
  energy: [string, string, string];
  label: string;
  layers: [TreatmentRulerLayer, TreatmentRulerLayer, TreatmentRulerLayer, TreatmentRulerLayer];
  // Phones (760px and below): touches the skin in place of the device.
  handpiece: { src: string; alt: string; width: number; height: number };
  note: string;
};

// Text steps (string) keep the older numbered list; illustrated steps
// (TreatmentMechanismStep) show the handpiece figures and need `handpiece`;
// screen steps go with `screen`, descent steps with `descent`.
export type TreatmentMechanism = {
  lead?: string;
  steps: string[] | TreatmentMechanismStep[] | TreatmentScreenStep[] | TreatmentDescentStep[];
  handpiece?: { src: string; width: number; height: number };
  screen?: TreatmentMechanismScreen;
  descent?: TreatmentMechanismDescent;
  needsReview?: boolean;
  illustration?: {
    src?: string;
    alt: string;
  };
};

export function isIllustratedMechanism(mechanism: TreatmentMechanism): mechanism is TreatmentMechanism & { steps: TreatmentMechanismStep[]; handpiece: NonNullable<TreatmentMechanism["handpiece"]> } {
  return Boolean(mechanism.handpiece) && mechanism.steps.length > 0 && mechanism.steps.every((step) => typeof step !== "string" && "base" in step);
}

export function isScreenMechanism(mechanism: TreatmentMechanism): mechanism is TreatmentMechanism & { steps: TreatmentScreenStep[]; screen: TreatmentMechanismScreen } {
  return Boolean(mechanism.screen) && mechanism.steps.length > 0 && mechanism.steps.every((step) => typeof step !== "string");
}

export function isDescentMechanism(mechanism: TreatmentMechanism): mechanism is TreatmentMechanism & { steps: TreatmentDescentStep[]; descent: TreatmentMechanismDescent } {
  return Boolean(mechanism.descent) && mechanism.steps.length === 3 && mechanism.steps.every((step) => typeof step !== "string" && "tag" in step);
}

// A device figure in the compare section, in the order of `columns` after
// the first ("구분") column.
export type TreatmentCompareFigure = {
  base: string;
  fx: string;
  color: string;
  device: { src: string; alt: string; width: number; height: number };
  // Phones (760px and below): where this device stands in the row (0 first)
  // and the skin pictures that fit that place, so the skin runs on.
  mobile?: { base: string; fx: string; order: number };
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
  // Small English label above the title (default by position: GENUINE,
  // ONE TIP, CERTIFICATE).
  label?: string;
  title: string;
  desc: string;
  needsReview?: boolean;
};

// TRANSDUCER · TIPS: one drawn tip per depth, lowered onto the skin once in view.
export type TreatmentDepthTips = {
  title: string;
  items: Array<{
    depth: string;
    color: string;
    layer: string;
    desc: string;
    image: string;
    // Focus depth in the 620 x 680 drawing, and the depth tag's height.
    focusY: number;
    tagTop: string;
    label: string;
  }>;
  layers: TreatmentLayerLabel[];
  note: string;
};

// A point on the shots face picture: x, y (in the picture) and delay (s).
export type TreatmentShotDot = readonly [number, number, number];

// SHOTS: pinned while the first option gives way to the second; the second
// adds its dots to the first's.
export type TreatmentShots = {
  title: string;
  image: { src: string; width: number; height: number };
  label: string;
  options: [TreatmentShotOption, TreatmentShotOption];
  // Share of the pinned scroll after which the second option shows.
  switchAt: number;
  note: string;
  // Phrase that ends the note's first line on phones.
  noteMobileLineEnd?: string;
  // Column link above the note.
  link?: { href: string; label: string };
};

export type TreatmentShotOption = {
  count: string;
  unit: string;
  desc: string;
  areas: string[];
  dots: readonly TreatmentShotDot[];
};

// EFFECTOR · TIPS: two tips with their size drawn on. Side by side on wide
// screens; on phones the section is pinned while the second slides in.
export type TreatmentEffectorTips = {
  title: string;
  items: [TreatmentEffectorTip, TreatmentEffectorTip];
  note: string;
};

export type TreatmentEffectorTip = {
  code: string;
  size: string;
  unit: string;
  area: string;
  desc: string;
  image: TreatmentImage;
  // The small shape before the size.
  swatch: { color: string; width: number; height: number; radius: number };
  // Dimension lines in a 1300 x 1080 drawing over the picture, and their
  // labels: below the width line and left of the height line.
  lines: string;
  width: { text: string; left: string; top: string };
  height: { text: string; left: string; top: string };
};

// TOGETHER: pinned while the second treatment is added to the first, in the
// picture and on the depth ruler.
export type TreatmentTogether = {
  title: string;
  label: string;
  images: [string, string];
  // The first layer fills only once the second treatment is added.
  layers: [TreatmentRulerLayer, TreatmentRulerLayer, TreatmentRulerLayer];
  options: [TreatmentTogetherOption, TreatmentTogetherOption];
  // Share of the pinned scroll after which the second treatment shows.
  switchAt: number;
  // Under the genuine items.
  note: string;
};

export type TreatmentTogetherOption = { name: string; added?: boolean; lines: string[] };

// BEFORE YOU DECIDE (볼패임): three checks next to one photo.
export type TreatmentHollowCheck = {
  // Small English label (default BEFORE YOU DECIDE).
  eyebrow?: string;
  title: string;
  // How many of the title's lines are light; the rest are bold (default 1).
  lightLines?: number;
  // Shown before 다른 시술이 맞습니다 instead of after SHOTS.
  beforeAlternatives?: boolean;
  image: TreatmentImage;
  items: Array<{ title: string; desc: string }>;
  link?: { href: string; label: string };
};

// ===== The shared scenes of 티타늄, 온다, 올리지오, 튠페이스 and 슈링크
// (docs/mockups/treatments/14 to 18) =====

// First screen: hero, AT A GLANCE (from `glance`) and IN NUMBERS change in
// place while the background stays.
export type TreatmentOpeningScene = {
  numbers: {
    values: string[];
    unit: string;
    title: string;
    items: Array<{ label: string; value: string }>;
  };
  // 티타늄: this picture opens the scene in front of the device, and the last
  // one takes the device's place at IN NUMBERS.
  people?: TreatmentImage & { width: number; height: number };
  closing?: TreatmentImage & { width: number; height: number };
};

// HOW IT WORKS: one skin picture; each step lays its heat over it and marks
// the layers it reaches (0 표피, 1 진피층, 2 피하지방층, 3 근막층).
export type TreatmentLayersScene = {
  title: string;
  label: string;
  // Green waves going down through the skin (온다).
  waves?: boolean;
  steps: Array<{
    title: string;
    // The title is a figure ("755 nm") and is set in the English typeface.
    figure?: boolean;
    lines: string[];
    image: string;
    layers: number[];
  }>;
};

// The drawing in a card. All but "clock" show a handpiece on the skin.
export type TreatmentCardMotion = "shr" | "stack" | "onda-3" | "onda-7" | "cooling" | "vibration" | "clock" | "dot" | "line";

export type TreatmentCardsScene = {
  eyebrow: string;
  title: string;
  items: Array<{
    label: string;
    title: string;
    lines: string[];
    motion?: TreatmentCardMotion;
    // A photo in place of a drawing. A card with neither shows its text alone.
    image?: TreatmentImage;
    needsReview?: boolean;
  }>;
  // Shown when at least one card has a drawing or a photo.
  note: string;
};

// One ellipse of light: its centre, radii and turn in degrees.
export type TreatmentLightEllipse = { cx: number; cy: number; rx: number; ry: number; rotate?: number };

// Light laid over the face photo, in its own pixels (1448 x 1086).
export type TreatmentFaceLight =
  | { kind: "bands"; halo: TreatmentLightEllipse; width: [number, number]; blur: 6 | 12; bands: Array<{ from: [number, number]; to: [number, number]; delay: number; d: string }> }
  | { kind: "line"; lines: Array<{ halo?: TreatmentLightEllipse; from: number; to: number; widths: [number, number, number, number]; d: string }> }
  | { kind: "cool"; halo: TreatmentLightEllipse; sparks: Array<[number, number, number, number]> }
  | { kind: "glow"; cx: number; cy: number; rotate: number; layers: Array<{ rx: number; ry: number; fill: string; opacity: number; pulse?: boolean }> }
  | { kind: "lens"; centre: [number, number]; radius: number; zoom: number; point: [number, number] }
  | { kind: "sweep"; rotate: [number, number, number]; rect: { x: number; y: number; width: number; height: number } }
  | { kind: "areas"; areas: Array<{ delay: number; d: string }> }
  | { kind: "dots"; points: Array<[number, number]> };

// 어떤 분께 맞을까요?: one face photo; the light and the text change.
export type TreatmentFaceScene = {
  image: TreatmentImage;
  // Which part of the photo stays in view where it is cropped (0 to 1).
  position: { x: number; y: number };
  // How far down the photo the light reaches (0 to 1 of its height): kept in
  // view where a low screen makes the photo shorter than in the mockup.
  reach: number;
  note: string;
  items: [TreatmentFaceItem, TreatmentFaceItem, TreatmentFaceItem];
  lights: [TreatmentFaceLight, TreatmentFaceLight, TreatmentFaceLight];
};

export type TreatmentFaceItem = { title: string; lines: string[] };

export type TreatmentScenesData = {
  opening: TreatmentOpeningScene;
  layers: TreatmentLayersScene;
  cards: TreatmentCardsScene;
  face: TreatmentFaceScene;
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
  // The name in section titles, where it is shorter than `name` (온다).
  headingName?: string;
  nameEn: string;
  kind: "device" | "injection";
  // Body sections from the treatment mockups (docs/mockups/treatments).
  layout?: "story";
  // The page's own soft colour and phone spacing, where its mockup has them.
  // The pages with `scenes` share those of 세르프.
  variant?: "xerf";
  // Text and emphasis colour. With `point`, short rules, bars, underlines and
  // the highlighter use `point` instead, and the brand colour is not used as
  // the text colour.
  accent: string;
  point?: string;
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
    // Colour laid over the photo on wide screens, and the photo's crop on phones.
    overlay?: string;
    mobilePosition?: string;
    // The text on the right of the photo, which keeps its brightness (티타늄).
    layout?: "photo-left";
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
  // With a title, the three latest published columns on this treatment are
  // listed under the hero (not with mechanism.screen.withHero or
  // mechanism.descent) and in the page's structured data.
  relatedColumnsTitle?: string;
  relatedColumnSlug?: string;
  relatedColumnImage?: string;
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
  depthTips?: TreatmentDepthTips;
  effectorTips?: TreatmentEffectorTips;
  shots?: TreatmentShots;
  together?: TreatmentTogether;
  hollow?: TreatmentHollowCheck;
  genuine?: TreatmentGenuineItem[];
  // The first screen, HOW IT WORKS, the cards and WHO IT SUITS in place of
  // `mechanism`, the tips sections and `suits`.
  scenes?: TreatmentScenesData;
};

export type InjectionTreatmentDetail = TreatmentDetailBase & {
  kind: "injection";
  products?: TreatmentProduct[];
  areas?: TreatmentArea[];
  duration?: ReviewableValue;
};

export type TreatmentDetail = DeviceTreatmentDetail | InjectionTreatmentDetail;
