import type { DeviceTreatmentDetail } from "./types";
import { ultheraShots300Dots, ultheraShots400Dots } from "./ulthera-prime-dots";

const dir = "/uploads/treatments/ulthera-prime";

// Copy and line breaks follow docs/mockups/treatments/12-ulthera-page.html.
// Items the mockup does not cover wait for 원장 확인 and stay hidden.
export const ultheraPrimeTreatment: DeviceTreatmentDetail = {
  slug: "ulthera-prime",
  category: "lifting",
  name: "울쎄라피 프라임",
  nameEn: "Ultherapy PRIME",
  kind: "device",
  layout: "story",
  accent: "#2A211C",
  point: "#F2C12E",
  accentSoft: "#F6F1E2",
  accentLight: "#FBE3A0",
  updatedAt: "2026-12-25",
  directorPhoto: {
    src: `${dir}/promise.webp`,
    alt: "대표원장 이호의 시술 모습",
  },
  hero: {
    eyebrow: "LIFTING · FOCUSED ULTRASOUND",
    title: "울쎄라피 프라임",
    titleEn: "Ultherapy PRIME",
    oneLiner: "초음파 에너지를 한 점에 모아,\n피부를 건너뛰고\n피하지방층과 근막층에\n전달하는 리프팅입니다.",
    chips: [
      { label: "소요 시간", value: "[원장 확인]", needsReview: true },
      { label: "통증", value: "[원장 확인]", needsReview: true },
      { label: "일상 복귀", value: "[원장 확인]", needsReview: true },
    ],
    image: {
      src: "/uploads/equipment/glory-equipment-ulthera-prime.png",
      alt: "울쎄라피 프라임 장비",
    },
  },
  glance: {
    lead: "초음파 에너지를 한 점에 모아,\n피부를 건너뛰고\n피하지방층과 근막층에\n전달하는 리프팅입니다.",
    strong: "피하지방층과 근막층",
    items: [
      { label: "어떤 분께", value: "[원장 확인]", needsReview: true },
      { label: "시간 · 통증", value: "[원장 확인]", needsReview: true },
      { label: "일상 복귀", value: "[원장 확인]", needsReview: true },
    ],
  },
  forYou: {
    recommend: ["[원장 확인]", "[원장 확인]", "[원장 확인]"],
    consultFirst: ["[원장 확인]", "[원장 확인]"],
    needsReview: true,
  },
  mechanism: {
    screen: {
      withHero: true,
      room: `${dir}/room.webp`,
      device: { src: `${dir}/device.webp`, width: 1024, height: 1536 },
      monitor: { x: 246, y: 128, width: 531, height: 279 },
      skin: `${dir}/skin.webp`,
      label: "울쎄라피 프라임 장비 화면 속으로 들어가면 피부 단면이 나타나고, 피하지방층 3.0mm와 근막층 4.5mm 깊이에 에너지가 점으로 모이는 그림",
      layers: [
        { label: "진피층", top: "27%" },
        { label: "피하지방층", top: "52.17%", depth: "3.0 mm" },
        { label: "근막층", top: "75.67%", depth: "4.5 mm" },
      ],
      note: "이해를 돕기 위한 그림입니다",
    },
    steps: [
      { title: "피부 속을 봅니다", lines: ["초음파 화면으로 피부층을", "실시간으로 확인합니다."] },
      { title: "깊이를 정합니다", lines: ["피하지방층 3.0mm,", "근막층 4.5mm 깊이를 타겟합니다."] },
      { title: "한 점에 모읍니다", lines: ["피부를 건너뛰고, 정한 깊이의", "한 점에 에너지를 집중합니다."] },
      { title: "간격을 두고 이어 갑니다", lines: ["일정한 간격으로 점을 남기며,", "깊은 층을 자극합니다."] },
    ],
  },
  compare: {
    caption: "울쎄라피 프라임, 써마지, 세르프 비교",
    columns: ["구분", "써마지FLX", "울쎄라피 프라임", "세르프"],
    highlightColumn: 2,
    rows: [
      { label: "에너지", values: ["고주파(RF)", "초음파", "고주파(RF)"] },
      { label: "주로 닿는 층", values: ["진피층", "피하지방 · 근막층", "진피층 + 더 깊은 층"], strong: true },
    ],
    figures: [
      {
        base: "/uploads/treatments/thermage-flx/compare/base-1.webp",
        fx: "/uploads/treatments/thermage-flx/compare/fx-1.webp",
        mobile: { base: "/uploads/treatments/thermage-flx/compare/base-2.webp", fx: "/uploads/treatments/ulthera-prime/compare/cmp-2.webp", order: 1 },
        color: "#4B2D73",
        device: { src: "/uploads/equipment/glory-equipment-thermage-flx.png", alt: "써마지FLX 장비", width: 458, height: 860 },
      },
      {
        base: "/uploads/treatments/thermage-flx/compare/base-2.webp",
        fx: "/uploads/treatments/thermage-flx/compare/fx-2.webp",
        mobile: { base: "/uploads/treatments/thermage-flx/compare/base-1.webp", fx: "/uploads/treatments/ulthera-prime/compare/cmp-1.webp", order: 0 },
        color: "#F2C12E",
        device: { src: "/uploads/equipment/glory-equipment-ulthera-prime.png", alt: "울쎄라피 프라임 장비", width: 511, height: 860 },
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
      href: "/column/thermage-vs-ulthera",
      label: "울쎄라와 써마지 비교 칼럼 →",
    },
  },
  suits: {
    items: [
      {
        image: { src: `${dir}/fit/jaw.webp`, alt: "얼굴 아래쪽과 턱선" },
        title: "하관에 살이 두둑해\n신경 쓰이는 분",
        desc: "울쎄라는 깊은 층을 당기는\n리프팅 장비입니다.",
      },
      {
        image: { src: `${dir}/fit/fold.webp`, alt: "팔자 위쪽 볼" },
        title: "팔자 위로 처진 살이\n눈에 띄는 분",
        desc: "써마지와 둘 중 하나만 고른다면,\n울쎄라를 선택하는 편이 좋습니다.",
      },
      {
        image: { src: `${dir}/fit/chin.webp`, alt: "턱라인과 턱 아래" },
        title: "이중턱과 턱라인을\n정리하고 싶은 분",
        desc: "얼굴이 작은 분이라면,\n300샷으로도 충분할 수 있습니다.",
      },
    ],
  },
  alternatives: {
    cards: [
      {
        slug: "thermage-flx",
        name: "써마지FLX",
        text: "처짐보다 탄력 때문에,\n나이 들어 보일 때",
        color: "#4B2D73",
        tone: "light",
        background: "/uploads/treatments/hero/thermage-flx.webp",
        device: { src: "/uploads/equipment/glory-equipment-thermage-flx.png", alt: "써마지FLX 장비", width: 458, height: 860 },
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
  depthTips: {
    title: "초록 팁과 파란 팁,\n두 깊이를 나눠 시술합니다",
    items: [
      {
        depth: "3.0",
        color: "#109676",
        layer: "피하지방층",
        desc: "중간 깊이의 피하지방층에\n에너지를 모읍니다.",
        image: `${dir}/tip-1.webp`,
        focusY: 519,
        tagTop: "61.62%",
        label: "3.0mm 초록 팁이 피하지방층에 에너지를 모으는 그림",
      },
      {
        depth: "4.5",
        color: "#0A4094",
        layer: "근막층",
        desc: "가장 깊은 근막층에\n에너지를 모읍니다.",
        image: `${dir}/tip-2.webp`,
        focusY: 622,
        tagTop: "69.19%",
        label: "4.5mm 파란 팁이 근막층에 에너지를 모으는 그림",
      },
    ],
    layers: [
      { label: "표피", top: "48.4%" },
      { label: "진피", top: "58%" },
      { label: "피하지방", top: "70%" },
      { label: "근막층", top: "91.6%" },
    ],
    note: "이해를 돕기 위한 그림입니다",
  },
  shots: {
    title: "300샷과 400샷,\n무엇이 다른가요?",
    image: { src: "/uploads/treatments/thermage-flx/face.webp", width: 1448, height: 1086 },
    label: "300샷은 턱라인과 이중턱, 400샷은 이마를 제외한 얼굴 전체와 이중턱까지 시술하는 부위를 점으로 나타낸 그림",
    options: [
      {
        count: "300",
        unit: "샷",
        desc: "얼굴이 작은 분,\n턱라인과 이중턱 위주로 받는 분께 권합니다.",
        areas: ["턱라인", "이중턱"],
        dots: ultheraShots300Dots,
      },
      {
        count: "400",
        unit: "샷",
        desc: "이마를 제외한 얼굴 전체와\n이중턱까지 시술합니다.",
        areas: ["얼굴 전체 (이마 제외)", "이중턱"],
        dots: ultheraShots400Dots,
      },
    ],
    switchAt: 0.42,
    note: "얼굴의 점은 시술 부위를 나타낸 그림으로, 실제 샷의 위치나 개수와 다릅니다.",
    noteMobileLineEnd: "그림으로,",
    link: { href: "/column/ulthera-prime-shots", label: "울쎄라 300샷과 400샷, 효과 차이? →" },
  },
  genuine: [
    { label: "SHOTS", title: "샷 수는 얼굴을 보고 정합니다", desc: "지방층의 두께와 양, 피부 두께,\n근막층이 처진 정도를 함께 봅니다." },
    { label: "ENERGY", title: "에너지값도 중요합니다", desc: "에너지값은 4단계입니다.\n얼굴에 맞춰 원장이 직접 조절합니다." },
    { label: "GENUINE", title: "정품 장비 · 정품 팁", desc: "울쎄라피 프라임 정품 장비와\n정품 팁을 사용합니다." },
    { label: "CERTIFICATE", title: "정품 팁 인증서 발급", desc: "시술 후 정품 팁 인증서를\n발급해 드립니다." },
  ],
  hollow: {
    title: "볼이 패일까 걱정된다면,\n세 가지를 봅니다",
    image: { src: `${dir}/cheek.webp`, alt: "볼에 울쎄라 팁을 밀착한 모습" },
    items: [
      { title: "부위별로 나눠 설계", desc: "샷 수를 무조건 늘리지 않고,\n부위마다 나누어 정합니다." },
      { title: "옆볼은 세심하게", desc: "유지인대가 있는 옆볼에\n샷이 몰리지 않게 합니다." },
      { title: "턱 보톡스는 신중하게", desc: "함께 받을 때는 얼굴형에 맞춰,\n용량과 부위를 정합니다." },
    ],
    link: { href: "/column/ulthera-low-volume-face", label: "울쎄라 볼패임이 생기는 이유와 예방법 →" },
  },
  process: [
    { step: 1, title: "원장 1:1 상담" },
    { step: 2, title: "울쎄라 과정 설명" },
    { step: 3, title: "클렌징 · 마취크림" },
    { step: 4, title: "울쎄라 시술" },
    { step: 5, title: "마무리 케어" },
    { step: 6, title: "주의사항 안내" },
  ],
  totalTime: { value: "[원장 확인]", needsReview: true },
  painResult: {
    pain: { label: "아픈가요?", value: "통증 정도와 마취 방법 [원장 확인]", needsReview: true },
    result: { label: "언제부터 달라지나요?\n몇 번 받나요?", value: "변화 시점과 권장 횟수 [원장 확인]", needsReview: true },
  },
  promise: {
    backgroundImage: `${dir}/promise.webp`,
    backgroundAlt: "대표원장 이호의 시술 모습",
    overlay: "rgba(24,22,22,.7)",
    mobilePosition: "30% 30%",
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
      q: "울쎄라는 샷 수가 제일 중요한가요?",
      a: "샷 수가 중요한 것은 맞습니다.\n다만 울쎄라도 의사가 에너지값을 설정하고 시술합니다.\n에너지값은 4단계로 차이가 있어, 얼굴에 맞춰 조절하는 것도 중요합니다.",
      mobileLineEnds: ["맞습니다.", "의사가", "시술합니다.", "차이가 있어,"],
    },
    {
      q: "얼마나 자주 받나요?",
      a: "보통 일 년에 한 번, 빠르면 8~10개월 전후로 한 번 받습니다.\n시술 이후에 회복이 필요하기 때문입니다.",
      mobileLineEnds: ["일 년에 한 번,", "받습니다."],
    },
    {
      q: "울쎄라는 아픈가요?",
      a: "마취크림을 30~40분 이상 충분히 바른 뒤 시술합니다.\n400~500샷 정도까지는 충분히 참으면서 받으시는 경우가 대부분입니다.",
      mobileLineEnds: ["30~40분 이상", "시술합니다.", "참으면서"],
    },
    {
      q: "써마지와 함께 받아도 되나요?",
      a: "네. 울쎄라는 피하지방층과 근막층에, 써마지FLX는 진피층에 에너지를 전달합니다.\n서로 경쟁하는 관계가 아니라, 보완하는 관계입니다.",
      mobileLineEnds: ["근막층에,", "진피층에", "전달합니다.", "아니라,"],
    },
  ],
  relatedColumnsTitle: "울쎄라 관련 원장 칼럼",
  relatedColumnSlug: "ulthera-prime-shots",
  relatedColumnImage: `${dir}/column.webp`,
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
  sources: [],
};
