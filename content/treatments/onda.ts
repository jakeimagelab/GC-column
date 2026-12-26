import { alternativeUlthera, alternativeXerf, alternatives, drawingNote, faceAlt, photoNote, promiseCommon, sceneDoctor, sceneProcess, sharedDir } from "./scenes-common";
import { ondaLights } from "./onda-lights";
import type { DeviceTreatmentDetail } from "./types";

const dir = "/uploads/treatments/onda";

// Copy and line breaks follow docs/mockups/treatments/15-onda-page.html.
// Lines marked "원장 확인 대기" are shown as in the mockup while they are being
// checked; the mark is only here.
export const ondaTreatment: DeviceTreatmentDetail = {
  slug: "onda",
  category: "lifting",
  name: "온다 리프팅",
  headingName: "온다",
  nameEn: "ONDA LIFTING",
  kind: "device",
  layout: "story",
  variant: "xerf",
  accent: "#2A211C",
  point: "#A9D3A0",
  accentSoft: "#F5F0ED",
  accentLight: "#DCEBD8",
  updatedAt: "2026-12-26",
  directorPhoto: {
    src: promiseCommon.backgroundImage,
    alt: promiseCommon.backgroundAlt,
  },
  hero: {
    eyebrow: "LIFTING · MICROWAVE",
    title: "온다 리프팅",
    titleEn: "ONDA LIFTING",
    // The page's description, from the mockup's own text.
    oneLiner: "2.45GHz 극초단파로, 지방층에 열을 전하고\n탄력까지 함께 살피는 리프팅입니다.\n핸드피스가 피부 겉을 식혀, 표면의 온도 상승을 줄입니다.",
    chips: [],
    image: {
      src: "/uploads/equipment/glory-equipment-onda.png",
      alt: "온다 리프팅 장비",
    },
  },
  glance: {
    lead: "2.45GHz 극초단파로,\n지방층에 열을 전하고\n탄력까지 함께 살피는\n리프팅입니다.",
    strong: "지방층",
    items: [],
  },
  scenes: {
    opening: {
      numbers: {
        values: ["2.45"],
        unit: "GHz",
        title: "극초단파의 주파수",
        items: [
          { label: "주로 닿는 층", value: "피하지방층" },
          { label: "쿨링", value: "피부 겉을 식히며 진행" },
        ],
      },
    },
    layers: {
      title: "온다는\n어떻게 작용하나요?",
      label: "온다 에너지가 피부 층에 닿는 모습을 나타낸 그림",
      waves: true,
      steps: [
        { title: "겉은 차갑게", lines: ["핸드피스가 피부 겉을 식혀,", "표면의 온도 상승을 줄입니다."], image: `${dir}/onda-1.webp`, layers: [0] },
        { title: "지방층에 열을", lines: ["극초단파가 겉을 지나,", "지방층에서 열로 바뀝니다."], image: `${dir}/onda-2.webp`, layers: [2] },
        { title: "탄력까지 함께", lines: ["진피층에도 열이 더해져,", "탄력 개선을 기대할 수 있습니다."], image: `${dir}/onda-3.webp`, layers: [1, 2] },
      ],
    },
    // 원장 확인 대기: 핸드피스 3mm·7mm 구분과 설명.
    cards: {
      eyebrow: "HANDPIECE",
      title: "깊이가 다른,\n두 가지 핸드피스",
      items: [
        { label: "POCKET", title: "3 mm", lines: ["진피층을 중심으로,", "탄력을 볼 때 씁니다."], motion: "onda-3" },
        { label: "SHALLOW", title: "7 mm", lines: ["지방층을 중심으로,", "얼굴선을 볼 때 씁니다."], motion: "onda-7" },
      ],
      note: drawingNote,
    },
    // 원장 확인 대기: 어떤 분께 맞을까요.
    face: {
      image: { src: `${sharedDir}/face-jaw.webp`, alt: faceAlt },
      position: { x: .6, y: .35 },
      reach: .86,
      note: photoNote,
      items: [
        { title: "턱선이 무거워 보이는 분", lines: ["지방층에 에너지를 전해,", "얼굴선 정리를 도울 수 있습니다."] },
        { title: "지방과 탄력이 함께 고민인 분", lines: ["한 번의 시술에서,", "두 가지를 함께 살핍니다."] },
        { title: "볼륨이 적은 얼굴이라면", lines: ["지방층에 작용하는 장비라서,", "상담에서 먼저 확인합니다."] },
      ],
      lights: ondaLights,
    },
  },
  alternatives: alternatives(alternativeUlthera, alternativeXerf),
  process: sceneProcess("온다"),
  totalTime: { value: "[원장 확인]", needsReview: true },
  promise: promiseCommon,
  // 원장 확인 대기: FAQ.
  faq: [
    {
      q: "온다는 고주파인가요?",
      a: "고주파가 아니라,\n2.45GHz 극초단파를 쓰는 장비입니다.",
      mobileLineEnds: ["고주파가 아니라,"],
    },
    {
      q: "피부 겉이 뜨겁지는 않나요?",
      a: "핸드피스에 쿨링 기능이 있어,\n피부 겉을 식히면서 진행합니다.",
      mobileLineEnds: ["기능이 있어,"],
    },
    {
      q: "볼살이 적어도 받을 수 있나요?",
      a: "피부 두께와 지방량을 먼저 확인하고,\n맞지 않으면 다른 시술을 안내합니다.",
      mobileLineEnds: ["먼저 확인하고,"],
    },
  ],
  relatedConcerns: [],
  bodyLocation: { value: "얼굴", needsReview: true },
  doctor: sceneDoctor,
  sources: [],
};
