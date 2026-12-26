import { alternatives, alternativeThermage, alternativeUlthera, drawingNote, faceAlt, photoNote, promiseTitanium, sceneDoctor, sceneProcess, sharedDir } from "./scenes-common";
import { titaniumLights } from "./titanium-lights";
import type { DeviceTreatmentDetail } from "./types";

const dir = "/uploads/treatments/titanium";

// Copy and line breaks follow docs/mockups/treatments/14-titanium-page.html.
// Lines marked "원장 확인 대기" or "광고 검토 대기" are shown as in the mockup
// while they are being checked; the mark is only here.
export const titaniumTreatment: DeviceTreatmentDetail = {
  slug: "titanium",
  category: "lifting",
  name: "티타늄",
  nameEn: "TITANIUM",
  kind: "device",
  layout: "story",
  variant: "xerf",
  accent: "#2A211C",
  point: "#C9A27E",
  accentSoft: "#F5F0ED",
  accentLight: "#EBDCCB",
  updatedAt: "2026-12-26",
  directorPhoto: {
    src: `${dir}/promise.webp`,
    alt: "티타늄 시술을 하는 대표원장 이호",
  },
  hero: {
    eyebrow: "LIFTING · LASER",
    title: "티타늄",
    titleEn: "TITANIUM",
    // The page's description: the AT A GLANCE text of the mockup.
    oneLiner: "세 가지 레이저 파장을 한 번에 내보내,\n얕은 층부터 깊은 층까지\n나눠 닿게 하는 리프팅입니다.",
    chips: [],
    image: {
      src: "/uploads/equipment/glory-equipment-titanium.png",
      alt: "티타늄레이저 장비",
    },
  },
  glance: {
    lead: "세 가지 레이저 파장을\n한 번에 내보내,\n얕은 층부터 깊은 층까지\n나눠 닿게 하는 리프팅입니다.",
    strong: "얕은 층부터 깊은 층까지",
    items: [],
  },
  scenes: {
    opening: {
      numbers: {
        values: ["755", "810", "1064"],
        unit: "nm",
        title: "세 가지 파장을 한 번에",
        items: [
          { label: "에너지", value: "다이오드 레이저" },
          { label: "쿨링", value: "피부 겉을 식히며 진행" },
        ],
      },
      people: { src: `${dir}/model.webp`, alt: "크림색 재킷을 입은 여성", width: 966, height: 1569 },
      closing: { src: `${dir}/trio.webp`, alt: "티타늄 TRIO 핸드피스 두 개", width: 1061, height: 1014 },
    },
    // 원장 확인 대기, 광고 검토 대기: 리프팅 효과 문구 전체.
    layers: {
      title: "세 파장은,\n어디까지 닿나요?",
      label: "티타늄 에너지가 피부 층에 닿는 모습을 나타낸 그림",
      steps: [
        { title: "755 nm", figure: true, lines: ["셋 중 가장 짧은 파장으로,", "피부 얕은 층에 닿습니다."], image: `${dir}/titanium-1.webp`, layers: [1] },
        { title: "810 nm", figure: true, lines: ["중간 파장으로,", "진피층에 열을 더합니다."], image: `${dir}/titanium-2.webp`, layers: [1] },
        { title: "1064 nm", figure: true, lines: ["셋 중 가장 긴 파장으로,", "더 깊은 곳까지 닿습니다."], image: `${dir}/titanium-3.webp`, layers: [1, 2] },
      ],
    },
    // 원장 확인 대기: SHR·STACK 설명.
    cards: {
      eyebrow: "MODES",
      title: "움직이거나 머무르거나,\n두 가지 모드를 씁니다",
      items: [
        { label: "IN MOTION", title: "SHR 모드", lines: ["핸드피스를 움직이며,", "넓은 부위에 고르게 전합니다."], motion: "shr" },
        { label: "STATIONARY", title: "STACK 모드", lines: ["한 자리에 머물러,", "에너지를 겹쳐 전합니다."], motion: "stack" },
      ],
      note: drawingNote,
    },
    // 원장 확인 대기, 광고 검토 대기: 어떤 분께 맞을까요.
    face: {
      image: { src: `${sharedDir}/face-q45.webp`, alt: faceAlt },
      position: { x: .52, y: .1 },
      reach: .79,
      note: photoNote,
      items: [
        { title: "탄력이 떨어진 분", lines: ["진피층에 열을 전해,", "탄력 개선을 기대할 수 있습니다."] },
        { title: "얼굴선이 고민인 분", lines: ["더 깊은 층까지 열을 전해,", "얼굴선 정리를 도울 수 있습니다."] },
        { title: "시술 부담을 덜고 싶은 분", lines: ["피부 겉을 식히며 진행해,", "뜨거운 느낌을 줄입니다."] },
      ],
      lights: titaniumLights,
    },
  },
  alternatives: alternatives(alternativeUlthera, alternativeThermage),
  process: sceneProcess("티타늄"),
  totalTime: { value: "[원장 확인]", needsReview: true },
  promise: promiseTitanium,
  // 원장 확인 대기: FAQ.
  faq: [
    {
      q: "티타늄 리프팅은 레이저인가요?",
      a: "네, 레이저입니다.\n755 · 810 · 1064nm 세 파장을 함께 내보냅니다.",
      mobileLineEnds: ["네, 레이저입니다."],
    },
    {
      q: "SHR과 STACK은 무엇이 다른가요?",
      a: "SHR은 핸드피스를 움직이며 넓게,\nSTACK은 한 자리에 머물러 겹쳐서 전합니다.",
      mobileLineEnds: ["움직이며 넓게,"],
    },
    {
      q: "에너지 양은 어떻게 정하나요?",
      a: "대표원장과 상담하면서,\n부위별로 에너지 양을 정합니다.",
      mobileLineEnds: ["상담하면서,"],
    },
  ],
  relatedConcerns: [],
  bodyLocation: { value: "얼굴", needsReview: true },
  doctor: sceneDoctor,
  sources: [],
};
