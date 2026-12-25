import type { DeviceTreatmentDetail } from "./types";

// TODO(launch): Solta Medical owns the current handpiece/tip reference images.
// Replace them with Solta Medical Korea-approved official assets, or secure written
// permission before production distribution.
export const thermageFlxTreatment: DeviceTreatmentDetail = {
  slug: "thermage-flx",
  category: "lifting",
  name: "써마지FLX",
  nameEn: "Thermage FLX",
  kind: "device",
  layout: "story",
  accent: "#4B2D73",
  accentSoft: "#F3EFF8",
  accentLight: "#C9B6E4",
  updatedAt: "2026-12-25",
  shortAnswer: {
    question: "써마지FLX, 어떤 분께 맞는 시술인가요?",
    answer: "[원장 확인]",
  },
  directorPhoto: {
    src: "/uploads/glory-home-hero-direct-care.webp",
    alt: "글로리의원 대표원장 이호가 직접 시술하는 모습",
  },
  hero: {
    eyebrow: "LIFTING · RADIOFREQUENCY",
    title: "써마지FLX",
    titleEn: "Thermage FLX",
    oneLiner: "핵심 쿨링 기술로 표면 손상은 줄이고,\n진피층에 고주파 에너지를 전달하는 리프팅입니다.",
    chips: [
      { label: "소요 시간", value: "[원장 확인]", needsReview: true },
      { label: "통증", value: "[원장 확인]", needsReview: true },
      { label: "일상 복귀", value: "[원장 확인]", needsReview: true },
    ],
    image: {
      src: "/uploads/treatments/thermage-flx/device-cutout.png",
      alt: "글로리의원에서 사용하는 써마지FLX 장비",
    },
  },
  glance: {
    lead: "고주파(RF) 에너지를\n진피층에 전달하는 리프팅입니다.\n표면은 식히고,\n피부 속은 데웁니다.",
    items: [
      { label: "어떤 분께", value: "[원장 확인]", needsReview: true },
      { label: "시간 · 통증", value: "[원장 확인]", needsReview: true },
      { label: "일상 복귀", value: "[원장 확인]", needsReview: true },
    ],
    video: {
      label: "써마지FLX,\n이런 분께 권해요",
    },
  },
  forYou: {
    recommend: ["[원장 확인]", "[원장 확인]", "[원장 확인]"],
    consultFirst: ["[원장 확인]", "[원장 확인]"],
    needsReview: true,
  },
  // Copy and line breaks follow docs/mockups/treatments/11-thermage-page.html.
  mechanism: {
    handpiece: { src: "/uploads/treatments/thermage-flx/steps/handpiece.webp", width: 309, height: 786 },
    steps: [
      {
        title: "밀착",
        lines: ["시술 팁을 피부에", "밀착합니다."],
        base: "/uploads/treatments/thermage-flx/steps/base-1.webp",
        fx: "/uploads/treatments/thermage-flx/steps/fx-1.webp",
        mobile: "/uploads/treatments/thermage-flx/steps/mw-1.webp",
        layers: [
          { label: "표피", top: "58.3%" },
          { label: "진피", top: "71.5%" },
          { label: "피하지방", top: "92%", mobileTop: "89%" },
        ],
      },
      {
        title: "진동과 쿨링",
        lines: ["진동과 쿨링이 먼저 시작돼", "피부를 보호합니다."],
        base: "/uploads/treatments/thermage-flx/steps/base-2.webp",
        fx: "/uploads/treatments/thermage-flx/steps/fx-2.webp",
        mobile: "/uploads/treatments/thermage-flx/steps/mw-2.webp",
        vibration: true,
      },
      {
        title: "고주파 전달",
        lines: ["고주파 열이 진피층 깊이", "전달되고, 진동은 계속됩니다."],
        base: "/uploads/treatments/thermage-flx/steps/base-3.webp",
        fx: "/uploads/treatments/thermage-flx/steps/fx-3.webp",
        mobile: "/uploads/treatments/thermage-flx/steps/mw-3.webp",
        vibration: true,
      },
      {
        title: "쿨링 유지",
        lines: ["쿨링이 이어지며", "열감의 부담을 줄여줍니다."],
        base: "/uploads/treatments/thermage-flx/steps/base-4.webp",
        fx: "/uploads/treatments/thermage-flx/steps/fx-4.webp",
        mobile: "/uploads/treatments/thermage-flx/steps/mw-4.webp",
        vibration: true,
      },
      {
        title: "마무리 쿨링",
        lines: ["마지막까지 쿨링으로", "피부를 보호합니다."],
        base: "/uploads/treatments/thermage-flx/steps/base-5.webp",
        fx: "/uploads/treatments/thermage-flx/steps/fx-5.webp",
        mobile: "/uploads/treatments/thermage-flx/steps/mw-5.webp",
      },
    ],
  },
  compare: {
    caption: "써마지FLX, 울쎄라, 세르프 비교",
    columns: ["구분", "써마지FLX", "울쎄라피프라임", "세르프"],
    highlightColumn: 1,
    rows: [
      { label: "에너지", values: ["고주파(RF)", "초음파", "고주파(RF)"] },
      { label: "주로 닿는 층", values: ["진피층", "피하지방 · 근막층", "진피층 + 더 깊은 층"], strong: true },
      { label: "이런 고민에", values: ["[원장 확인]", "[원장 확인]", "[원장 확인]"], needsReview: true },
    ],
    figures: [
      {
        base: "/uploads/treatments/thermage-flx/compare/base-1.webp",
        fx: "/uploads/treatments/thermage-flx/compare/fx-1.webp",
        color: "#4B2D73",
        device: { src: "/uploads/equipment/glory-equipment-thermage-flx.png", alt: "써마지FLX 장비", width: 458, height: 860 },
      },
      {
        base: "/uploads/treatments/thermage-flx/compare/base-2.webp",
        fx: "/uploads/treatments/thermage-flx/compare/fx-2.webp",
        color: "#F2C12E",
        device: { src: "/uploads/equipment/glory-equipment-ulthera-prime.png", alt: "울쎄라피프라임 장비", width: 511, height: 860 },
      },
      {
        base: "/uploads/treatments/thermage-flx/compare/base-3.webp",
        fx: "/uploads/treatments/thermage-flx/compare/fx-3.webp",
        color: "#F4ABA2",
        device: { src: "/uploads/equipment/glory-equipment-xerf.png", alt: "세르프 장비", width: 480, height: 860 },
      },
    ],
    layers: [
      { label: "표피", top: "48.9%" },
      { label: "진피", top: "58%" },
      { label: "피하지방", top: "74.4%" },
      { label: "근막층", top: "86.8%" },
    ],
    columnLink: {
      href: "/column/xerf-vs-thermage",
      label: "세르프와 써마지 비교 칼럼 →",
    },
  },
  suits: {
    items: [
      {
        image: { src: "/uploads/treatments/thermage-flx/fit/texture.webp", alt: "피부결과 모공 확대 그림" },
        title: "탄력, 피부결, 모공이\n신경 쓰이는 분",
        desc: "써마지는 진피층 콜라겐을 자극해,\n피부 탄력과 관련이 깊은 시술입니다.",
      },
      {
        image: { src: "/uploads/treatments/thermage-flx/fit/collagen.webp", alt: "콜라겐 섬유 확대 그림" },
        title: "처짐보다 탄력 때문에\n나이 들어 보이는 분",
        desc: "울쎄라와 둘 중 하나만 고른다면,\n써마지를 선택하는 편이 좋습니다.",
      },
      {
        image: { src: "/uploads/treatments/thermage-flx/fit/dermis.webp", alt: "써마지 에너지가 진피층에 모이는 그림" },
        title: "볼살이 빠질까 봐\n울쎄라가 걱정되는 분",
        desc: "써마지는 피부 진피층에\n에너지를 모아서 넣습니다.",
      },
    ],
  },
  alternatives: {
    cards: [
      {
        slug: "ulthera-prime",
        name: "울쎄라피프라임",
        text: "하관에 살이 두둑하고,\n팔자 위 살이 처져 보일 때",
        color: "#F2C12E",
        tone: "dark",
        background: "/uploads/treatments/hero/ulthera-prime.webp",
        device: { src: "/uploads/equipment/glory-equipment-ulthera-prime.png", alt: "울쎄라피프라임 장비", width: 511, height: 860 },
      },
      {
        slug: "xerf",
        name: "세르프",
        text: "탄력과 함께,\n안쪽 리프팅까지 보고 싶을 때",
        color: "#F4ABA2",
        tone: "light",
        background: "/uploads/treatments/hero/xerf.webp",
        device: { src: "/uploads/equipment/glory-equipment-xerf.png", alt: "세르프 장비", width: 480, height: 860 },
      },
    ],
    note: "둘 다 필요한 경우도 많습니다.",
    noteStrong: "원장이 직접 피부를 보고 함께 정합니다.",
    columnLink: {
      href: "/column/thermage-vs-ulthera",
      label: "울쎄라 써마지, 어떤 시술이 내게 잘 맞을까? →",
    },
  },
  handpieceTips: {
    handpiece: {
      src: "/uploads/treatments/thermage-flx/handpiece.png",
      alt: "써마지FLX 싱글 핸드피스",
      title: "싱글 핸드피스",
      desc: "핸드피스 교체 없이 얼굴부터 바디까지\n진동 · 쿨링 기능 내장",
    },
    tips: [
      { name: "토탈 팁", size: "4.0 cm²", area: "얼굴 · 바디", src: "/uploads/treatments/thermage-flx/tip-total-4.png" },
      { name: "아이 팁", size: "0.25 cm²", area: "눈꺼풀 · 눈가", src: "/uploads/treatments/thermage-flx/tip-eye.png" },
    ],
    intro: "핸드피스는 그대로,\n부위에 따라 크기가 다른\n일회용 정품 팁만 바꿔 끼웁니다.",
    zoom: {
      image: { src: "/uploads/treatments/thermage-flx/face.webp", width: 1448, height: 1086 },
      label: "얼굴 전체에서 눈가로 확대되는 장면",
      eye: { x: 466, y: 196 },
      scale: { desktop: 2.35, mobile: 1.95 },
      switchAt: 0.64,
      tips: [
        {
          name: "토탈 팁",
          size: "4.0 cm²",
          areas: ["얼굴", "바디"],
          desc: "넓은 면적을 고르게\n시술하는 기본 팁입니다.",
          image: "/uploads/treatments/thermage-flx/tip-total.webp",
          color: "#D24FB4",
        },
        {
          name: "아이 팁",
          size: "0.25 cm²",
          areas: ["눈꺼풀", "눈가"],
          desc: "눈가처럼 좁고 얇은 부위를\n위한 작은 팁입니다.",
          image: "/uploads/treatments/thermage-flx/tip-eye.webp",
          color: "#5FB446",
        },
      ],
    },
    imageCredit: "제품 이미지 출처 Solta Medical",
    note: "글로리의원 보유 팁 [원장 확인]",
    noteNeedsReview: true,
  },
  genuine: [
    { title: "정품 장비 · 정품 팁", desc: "써마지FLX 정품 장비와\n정품 팁을 사용합니다." },
    { title: "1인 1팁 · 눈앞에서 개봉", desc: "[원장 확인]", needsReview: true },
    { title: "정품 팁 인증서 발급", desc: "시술 후 정품 팁 인증서를\n발급해 드립니다." },
  ],
  process: [
    { step: 1, title: "원장 1:1 상담" },
    { step: 2, title: "써마지 과정 설명" },
    { step: 3, title: "클렌징 및 준비" },
    { step: 4, title: "써마지FLX 시술" },
    { step: 5, title: "마무리 케어" },
    { step: 6, title: "주의사항 안내" },
  ],
  totalTime: { value: "[원장 확인]", needsReview: true },
  painResult: {
    pain: { label: "아픈가요?", value: "통증 정도와 마취 방법 [원장 확인]", needsReview: true },
    result: { label: "언제부터 달라지나요?\n몇 번 받나요?", value: "변화 시점과 권장 횟수 [원장 확인]", needsReview: true },
  },
  promise: {
    backgroundImage: "/uploads/glory-treatment-pigment-1.webp",
    backgroundAlt: "대표원장 이호의 시술 모습",
    quote: "가족에게 권하지 못하는 시술이라면,\n환자에게도 권하지 않겠습니다.",
    signature: "대표원장 이호",
    items: [
      "가족에게 권하지 못하는 시술은\n권하지 않습니다.",
      "상담을 진행한 원장이\n직접 시술합니다.",
      "시술 후 불편감이 생기면,\n끝까지 사후관리를 합니다.",
    ],
  },
  care: {
    before: ["[원장 확인]", "[원장 확인]"],
    after: ["[원장 확인]", "[원장 확인]"],
    needsReview: true,
  },
  faq: [
    {
      q: "써마지FLX는 어떤 시술인가요?",
      a: "고주파(RF) 에너지를 진피층에 전달하는 리프팅 시술입니다.\n핵심 쿨링 기술로 표면 피부조직의 손상은 줄이면서 에너지를 전달합니다.",
    },
    { q: "써마지FLX는 아픈가요?", a: "[원장 확인]", needsReview: true },
    { q: "몇 번 받아야 하나요?", a: "[원장 확인]", needsReview: true },
    { q: "울쎄라피프라임과 함께 받아도 되나요?", a: "[원장 확인]", needsReview: true },
    { q: "시술 후 바로 일상생활이 가능한가요?", a: "[원장 확인]", needsReview: true },
  ],
  relatedColumnsTitle: "써마지 관련 원장 칼럼",
  relatedColumnSlug: "xerf-vs-thermage",
  relatedConcerns: [
    { label: "처짐·탄력", href: "/column/category/lifting?concern=sagging" },
    { label: "주름·볼륨", href: "/column/category/lifting?concern=wrinkle-volume" },
  ],
  bodyLocation: { value: "얼굴", needsReview: true },
  doctor: {
    name: "이호",
    title: "대표원장",
    reviewedAt: "[원장 확인]",
    needsReview: true,
    careers: [
      "現 글로리의원 대표원장",
      "前 리쥬미의원 원장",
      "前 바오밥성형외과 원장",
      "한양대학교 의과대학 졸업",
    ],
  },
  sources: [
    { label: "Thermage FLX 공식 안내", href: "https://www.thermage.com/" },
  ],
};
