import type { TreatmentAlternatives, TreatmentDoctor, TreatmentStep } from "./types";

// What the five pages with the shared scenes (docs/mockups/treatments/14 to 18)
// have in common: the same text and pictures on each of them.

export const sharedDir = "/uploads/treatments/shared";

export const drawingNote = "이해를 돕기 위한 그림입니다";
export const photoNote = "연출된 이미지입니다";
export const faceAlt = "고민 부위를 보여주는 여성의 얼굴";

// 원장 확인 대기: 시술 진행 순서.
export function sceneProcess(name: string): TreatmentStep[] {
  return [
    { step: 1, title: "원장 1:1 상담" },
    { step: 2, title: "시술 부위 디자인" },
    { step: 3, title: "클렌징 및 준비" },
    { step: 4, title: `${name} 시술` },
    { step: 5, title: "마무리 케어" },
    { step: 6, title: "주의사항 안내" },
  ];
}

const promiseText = {
  quote: "가족에게 권하지 못하는 시술이라면,\n환자에게도 권하지 않겠습니다.",
  signature: "대표원장 이호",
  items: [
    "가족에게 권하지 못하는 시술은\n권하지 않습니다.",
    "상담을 진행한 원장이\n직접 시술합니다.",
    "시술 후 불편감이 생기면,\n끝까지 사후관리를 합니다.",
  ] as [string, string, string],
};

export const promiseTitanium = {
  ...promiseText,
  backgroundImage: "/uploads/treatments/titanium/promise.webp",
  backgroundAlt: "티타늄 시술을 하는 대표원장 이호",
  layout: "photo-left" as const,
};

export const promiseCommon = {
  ...promiseText,
  backgroundImage: "/uploads/treatments/ulthera-prime/promise.webp",
  backgroundAlt: "대표원장 이호의 시술 모습",
  overlay: "rgba(24,22,22,.7)",
  mobilePosition: "30% 30%",
};

type AlternativeCard = TreatmentAlternatives["cards"][number];

export const alternativeUlthera: AlternativeCard = {
  slug: "ulthera-prime",
  name: "울쎄라피 프라임",
  text: "깊은 층을,\n더 강하게 당기고 싶을 때",
  color: "#F2C12E",
  tone: "dark",
  background: "/uploads/treatments/hero/ulthera-prime.webp",
  device: { src: "/uploads/equipment/glory-equipment-ulthera-prime.png", alt: "울쎄라피 프라임 장비", width: 511, height: 860 },
};

export const alternativeThermage: AlternativeCard = {
  slug: "thermage-flx",
  name: "써마지FLX",
  text: "진피층 탄력에,\n집중하고 싶을 때",
  color: "#4B2D73",
  tone: "light",
  background: "/uploads/treatments/hero/thermage-flx.webp",
  device: { src: "/uploads/equipment/glory-equipment-thermage-flx.png", alt: "써마지FLX 장비", width: 458, height: 860 },
};

export const alternativeXerf: AlternativeCard = {
  slug: "xerf",
  name: "세르프",
  text: "탄력과 리프팅을,\n함께 보고 싶을 때",
  color: "#F4ABA2",
  tone: "light",
  background: "/uploads/treatments/hero/xerf.webp",
  device: { src: "/uploads/equipment/glory-equipment-xerf.png", alt: "세르프 장비", width: 480, height: 860 },
};

export const alternativeOnda: AlternativeCard = {
  slug: "onda",
  name: "온다 리프팅",
  text: "지방과 탄력이,\n함께 고민일 때",
  color: "#A9D3A0",
  tone: "light",
  background: "/uploads/treatments/hero/onda.webp",
  device: { src: "/uploads/equipment/glory-equipment-onda.png", alt: "온다 리프팅 장비", width: 410, height: 860 },
};

export function alternatives(...cards: AlternativeCard[]): TreatmentAlternatives {
  return {
    cards,
    note: "둘 다 필요한 경우도 많습니다.",
    noteStrong: "원장이 직접 피부를 보고 함께 정합니다.",
  };
}

export const sceneDoctor: TreatmentDoctor = {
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
};
