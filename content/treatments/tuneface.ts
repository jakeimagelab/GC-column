import { alternativeOnda, alternativeUlthera, alternatives, drawingNote, faceAlt, photoNote, promiseCommon, sceneDoctor, sceneProcess, sharedDir } from "./scenes-common";
import { tunefaceLights } from "./tuneface-lights";
import type { DeviceTreatmentDetail } from "./types";

const dir = "/uploads/treatments/tuneface";

// Copy and line breaks follow docs/mockups/treatments/17-tuneface-page.html.
// Lines marked "원장 확인 대기" are shown as in the mockup while they are being
// checked; the mark is only here.
export const tunefaceTreatment: DeviceTreatmentDetail = {
  slug: "tuneface",
  category: "lifting",
  name: "튠페이스",
  nameEn: "TUNE FACE",
  kind: "device",
  layout: "story",
  variant: "xerf",
  accent: "#2A211C",
  point: "#EFB58C",
  accentSoft: "#F5F0ED",
  accentLight: "#F8DFCC",
  updatedAt: "2026-12-26",
  directorPhoto: {
    src: promiseCommon.backgroundImage,
    alt: promiseCommon.backgroundAlt,
  },
  hero: {
    eyebrow: "LIFTING · RF + ULTRASOUND",
    title: "튠페이스",
    titleEn: "TUNE FACE",
    // The page's description, from the mockup's own text.
    oneLiner: "고주파와 입체초음파로, 부위마다 깊이를 달리해\n열을 전하는 리프팅입니다.\n열이 모이는 깊이를 조절해, 더 깊은 진피층까지 데웁니다.",
    chips: [],
    image: {
      src: "/uploads/equipment/glory-equipment-tuneface.png",
      alt: "튠페이스 장비",
    },
  },
  glance: {
    lead: "고주파와 입체초음파로,\n부위마다 깊이를 달리해\n열을 전하는 리프팅입니다.",
    strong: "부위마다 깊이를 달리해",
    items: [],
  },
  scenes: {
    opening: {
      numbers: {
        values: ["40.68"],
        unit: "MHz",
        title: "고주파의 주파수",
        items: [
          { label: "에너지", value: "고주파 + 입체초음파" },
          { label: "방식", value: "여러 팁을 조합" },
        ],
      },
    },
    layers: {
      title: "튠페이스는\n어떻게 작용하나요?",
      label: "튠페이스 에너지가 피부 층에 닿는 모습을 나타낸 그림",
      steps: [
        { title: "고주파로 데우고", lines: ["물 분자를 빠르게 움직여,", "진피층 안에서 열을 만듭니다."], image: `${dir}/tuneface-1.webp`, layers: [1] },
        { title: "깊이를 바꾸고", lines: ["열이 모이는 깊이를 조절해,", "더 깊은 진피층까지 데웁니다."], image: `${dir}/tuneface-2.webp`, layers: [1] },
        { title: "입체초음파를 더해", lines: ["초음파 에너지로,", "지방층까지 함께 살핍니다."], image: `${dir}/tuneface-3.webp`, layers: [1, 2] },
      ],
    },
    // 원장 확인 대기: 팁 설명. A tip shows its text alone until its photo is
    // added as `image: { src, alt }`; 튠라이너 and 튠레가또 stay hidden.
    cards: {
      eyebrow: "TIPS",
      title: "한 가지가 아니라,\n여러 팁을 조합합니다",
      items: [
        { label: "TUNE FACE", title: "튠페이스", lines: ["얼굴의 좁은 부위를,", "탄탄하게 볼 때 씁니다."] },
        { label: "TUNE PERIORBITAL", title: "튠페리오비탈", lines: ["눈가 주변을,", "세심하게 볼 때 씁니다."] },
        { label: "TUNE LINER", title: "튠라이너", lines: ["쓰는 부위와 역할", "[원장 확인]"], needsReview: true },
        { label: "TUNE LEGATO", title: "튠레가또", lines: ["쓰는 부위와 역할", "[원장 확인]"], needsReview: true },
      ],
      note: drawingNote,
    },
    // 원장 확인 대기: 어떤 분께 맞을까요.
    face: {
      image: { src: `${sharedDir}/face-front.webp`, alt: faceAlt },
      position: { x: .49, y: .12 },
      reach: .82,
      note: photoNote,
      items: [
        { title: "부위마다 고민이 다른 분", lines: ["여러 팁을 조합해,", "부위별로 계획을 세웁니다."] },
        { title: "눈가 탄력이 고민인 분", lines: ["눈가에 맞는 팁으로,", "탄력 개선을 기대할 수 있습니다."] },
        { title: "얼굴선이 고민인 분", lines: ["고주파와 초음파를 함께 써,", "얼굴선 정리를 도울 수 있습니다."] },
      ],
      lights: tunefaceLights,
    },
  },
  alternatives: alternatives(alternativeUlthera, alternativeOnda),
  process: sceneProcess("튠페이스"),
  totalTime: { value: "[원장 확인]", needsReview: true },
  promise: promiseCommon,
  // 원장 확인 대기: FAQ, 정품 인증서 발급.
  faq: [
    {
      q: "팁을 하나만 쓰나요?",
      a: "한 가지 팁이 아니라, 여러 팁을 조합합니다.\n부위와 팁별로 에너지 양을 정합니다.",
      mobileLineEnds: ["팁이 아니라,", "조합합니다."],
    },
    {
      q: "시술 계획은 어떻게 세우나요?",
      a: "부위별 노화 상태를 먼저 살피고,\n환자마다 따로 차트를 만들어 계획합니다.",
      mobileLineEnds: ["먼저 살피고,"],
    },
    {
      q: "정품 인증서를 받을 수 있나요?",
      a: "정품 장비로 시술하고,\n시술 후 정품 인증서를 발급해 드립니다.",
      mobileLineEnds: ["시술하고,"],
    },
  ],
  relatedConcerns: [],
  bodyLocation: { value: "얼굴", needsReview: true },
  doctor: sceneDoctor,
  sources: [],
};
