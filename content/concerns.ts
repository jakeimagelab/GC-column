// Text of the 피부 고민 page (/concerns), as in docs/mockups/concerns/01-skin-concern.html.
// One array item is one line on screen; `strong` lines are bold.

const photo = (number: string) => `/uploads/concerns/glory-concern-${number}.webp`;
const layer = (name: string) => `/uploads/concerns/skin-layer-${name}.webp`;

export type SkinLayer = "epidermis" | "dermis" | "fat" | "smas" | "muscle" | "bone";
type Line = { text: string; strong?: boolean };

export type Concern = {
  number: string;
  name: string;
  photo: string;
  lines: string[];
  lookAt: string;
  // The layers that stay in full colour, with their names in bold.
  layers: SkinLayer[];
  // Pictures laid over the base one; `after` is the wait in seconds.
  pictures: { src: string; after: number }[];
};

export const concernsPage = {
  path: "/concerns",
  title: "피부 고민",
  // Sentences of the page itself.
  description: "처짐, 색소, 모공, 주름. 겉으로는 비슷해 보여도, 시작된 곳은 저마다 다릅니다. 상담부터 시술까지, 대표원장이 직접 살핍니다.",
  hero: {
    word: "REASON",
    eyebrow: "SKIN CONCERN",
    title: [{ text: "같은 고민이라도," }, { text: "이유는 사람마다 다릅니다", strong: true }] as Line[],
    lines: ["처짐, 색소, 모공, 주름.", "겉으로는 비슷해 보여도,", "시작된 곳은 저마다 다릅니다."],
    // `focus`: the doctor's face (part of the width and height), which stays in view.
    photo: { src: photo("hero-consult"), width: 2200, height: 1467, focus: { x: .455, y: .37 }, label: "환자와 마주 앉아 상담하는 이호 대표원장" },
  },
  why: {
    eyebrow: "WHY DIFFERENT",
    title: "피부를 바꾸는 것은",
    marked: "하나가 아닙니다",
    groups: [
      { name: "나이", items: ["콜라겐 감소", "탄력섬유 변화", "느려지는 회복"] },
      { name: "환경", items: ["자외선", "흡연", "생활 습관"] },
      { name: "유전", items: ["타고난 피부", "피지량", "얼굴 골격"] },
      { name: "그 밖의 것", items: ["호르몬", "표정 습관", "염증과 상처"] },
    ],
  },
  start: {
    eyebrow: "WHERE IT STARTS",
    title: [{ text: "고민마다," }, { text: "시작되는 층이 다릅니다", strong: true }] as Line[],
    pictureLabel: "피부 층 단면 그림",
    lookAtLabel: "살펴야 할 곳",
    base: layer("base"),
  },
  care: {
    word: "DETAIL",
    eyebrow: "HOW WE CARE",
    title: [{ text: "그래서 글로리는," }, { text: "이런 디테일함까지 살피고", strong: true }, { text: "시술합니다", strong: true }] as Line[],
    lines: ["같은 시술도 누구에게나 똑같이 하지 않습니다.", "상담부터 시술까지, 대표원장이 직접 살핍니다."],
    signTitle: "글로리의원 대표원장",
    signName: "이 호",
    checks: [
      { name: "나이", text: "지금 피부의 탄력과 회복 속도" },
      { name: "피부 두께", text: "부위마다 다른 두께와 민감도" },
      { name: "지방과 골격", text: "꺼진 곳과 무거운 곳의 균형" },
      { name: "생활 환경", text: "자외선, 흡연, 평소 관리 습관" },
      { name: "타고난 피부", text: "피지량, 색소가 생기기 쉬운 정도" },
      { name: "표정 습관", text: "자주 쓰는 근육과 주름의 방향" },
      { name: "지난 시술", text: "이전에 받은 시술과 그 반응" },
    ],
  },
  consult: {
    title: [{ text: "내 고민은 어디서 시작됐을까요?" }, { text: "상담에서 함께 찾아드립니다", strong: true }] as Line[],
  },
  references: {
    title: "참고한 자료",
    items: [
      "Connective tissue biochemistry of the aging dermis. Dermatol Clin. 1986",
      "The Facial Aging Process From the “Inside Out”. Aesthet Surg\u00a0J.",
      "Update on Melasma—Part I: Pathogenesis. Dermatol Ther. 2022",
      "Facial Pores: Definition, Causes, and Treatment Options. Dermatol Surg. 2016",
    ],
    note: "그림은 이해를 돕기 위한 것으로 실제 비율과 다릅니다. 피부 상태와 시술 결과는 개인마다 다를 수 있습니다.",
  },
};

// Where each layer lies in the 1360px high picture (top and height), and the
// height of its name in percent of the picture.
export const skinLayers: { id: SkinLayer; name: string; top: number; height: number; label: number }[] = [
  { id: "epidermis", name: "표피", top: 120, height: 126, label: 15.2 },
  { id: "dermis", name: "진피", top: 246, height: 406, label: 33.1 },
  { id: "fat", name: "피하지방", top: 652, height: 244, label: 57 },
  { id: "smas", name: "근막 SMAS", top: 896, height: 60, label: 68.1 },
  { id: "muscle", name: "근육", top: 956, height: 236, label: 79 },
  { id: "bone", name: "뼈", top: 1192, height: 170, label: 93.8 },
];

export const concerns: Concern[] = [
  {
    number: "01",
    name: "처짐·탄력",
    photo: photo("01"),
    lines: ["콜라겐이 줄고 탄력섬유가 흐트러지면,", "피부를 받치던 구조가 느슨해집니다."],
    lookAt: "진피 · 근막 · 유지인대",
    layers: ["dermis", "smas"],
    pictures: [{ src: layer("01-loose"), after: 0 }],
  },
  {
    number: "02",
    name: "턱선·볼륨",
    photo: photo("02"),
    lines: ["지방이 줄거나 자리를 옮기고,", "얼굴뼈의 모양도 조금씩 달라집니다."],
    lookAt: "지방 · 근막 · 뼈",
    layers: ["fat", "smas", "bone"],
    pictures: [{ src: layer("02-fat"), after: 0 }, { src: layer("02-hollow"), after: 1.6 }],
  },
  {
    number: "03",
    name: "색소",
    photo: photo("03"),
    lines: ["기미는 자외선, 호르몬, 유전이 겹치고,", "잡티는 오래 쌓인 자외선이 주로 만듭니다."],
    lookAt: "표피 · 진피 윗부분",
    layers: ["epidermis", "dermis"],
    pictures: [{ src: layer("03-pigment"), after: 0 }],
  },
  {
    number: "04",
    name: "모공·흉터",
    photo: photo("04"),
    lines: ["모공은 피지와 주변 탄력의 문제이고,", "여드름 흉터는 진피가 손상된 흔적입니다."],
    lookAt: "진피 · 피지선",
    layers: ["epidermis", "dermis"],
    pictures: [{ src: layer("04-pore"), after: 0 }, { src: layer("04-scar"), after: 2.6 }],
  },
  {
    number: "05",
    name: "피부결·재생",
    photo: photo("05"),
    lines: ["각질이 새로 바뀌는 속도가 느려지고,", "피부 장벽의 회복도 더뎌집니다."],
    lookAt: "표피 · 피부 장벽",
    layers: ["epidermis"],
    pictures: [{ src: layer("05-texture"), after: 0 }],
  },
  {
    number: "06",
    name: "주름·볼륨",
    photo: photo("06"),
    lines: ["표정을 지을 때만 보이던 주름이,", "시간이 지나면서 그대로 자리 잡습니다."],
    lookAt: "표정근 · 진피",
    layers: ["epidermis", "dermis", "muscle"],
    pictures: [{ src: layer("06-wrinkle"), after: 0 }],
  },
];
