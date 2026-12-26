// Gold pen memos, taken as they are from docs/mockups/concerns/01-skin-concern.html:
// coordinates, order and times (seconds) are the mockup's.
export type PenMark =
  // A stroke: a wide dark gold line with a thin light one on it.
  | { kind: "line"; d: string; widths: [number, number]; at: number; takes: number }
  // A dashed stroke, uncovered by a wide mask line drawn along it.
  | { kind: "dash"; d: string; widths: [number, number]; mask: number; dash: string; at: number; takes: number }
  // Handwriting, one letter after another.
  | { kind: "note"; text: string; x: number; y: number; size: number; tilt: number; at: number; light?: boolean };

// On the first screen's photo (960 x 720).
export const heroMarks: PenMark[] = [
  { kind: "dash", d: "M296,548 C312,588 352,612 404,606 C500,594 602,540 662,470", widths: [4.6, 1.7], mask: 18.4, dash: "15.64 13.34", at: 0.5, takes: 1.3 },
  { kind: "line", d: "M640,476 L664,466 L662,494", widths: [4.2, 1.5], at: 1.7, takes: 0.3 },
  { kind: "line", d: "M424,398 C462,372 506,330 540,276", widths: [4.2, 1.5], at: 2, takes: 0.5 },
  { kind: "line", d: "M518,284 L543,271 L546,300", widths: [4.2, 1.5], at: 2.4, takes: 0.25 },
  { kind: "line", d: "M470,440 C512,408 556,366 592,308", widths: [4.2, 1.5], at: 2.55, takes: 0.5 },
  { kind: "line", d: "M570,318 L595,303 L599,332", widths: [4.2, 1.5], at: 2.95, takes: 0.25 },
  { kind: "line", d: "M566,166 C552,138 492,136 472,168 C456,198 484,224 524,222 C566,220 588,190 562,160 C556,154 548,150 540,148", widths: [4, 1.4], at: 3.2, takes: 0.9 },
  { kind: "line", d: "M566,150 C584,128 590,112 590,92", widths: [3.4, 1.2], at: 4, takes: 0.3 },
  { kind: "note", text: "표정 습관", x: 536, y: 76, size: 46, tilt: -5, at: 4.2, light: true },
  { kind: "line", d: "M330,640 C318,634 314,624 320,612", widths: [3.4, 1.2], at: 4.8, takes: 0.3 },
  { kind: "note", text: "턱선은 여기부터", x: 236, y: 678, size: 46, tilt: -3, at: 5 },
];

// On the skin section (1122 x 1360), one list per concern, 01 to 06.
export const concernMarks: PenMark[][] = [
  [
    { kind: "line", d: "M604,330 C574,420 588,560 676,590 C764,612 812,520 794,420 C780,326 712,276 652,290 C622,298 602,320 594,352", widths: [7, 2.5], at: 0.3, takes: 1.2 },
    { kind: "line", d: "M690,284 C698,226 702,176 696,122", widths: [6, 2.2], at: 1.4, takes: 0.3 },
    { kind: "note", text: "콜라겐이 성글어짐", x: 500, y: 92, size: 72, tilt: -2, at: 1.6 },
    { kind: "dash", d: "M546,640 C588,700 520,780 560,850 C590,910 524,960 552,1030 C566,1080 540,1130 552,1180", widths: [8, 2.9], mask: 32, dash: "27.2 23.2", at: 2.7, takes: 1.1 },
    { kind: "line", d: "M556,1240 L553,1200", widths: [6, 2.2], at: 3.8, takes: 0.25 },
    { kind: "line", d: "M534,1220 L553,1196 L574,1218", widths: [6, 2.2], at: 4, takes: 0.2 },
    { kind: "note", text: "받치는 힘이 느슨해짐", x: 330, y: 1326, size: 72, tilt: -2, at: 4.1 },
  ],
  [
    { kind: "line", d: "M590,716 C566,800 612,896 742,908 C880,918 956,850 930,752 C908,668 760,642 660,664 C620,674 594,696 584,724", widths: [7, 2.5], at: 0.3, takes: 1.2 },
    { kind: "line", d: "M730,650 C722,610 716,590 704,566", widths: [6, 2.2], at: 1.4, takes: 0.25 },
    { kind: "note", text: "지방이 줄고", x: 520, y: 540, size: 74, tilt: -2, at: 1.6 },
    { kind: "dash", d: "M586,176 C650,190 690,214 740,216 C790,216 820,196 872,176", widths: [7, 2.5], mask: 28, dash: "23.8 20.3", at: 2.7, takes: 0.7 },
    { kind: "line", d: "M740,110 L740,192", widths: [6, 2.2], at: 3.2, takes: 0.25 },
    { kind: "line", d: "M718,168 L740,196 L762,168", widths: [6, 2.2], at: 3.4, takes: 0.2 },
    { kind: "note", text: "겉도 꺼져 보임", x: 560, y: 92, size: 72, tilt: -2, at: 3.6 },
    { kind: "line", d: "M588,1196 C660,1222 780,1236 914,1194", widths: [7, 2.5], at: 4.6, takes: 0.6 },
    { kind: "note", text: "뼈 모양도 변함", x: 470, y: 1310, size: 72, tilt: -2, at: 5 },
  ],
  [
    { kind: "line", d: "M352,196 C348,262 430,290 520,284 C612,278 680,250 664,196 C650,150 560,140 476,146 C404,150 356,166 350,204", widths: [7, 2.5], at: 0.3, takes: 1.2 },
    { kind: "line", d: "M420,140 C416,126 412,118 404,108", widths: [6, 2.2], at: 1.4, takes: 0.2 },
    { kind: "note", text: "색소가 모인 곳", x: 150, y: 92, size: 72, tilt: -2, at: 1.6 },
    { kind: "line", d: "M560,290 L560,400", widths: [6, 2.2], at: 2.6, takes: 0.35 },
    { kind: "line", d: "M536,372 L560,404 L584,372", widths: [6, 2.2], at: 2.9, takes: 0.2 },
    { kind: "note", text: "깊이도 저마다 다름", x: 420, y: 482, size: 74, tilt: -2, at: 3.1 },
    { kind: "line", d: "M968,204 C966,242 990,256 1014,254 C1044,252 1062,232 1056,200 C1048,172 1020,164 996,170 C980,174 970,188 968,208", widths: [6, 2.2], at: 4.3, takes: 0.6 },
  ],
  [
    { kind: "line", d: "M800,200 C792,250 816,290 850,288 C886,286 900,244 890,204 C882,168 826,160 806,186", widths: [7, 2.5], at: 0.3, takes: 0.8 },
    { kind: "line", d: "M860,160 C864,144 868,132 874,116", widths: [6, 2.2], at: 1, takes: 0.2 },
    { kind: "note", text: "피지가 막힘", x: 690, y: 92, size: 72, tilt: -2, at: 1.2 },
    { kind: "line", d: "M318,256 C312,308 356,336 390,330 C436,322 452,280 432,246 C412,220 340,220 320,248", widths: [7, 2.5], at: 3.4, takes: 0.8 },
    { kind: "line", d: "M376,166 C372,148 366,134 358,116", widths: [6, 2.2], at: 4.1, takes: 0.2 },
    { kind: "note", text: "흉터가 패임", x: 170, y: 92, size: 72, tilt: -2, at: 4.3 },
    { kind: "line", d: "M390,336 C392,380 398,420 412,452", widths: [6, 2.2], at: 5.1, takes: 0.3 },
    { kind: "note", text: "진피가 손상된 흔적", x: 300, y: 532, size: 74, tilt: -2, at: 5.3 },
  ],
  [
    { kind: "dash", d: "M40,150 C110,134 150,160 214,146 C280,132 330,158 400,144 C480,130 540,156 620,144 C700,132 780,158 860,144 C940,132 1020,156 1086,142", widths: [6, 2.2], mask: 24, dash: "20.4 17.4", at: 0.3, takes: 1.3 },
    { kind: "note", text: "결이 고르지 않음", x: 120, y: 92, size: 72, tilt: -2, at: 1.5 },
    { kind: "line", d: "M640,400 C690,350 700,300 692,226", widths: [7, 2.5], at: 2.8, takes: 0.5 },
    { kind: "line", d: "M666,254 L692,220 L716,254", widths: [6, 2.2], at: 3.2, takes: 0.2 },
    { kind: "note", text: "새로 바뀌는 속도가", x: 330, y: 474, size: 74, tilt: -2, at: 3.4 },
    { kind: "note", text: "느려짐", x: 330, y: 568, size: 74, tilt: -2, at: 4.4 },
  ],
  [
    { kind: "line", d: "M488,166 C530,182 548,226 570,236 C594,226 612,184 656,166", widths: [7, 2.5], at: 0.3, takes: 0.7 },
    { kind: "line", d: "M570,112 L570,206", widths: [6, 2.2], at: 0.9, takes: 0.25 },
    { kind: "line", d: "M548,182 L570,210 L592,182", widths: [6, 2.2], at: 1.1, takes: 0.2 },
    { kind: "note", text: "접히던 자리", x: 420, y: 92, size: 72, tilt: -2, at: 1.3 },
    { kind: "line", d: "M596,1070 L690,1070", widths: [8, 2.9], at: 2.4, takes: 0.3 },
    { kind: "line", d: "M660,1044 L694,1070 L660,1096", widths: [8, 2.9], at: 2.6, takes: 0.2 },
    { kind: "line", d: "M912,1070 L818,1070", widths: [8, 2.9], at: 2.8, takes: 0.3 },
    { kind: "line", d: "M848,1044 L814,1070 L848,1096", widths: [8, 2.9], at: 3, takes: 0.2 },
    { kind: "note", text: "표정근이 당김", x: 560, y: 1310, size: 72, tilt: -2, at: 3.2 },
    { kind: "line", d: "M756,1236 L756,1180", widths: [6, 2.2], at: 3.9, takes: 0.25 },
    { kind: "line", d: "M736,1204 L756,1176 L776,1204", widths: [6, 2.2], at: 4.1, takes: 0.2 },
  ],
];
