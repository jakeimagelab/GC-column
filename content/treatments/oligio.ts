import { alternativeThermage, alternativeXerf, alternatives, drawingNote, faceAlt, photoNote, promiseCommon, sceneDoctor, sceneProcess, sharedDir } from "./scenes-common";
import { oligioLights } from "./oligio-lights";
import type { DeviceTreatmentDetail } from "./types";

const dir = "/uploads/treatments/oligio";

// Copy and line breaks follow docs/mockups/treatments/16-oligio-page.html.
// Lines marked "원장 확인 대기" are shown as in the mockup while they are being
// checked; the mark is only here.
export const oligioTreatment: DeviceTreatmentDetail = {
  slug: "oligio",
  category: "lifting",
  name: "올리지오",
  nameEn: "OLIGIO",
  kind: "device",
  layout: "story",
  variant: "xerf",
  accent: "#2A211C",
  point: "#A9B4D0",
  accentSoft: "#F5F0ED",
  accentLight: "#DDE2EE",
  updatedAt: "2026-12-26",
  directorPhoto: {
    src: promiseCommon.backgroundImage,
    alt: promiseCommon.backgroundAlt,
  },
  hero: {
    eyebrow: "LIFTING · RADIOFREQUENCY",
    title: "올리지오",
    titleEn: "OLIGIO",
    // The page's description, from the mockup's own text.
    oneLiner: "진피층까지 열을 전해, 콜라겐 합성을 돕는\n고주파 리프팅입니다.\n피부 겉은 식히고, 진피층까지 고주파를 전합니다.",
    chips: [],
    image: {
      src: "/uploads/equipment/glory-equipment-oligio.png",
      alt: "올리지오 장비",
    },
  },
  glance: {
    lead: "진피층까지 열을 전해,\n콜라겐 합성을 돕는\n고주파 리프팅입니다.",
    strong: "콜라겐 합성",
    items: [],
  },
  scenes: {
    opening: {
      // 원장 확인 대기: 마취 필요 없음.
      numbers: {
        values: ["6.78"],
        unit: "MHz",
        title: "고주파의 주파수",
        items: [
          { label: "주로 닿는 층", value: "진피층" },
          { label: "마취", value: "필요 없음" },
        ],
      },
    },
    layers: {
      title: "올리지오는\n어떻게 작용하나요?",
      label: "올리지오 에너지가 피부 층에 닿는 모습을 나타낸 그림",
      steps: [
        { title: "진피층에 열을", lines: ["피부 겉은 식히고,", "진피층까지 고주파를 전합니다."], image: `${dir}/oligio-1.webp`, layers: [1] },
        { title: "콜라겐 합성을 돕고", lines: ["열 자극으로 콜라겐이 만들어지며,", "탄력 개선을 기대할 수 있습니다."], image: `${dir}/oligio-2.webp`, layers: [1] },
      ],
    },
    // 원장 확인 대기: 진동의 통증 부담 완화, 마취 필요 없음.
    cards: {
      eyebrow: "COMFORT",
      title: "부담은 덜고,\n시술은 편안하게",
      items: [
        { label: "COOLING", title: "쿨링", lines: ["강한 쿨링으로,", "피부 겉을 식힙니다."], motion: "cooling" },
        { label: "VIBRATION", title: "진동", lines: ["진동을 함께 주어,", "통증 부담을 줄입니다."], motion: "vibration" },
        { label: "NO ANESTHESIA", title: "마취 없이", lines: ["마취가 필요 없어,", "기다리는 시간을 줄입니다."], motion: "clock" },
      ],
      note: drawingNote,
    },
    // 원장 확인 대기: 어떤 분께 맞을까요.
    face: {
      image: { src: `${sharedDir}/face-cheek.webp`, alt: faceAlt },
      position: { x: .35, y: .4 },
      reach: .88,
      note: photoNote,
      items: [
        { title: "처짐이 고민인 분", lines: ["진피층에 열을 전해,", "탄력 개선을 기대할 수 있습니다."] },
        { title: "모공이 고민인 분", lines: ["피부가 탄탄해지면서,", "모공이 덜 도드라져 보일 수 있습니다."] },
        { title: "피부결을 함께 보고 싶은 분", lines: ["탄력과 함께,", "피부결 개선을 기대할 수 있습니다."] },
      ],
      lights: oligioLights,
    },
  },
  alternatives: alternatives(alternativeThermage, alternativeXerf),
  process: sceneProcess("올리지오"),
  totalTime: { value: "[원장 확인]", needsReview: true },
  promise: promiseCommon,
  // 원장 확인 대기: FAQ, 마취 필요 없음, 진동의 통증 부담 완화.
  faq: [
    {
      q: "마취를 해야 하나요?",
      a: "마취가 필요 없습니다.\n쿨링과 진동으로 통증 부담을 줄입니다.",
      mobileLineEnds: ["필요 없습니다."],
    },
    {
      q: "써마지와 무엇이 다른가요?",
      a: "둘 다 6.78MHz 고주파를 쓰지만, 장비와 팁이 다릅니다.\n어느 쪽이 맞는지는, 피부 상태를 보고 정합니다.",
      mobileLineEnds: ["쓰지만,", "팁이 다릅니다.", "맞는지는,"],
    },
    {
      q: "언제부터 달라지나요?",
      a: "시술 직후 탄탄해진 느낌이 들 수 있고,\n콜라겐이 만들어지면서 변화를 기대할 수 있습니다.",
      mobileLineEnds: ["들 수 있고,"],
    },
  ],
  relatedConcerns: [],
  bodyLocation: { value: "얼굴", needsReview: true },
  doctor: sceneDoctor,
  sources: [],
};
