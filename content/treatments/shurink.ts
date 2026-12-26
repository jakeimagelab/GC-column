import { alternativeThermage, alternativeUlthera, alternatives, drawingNote, faceAlt, photoNote, promiseCommon, sceneDoctor, sceneProcess, sharedDir } from "./scenes-common";
import { shurinkLights } from "./shurink-lights";
import type { DeviceTreatmentDetail } from "./types";

const dir = "/uploads/treatments/shurink";

// Copy and line breaks follow docs/mockups/treatments/18-shurink-page.html.
// Lines marked "원장 확인 대기" are shown as in the mockup while they are being
// checked; the mark is only here.
export const shurinkTreatment: DeviceTreatmentDetail = {
  slug: "shurink",
  category: "lifting",
  name: "슈링크",
  nameEn: "SHURINK",
  kind: "device",
  layout: "story",
  variant: "xerf",
  accent: "#2A211C",
  point: "#6FA99A",
  accentSoft: "#F5F0ED",
  accentLight: "#CFE3DD",
  updatedAt: "2026-12-26",
  directorPhoto: {
    src: promiseCommon.backgroundImage,
    alt: promiseCommon.backgroundAlt,
  },
  hero: {
    eyebrow: "LIFTING · ULTRASOUND",
    title: "슈링크",
    titleEn: "SHURINK",
    // The page's description, from the mockup's own text.
    oneLiner: "초음파를 한 점에 모아, 피부 겉을 건너뛰고,\n근막층까지 열을 전하는 리프팅입니다.\n노멀 모드는 점으로, MP 모드는 선처럼 이어서 에너지를 전합니다.",
    chips: [],
    image: {
      src: "/uploads/equipment/glory-equipment-shurink.png",
      alt: "슈링크 장비",
    },
  },
  glance: {
    lead: "초음파를 한 점에 모아,\n피부 겉을 건너뛰고,\n근막층까지 열을 전하는\n리프팅입니다.",
    strong: "근막층까지",
    items: [],
  },
  scenes: {
    opening: {
      // 원장 확인 대기: 1.5·3.0·4.5mm 깊이.
      numbers: {
        values: ["1.5", "3.0", "4.5"],
        unit: "mm",
        title: "깊이를 나눠 모으는 초음파",
        items: [
          { label: "에너지", value: "집속 초음파 HIFU" },
          { label: "방식", value: "점과 선, 두 가지" },
        ],
      },
    },
    // 원장 확인 대기: 1.5·3.0·4.5mm 깊이.
    layers: {
      title: "깊이마다,\n어디에 모이나요?",
      label: "슈링크 에너지가 피부 층에 닿는 모습을 나타낸 그림",
      steps: [
        { title: "1.5 mm", figure: true, lines: ["얕은 진피층에,", "촘촘하게 에너지를 모읍니다."], image: `${dir}/shurink-1.webp`, layers: [1] },
        { title: "3.0 mm", figure: true, lines: ["진피층 아래에,", "중간 깊이로 에너지를 모읍니다."], image: `${dir}/shurink-2.webp`, layers: [1, 2] },
        { title: "4.5 mm", figure: true, lines: ["근막층에 응고점을 만들어,", "안쪽 리프팅을 돕습니다."], image: `${dir}/shurink-3.webp`, layers: [1, 2, 3] },
      ],
    },
    cards: {
      eyebrow: "MODES",
      title: "점으로 모으고,\n선으로 넓게 펼칩니다",
      items: [
        { label: "DOT", title: "노멀 모드", lines: ["점 모양으로 에너지를 모아,", "깊은 리프팅을 볼 때 씁니다."], motion: "dot" },
        { label: "LINE", title: "MP 모드", lines: ["에너지를 잘게 나눠 이어,", "넓고 부드럽게 전합니다."], motion: "line" },
      ],
      note: drawingNote,
    },
    // 원장 확인 대기: 어떤 분께 맞을까요.
    face: {
      image: { src: `${sharedDir}/face-side.webp`, alt: faceAlt },
      position: { x: .42, y: .2 },
      reach: .79,
      note: photoNote,
      items: [
        { title: "처짐이 시작된 분", lines: ["근막층까지 에너지를 전해,", "리프팅 효과를 기대할 수 있습니다."] },
        { title: "턱선이 고민인 분", lines: ["깊이를 나눠 시술해,", "얼굴선 정리를 도울 수 있습니다."] },
        { title: "시술 시간이 부담스러운 분", lines: ["기존 슈링크보다 조사가 빨라,", "시술 시간을 줄일 수 있습니다."] },
      ],
      lights: shurinkLights,
    },
  },
  alternatives: alternatives(alternativeUlthera, alternativeThermage),
  process: sceneProcess("슈링크"),
  totalTime: { value: "[원장 확인]", needsReview: true },
  promise: promiseCommon,
  // 원장 확인 대기: FAQ, 기존보다 빠른 조사.
  faq: [
    {
      q: "울쎄라와 무엇이 다른가요?",
      a: "둘 다 초음파를 모아 쓰지만, 장비와 방식이 다릅니다.\n처진 정도를 보고, 맞는 쪽을 정합니다.",
      mobileLineEnds: ["모아 쓰지만,", "다릅니다.", "정도를 보고,"],
    },
    {
      q: "노멀과 MP, 무엇이 다른가요?",
      a: "노멀 모드는 점으로,\nMP 모드는 선처럼 이어서 에너지를 전합니다.",
      mobileLineEnds: ["점으로,"],
    },
    {
      q: "기존 슈링크와 무엇이 다른가요?",
      a: "슈링크 유니버스는 조사 속도가 더 빠르고,\n두 가지 모드를 쓸 수 있습니다.",
      mobileLineEnds: ["더 빠르고,"],
    },
  ],
  relatedConcerns: [],
  bodyLocation: { value: "얼굴", needsReview: true },
  doctor: sceneDoctor,
  sources: [],
};
