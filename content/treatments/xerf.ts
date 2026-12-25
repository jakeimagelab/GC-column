import type { DeviceTreatmentDetail } from "./types";

const dir = "/uploads/treatments/xerf";
const thermage = "/uploads/treatments/thermage-flx";
const ulthera = "/uploads/treatments/ulthera-prime";

// Copy and line breaks follow docs/mockups/treatments/13-xerf-page.html.
// Items the mockup does not cover wait for 원장 확인 and stay hidden
// (needsReview). Lines marked "원장 확인 대기" or "광고 검토 대기" are shown as
// in the mockup while they are being checked; the mark is only here.
export const xerfTreatment: DeviceTreatmentDetail = {
  slug: "xerf",
  category: "lifting",
  name: "세르프",
  nameEn: "XERF",
  kind: "device",
  layout: "story",
  variant: "xerf",
  accent: "#2A211C",
  point: "#F4ABA2",
  accentSoft: "#F5F0ED",
  accentLight: "#FAD5CE",
  updatedAt: "2026-12-26",
  directorPhoto: {
    src: `${ulthera}/promise.webp`,
    alt: "대표원장 이호의 시술 모습",
  },
  hero: {
    eyebrow: "LIFTING · RADIOFREQUENCY",
    title: "세르프",
    titleEn: "XERF",
    oneLiner: "써마지처럼 진피층에\n고주파 에너지를 넣고,\n더 깊은 층을 위한 DEEP 모드를\n더한 리프팅입니다.",
    chips: [
      { label: "소요 시간", value: "[원장 확인]", needsReview: true },
      { label: "통증", value: "[원장 확인]", needsReview: true },
      { label: "일상 복귀", value: "[원장 확인]", needsReview: true },
    ],
    image: {
      src: "/uploads/equipment/glory-equipment-xerf.png",
      alt: "세르프 장비",
    },
  },
  glance: {
    lead: "써마지처럼 진피층에\n고주파 에너지를 넣고,\n더 깊은 층을 위한 DEEP 모드를\n더한 리프팅입니다.",
    strong: "더 깊은 층을 위한 DEEP 모드",
    items: [
      { label: "어떤 분께", value: "[원장 확인]", needsReview: true },
      { label: "시간 · 통증", value: "[원장 확인]", needsReview: true },
      { label: "일상 복귀", value: "[원장 확인]", needsReview: true },
    ],
  },
  mechanism: {
    descent: {
      skin: `${dir}/skin.webp`,
      energy: [`${dir}/shallow.webp`, `${dir}/deep.webp`, `${dir}/all.webp`],
      label: "세르프 장비 아래로 피부 단면이 올라오고, 진피층에서 피하지방층과 근막층까지 고주파 에너지가 내려가는 그림",
      layers: [
        { label: "표피", top: "11.9%", height: "4.4%" },
        { label: "진피층", top: "16.9%", height: "21.8%" },
        { label: "피하지방층", top: "39.3%", height: "30.4%" },
        { label: "근막층", top: "70.3%", height: "8.2%" },
      ],
      handpiece: { src: `${dir}/hand.webp`, alt: "피부에 닿은 세르프 핸드피스", width: 376, height: 2052 },
      note: "이해를 돕기 위한 그림입니다",
    },
    steps: [
      { tag: "6.78 MHz", title: "진피층을 데웁니다", lines: ["써마지와 같은 6.78MHz 고주파로,", "진피층에 에너지를 넣습니다."] },
      { tag: "DEEP · 2 MHz", title: "더 깊이 내려갑니다", lines: ["2MHz DEEP 모드가,", "피하지방층과 근막층까지 닿습니다."] },
      { tag: "WIDE", title: "전체 층에 고르게 넣습니다", lines: ["한 점이 아니라 넓은 면적으로,", "전체 층에 에너지를 고르게 넣습니다."] },
    ],
  },
  // 원장 확인 대기: 팁 종류(E40, i05)와 설명 문구.
  effectorTips: {
    title: "파란 팁과 노란 팁,\n부위에 맞춰 바꿔 씁니다",
    items: [
      {
        code: "EFFECTOR E40",
        size: "20 × 20",
        unit: "mm",
        area: "전체 부위",
        desc: "넓은 면적에 한 번에,\n에너지를 고르게 넣습니다.",
        image: { src: `${dir}/tip-blue.webp`, alt: "세르프 파란 팁" },
        swatch: { color: "#1B7DB3", width: 32, height: 32, radius: 5 },
        lines: "M228.2 839.5L618.2 1034.5M228.2 821.5l0.0 36.0M618.2 1016.5l0.0 36.0M171.5 410.7L171.5 773.1M155.5 402.7l32.0 16.0M155.5 765.1l32.0 16.0",
        width: { text: "20 mm", left: "32.55%", top: "86.76%" },
        height: { text: "20 mm", left: "13.19%", top: "54.81%" },
      },
      {
        code: "XERF i05",
        size: "5 × 10",
        unit: "mm",
        area: "좁고 얇은 부위",
        desc: "작은 팁으로,\n좁은 곳까지 세심하게 시술합니다.",
        image: { src: `${dir}/tip-yellow.webp`, alt: "세르프 노란 팁" },
        swatch: { color: "#EADB87", width: 16, height: 8, radius: 2 },
        lines: "M233.7 857.4L443.9 969.5M233.7 839.4l0.0 36.0M443.9 951.5l0.0 36.0M179.8 669.4L179.8 796.6M163.8 660.8l32.0 17.1M163.8 788.0l32.0 17.1",
        width: { text: "10 mm", left: "26.06%", top: "84.58%" },
        height: { text: "5 mm", left: "13.83%", top: "67.87%" },
      },
    ],
    note: "이해를 돕기 위한 그림입니다",
  },
  compare: {
    caption: "세르프, 써마지, 울쎄라 비교",
    columns: ["구분", "써마지FLX", "울쎄라피 프라임", "세르프"],
    highlightColumn: 3,
    rows: [
      { label: "에너지", values: ["고주파(RF)", "초음파", "고주파(RF)"] },
      { label: "주로 닿는 층", values: ["진피층", "피하지방 · 근막층", "진피층 + 더 깊은 층"], strong: true },
    ],
    figures: [
      {
        base: `${thermage}/compare/base-1.webp`,
        fx: `${thermage}/compare/fx-1.webp`,
        mobile: { base: `${thermage}/compare/base-2.webp`, fx: `${dir}/cmp-2.webp`, order: 1 },
        color: "#4B2D73",
        device: { src: "/uploads/equipment/glory-equipment-thermage-flx.png", alt: "써마지FLX 장비", width: 458, height: 860 },
      },
      {
        base: `${thermage}/compare/base-2.webp`,
        fx: `${thermage}/compare/fx-2.webp`,
        mobile: { base: `${thermage}/compare/base-3.webp`, fx: `${dir}/cmp-3.webp`, order: 2 },
        color: "#F2C12E",
        device: { src: "/uploads/equipment/glory-equipment-ulthera-prime.png", alt: "울쎄라피 프라임 장비", width: 511, height: 860 },
      },
      {
        base: `${thermage}/compare/base-3.webp`,
        fx: `${thermage}/compare/fx-3.webp`,
        mobile: { base: `${thermage}/compare/base-1.webp`, fx: `${dir}/cmp-1.webp`, order: 0 },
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
      label: "세르프와 써마지FLX의 차이, 누구에게 맞을까요? →",
    },
  },
  suits: {
    items: [
      {
        image: { src: `${dir}/fit-deep.webp`, alt: "진피층에서 깊은 층까지 에너지가 닿는 피부 단면" },
        title: "탄력과 안쪽 리프팅을\n함께 보고 싶은 분",
        desc: "피부 탄력은 물론,\n안쪽 리프팅 효과까지 기대할 수 있습니다.",
      },
      {
        // 광고 검토 대기: "볼살이 걱정되는 분".
        image: { src: `${ulthera}/fit/fold.webp`, alt: "볼과 팔자 주변" },
        title: "울쎄라를 받고 싶지만,\n볼살이 걱정되는 분",
        desc: "피하지방을 지키면서,\n탄력과 리프팅을 함께 볼 수 있습니다.",
      },
      {
        image: { src: `${thermage}/face.webp`, alt: "얼굴 옆모습" },
        title: "써마지 단독 시술이\n조금 부담스러운 분",
        desc: "세르프 하나로,\n탄력과 리프팅을 함께 볼 수 있습니다.",
      },
    ],
  },
  hollow: {
    eyebrow: "TURN IT AROUND",
    // 광고 검토 대기: "오히려 장점이 될 수 있습니다".
    title: "울쎄라만큼\n깊이 못 넣는 것이,\n오히려 장점이\n될 수 있습니다",
    lightLines: 2,
    beforeAlternatives: true,
    image: { src: `${dir}/consult.webp`, alt: "대표원장 이호가 진료실에서 상담하는 모습" },
    items: [
      { title: "진피층에 더 많이", desc: "고주파 장비라서, 깊은 층보다\n진피층에 에너지가 더 많이 들어갑니다." },
      { title: "깊은 층은 울쎄라보다 약하게", desc: "깊은 층까지 닿지만,\n울쎄라만큼 강하지는 않습니다." },
      { title: "그래서 맞는 분이 있습니다", desc: "얼굴 지방 감소가 걱정된다면,\n세르프를 먼저 살펴봅니다." },
    ],
  },
  alternatives: {
    cards: [
      {
        slug: "thermage-flx",
        name: "써마지FLX",
        text: "진피층 탄력에,\n집중하고 싶을 때",
        color: "#4B2D73",
        tone: "light",
        background: "/uploads/treatments/hero/thermage-flx.webp",
        device: { src: "/uploads/equipment/glory-equipment-thermage-flx.png", alt: "써마지FLX 장비", width: 458, height: 860 },
      },
      {
        slug: "ulthera-prime",
        name: "울쎄라피 프라임",
        text: "깊은 층을,\n더 강하게 당기고 싶을 때",
        color: "#F2C12E",
        tone: "dark",
        background: "/uploads/treatments/hero/ulthera-prime.webp",
        device: { src: "/uploads/equipment/glory-equipment-ulthera-prime.png", alt: "울쎄라피 프라임 장비", width: 511, height: 860 },
      },
    ],
    note: "둘 다 필요한 경우도 많습니다.",
    noteStrong: "원장이 직접 피부를 보고 함께 정합니다.",
    columnLink: {
      href: "/column/thermage-vs-ulthera",
      label: "울쎄라 써마지, 어떤 시술이 내게 잘 맞을까? →",
    },
  },
  together: {
    title: "울쎄라만 받으면,\n세르프는 필요 없나요?",
    label: "울쎄라는 피하지방층과 근막층에 점으로, 세르프는 전체 피부층에 넓게 에너지를 넣는 그림",
    images: [`${dir}/with-1.webp`, `${dir}/with-2.webp`],
    layers: [
      { label: "진피층", top: "16.9%", height: "21.8%" },
      { label: "피하지방층", top: "39.3%", height: "30.4%" },
      { label: "근막층", top: "70.3%", height: "8.2%" },
    ],
    options: [
      { name: "울쎄라", lines: ["피하지방층과 근막층에,", "좁은 라인으로 골라 넣습니다."] },
      { name: "세르프", added: true, lines: ["울쎄라로 닿지 않는 피부층까지,", "넓은 면적으로 고르게 넣습니다."] },
    ],
    switchAt: 0.42,
    note: "이해를 돕기 위한 그림입니다",
  },
  genuine: [
    { label: "20s – EARLY 30s", title: "피부 탄력이 좋다면", desc: "울쎄라만으로도\n만족하기 쉽습니다." },
    { label: "LATE 30s – 40s+", title: "탄력이 떨어졌다면", desc: "울쎄라에 세르프 같은 고주파 시술을\n함께 보는 편이 좋습니다." },
    // 원장 확인 대기: 깊이 3단계 조절.
    { label: "DEPTH", title: "깊이를 3단계로 조절합니다", desc: "얕은 층, 중간 층, 깊은 층 가운데\n피부에 맞는 깊이를 고릅니다." },
    // 원장 확인 대기: "한 번 쓴 팁은 다시 쓰지 않습니다".
    { label: "EFFECTOR", title: "부위에 맞춘 일회용 팁", desc: "시술 부위에 맞는 팁을 끼우고,\n한 번 쓴 팁은 다시 쓰지 않습니다." },
  ],
  // 원장 확인 대기: 시술 진행 순서.
  process: [
    { step: 1, title: "원장 1:1 상담" },
    { step: 2, title: "세르프 과정 설명" },
    { step: 3, title: "클렌징" },
    { step: 4, title: "세르프 시술" },
    { step: 5, title: "마무리 케어" },
    { step: 6, title: "주의사항 안내" },
  ],
  totalTime: { value: "[원장 확인]", needsReview: true },
  promise: {
    backgroundImage: `${ulthera}/promise.webp`,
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
  faq: [
    {
      q: "세르프가 좋은가요, 써마지가 좋은가요?",
      qMobileLineEnd: "좋은가요,",
      a: "피부 진피층에 최대한 많은 에너지를 넣고 싶다면 써마지,\n피부 탄력뿐 아니라 안쪽까지 에너지를 함께 넣어,\n리프팅 효과도 같이 보고 싶다면 세르프가 좋은 선택입니다.",
      mobileLineEnds: ["많은 에너지를", "싶다면 써마지,", "안쪽까지", "함께 넣어,", "보고 싶다면"],
    },
    {
      q: "보통 어느 연령대가 선택하나요?",
      a: "세르프는 써마지 단독 시술이 조금 부담스러운 30~40대에서 많이 하시고,\n울쎄라 병합 효과를 얻고 싶은 50~60대도 선택하기 좋습니다.",
      mobileLineEnds: ["단독 시술이", "부담스러운", "하시고,", "얻고 싶은"],
    },
  ],
  relatedColumnsTitle: "세르프 관련 원장 칼럼",
  relatedColumnSlug: "xerf-vs-thermage",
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
