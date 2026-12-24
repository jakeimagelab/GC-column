// Treatment page heroes (docs/mockups/treatments/10-treatment-hero.html).
// Every treatment page shares TreatmentHero; what differs per treatment lives here.
// Copy and line breaks follow the mockup exactly: each `lines` entry is one line.

export type TreatmentHeroTitlePart = { text: string; bold?: boolean };

export type TreatmentHeroVisual = {
  eyebrow: string;
  // Thin and bold parts of the title, in order. Joined, they are also the breadcrumb label.
  title: TreatmentHeroTitlePart[];
  lines: string[];
  // Light backgrounds use dark text (#2A211C); dark backgrounds use white text.
  tone: "light" | "dark";
  backgroundColor: string;
  background: string;
  // Phones show the background only behind the device; this picks the visible part.
  mobileBackgroundPosition: string;
  image: { src: string; alt: string; width: number; height: number };
};

export const treatmentHeroes: Record<string, TreatmentHeroVisual> = {
  "ulthera-prime": {
    eyebrow: "LIFTING · FOCUSED ULTRASOUND",
    title: [{ text: "울쎄라피 " }, { text: "프라임", bold: true }],
    lines: ["더 정밀해진 초음파 리프팅", "미국 FDA 승인"],
    tone: "dark",
    backgroundColor: "#1C1A1A",
    background: "/uploads/treatments/hero/ulthera-prime.webp",
    mobileBackgroundPosition: "78% 50%",
    image: { src: "/uploads/equipment/glory-equipment-ulthera-prime.png", alt: "울쎄라피 프라임 장비", width: 511, height: 860 },
  },
  "thermage-flx": {
    eyebrow: "LIFTING · RADIOFREQUENCY",
    title: [{ text: "써마지" }, { text: "FLX", bold: true }],
    lines: ["핵심 쿨링 기술로 표면 손상은 줄이고,", "진피층에 고주파 에너지를 전달하는 리프팅입니다."],
    tone: "light",
    backgroundColor: "#E6DBDB",
    background: "/uploads/treatments/hero/thermage-flx.webp",
    mobileBackgroundPosition: "80% 50%",
    image: { src: "/uploads/equipment/glory-equipment-thermage-flx.png", alt: "써마지FLX 장비", width: 458, height: 860 },
  },
  xerf: {
    eyebrow: "LIFTING · RADIOFREQUENCY",
    title: [{ text: "세르프", bold: true }],
    lines: ["고주파에 더 깊은 층", "모드를 더한 리프팅"],
    tone: "light",
    backgroundColor: "#D8CBC3",
    background: "/uploads/treatments/hero/xerf.webp",
    mobileBackgroundPosition: "78% 50%",
    image: { src: "/uploads/equipment/glory-equipment-xerf.png", alt: "세르프 장비", width: 480, height: 860 },
  },
  titanium: {
    eyebrow: "LIFTING · LASER",
    title: [{ text: "티타늄" }, { text: "레이저", bold: true }],
    lines: ["3파장 리프팅"],
    tone: "light",
    backgroundColor: "#EBE0D6",
    background: "/uploads/treatments/hero/titanium.webp",
    mobileBackgroundPosition: "84% 50%",
    image: { src: "/uploads/equipment/glory-equipment-titanium.png", alt: "티타늄레이저 장비", width: 410, height: 860 },
  },
  onda: {
    eyebrow: "LIFTING · MICROWAVE",
    title: [{ text: "온다", bold: true }, { text: " 리프팅" }],
    lines: ["2.45GHz 극초단파(Coolwaves®) 에너지를", "목표 조직에 전달해, 피하지방과 피부 탄력 고민을", "함께 살피는 비침습적 에너지 시술입니다."],
    tone: "light",
    backgroundColor: "#DEDBC9",
    background: "/uploads/treatments/hero/onda.webp",
    mobileBackgroundPosition: "74% 50%",
    image: { src: "/uploads/equipment/glory-equipment-onda.png", alt: "온다 리프팅 장비", width: 410, height: 860 },
  },
  oligio: {
    eyebrow: "LIFTING · RADIOFREQUENCY",
    title: [{ text: "올리지오", bold: true }],
    lines: ["고주파 리프팅"],
    tone: "light",
    backgroundColor: "#D0D1D7",
    background: "/uploads/treatments/hero/oligio.webp",
    mobileBackgroundPosition: "84% 50%",
    image: { src: "/uploads/equipment/glory-equipment-oligio.png", alt: "올리지오 장비", width: 425, height: 860 },
  },
  tuneface: {
    eyebrow: "LIFTING · RF + ULTRASOUND",
    title: [{ text: "튠페이스", bold: true }],
    lines: ["고주파와 입체초음파로 리프팅"],
    tone: "light",
    backgroundColor: "#EDDED1",
    background: "/uploads/treatments/hero/tuneface.webp",
    mobileBackgroundPosition: "72% 50%",
    image: { src: "/uploads/equipment/glory-equipment-tuneface.png", alt: "튠페이스 장비", width: 442, height: 860 },
  },
  shurink: {
    eyebrow: "LIFTING · ULTRASOUND",
    title: [{ text: "슈링크", bold: true }],
    lines: ["초음파 리프팅"],
    tone: "dark",
    backgroundColor: "#1D2821",
    background: "/uploads/treatments/hero/shurink.webp",
    mobileBackgroundPosition: "86% 50%",
    image: { src: "/uploads/equipment/glory-equipment-shurink.png", alt: "슈링크 장비", width: 411, height: 860 },
  },
};

export function getTreatmentHero(slug: string): TreatmentHeroVisual | undefined {
  return treatmentHeroes[slug];
}
