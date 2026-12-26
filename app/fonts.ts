import {
  Cormorant_Garamond,
  Montserrat,
  Nanum_Myeongjo,
  Nanum_Pen_Script,
  Noto_Sans_KR,
  Noto_Serif_KR,
  Tinos,
} from "next/font/google";

export const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  weight: ["300", "400", "500", "700"],
  preload: false,
  display: "swap",
});

export const montserrat = Montserrat({
  variable: "--font-montserrat",
  weight: ["300", "400", "700"],
  subsets: ["latin"],
  display: "swap",
});

// Montserrat 500 for the treatment hero label only. A separate family, so text
// elsewhere that asks for weight 500 keeps rendering as it does today.
export const montserratMedium = Montserrat({
  weight: "500",
  subsets: ["latin"],
  preload: false,
  display: "swap",
});

// Montserrat 600 for the depth number drawn on the 울쎄라 tips only.
export const montserratSemibold = Montserrat({
  weight: "600",
  subsets: ["latin"],
  preload: false,
  display: "swap",
});

// Montserrat 800 for the outlined words on /concerns only.
export const montserratExtraBold = Montserrat({
  weight: "800",
  subsets: ["latin"],
  preload: false,
  display: "swap",
});

export const nanumPenScript = Nanum_Pen_Script({
  variable: "--font-nanum-pen-script",
  weight: "400",
  subsets: ["latin"],
  preload: false,
  display: "swap",
});

export const columnMyeongjo = Nanum_Myeongjo({
  variable: "--font-column-myeongjo",
  weight: "400",
  preload: false,
  display: "swap",
});

export const notoSerifKr = Noto_Serif_KR({
  variable: "--font-noto-serif-kr",
  weight: ["300", "400", "500"],
  preload: false,
  display: "swap",
});

export const cormorantGaramond = Cormorant_Garamond({
  variable: "--font-cormorant-garamond",
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  display: "swap",
});

// English column logo ("Glory's Column"): docs/mockups/column/10-column-main-scroll.
export const logoTinos = Tinos({
  variable: "--font-logo",
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
});
