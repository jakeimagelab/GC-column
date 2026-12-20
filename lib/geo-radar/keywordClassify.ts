import { findAdRuleWarnings } from "@/lib/adRules";
import { getTreatment } from "@/content/treatments";
import { compactTopic, treatmentAliases } from "./treatmentAliases";
import type { ClassifiedKeyword, KeywordInput, KeywordModifier } from "./types";

export function normalizeKeyword(value: string) {
  return value.normalize("NFKC").trim().toLowerCase().replace(/\s+/gu, "");
}

const unsupportedTreatment = /덴서티|덴써티|density|볼뉴머|volnewmer|쥬베룩|juvelook|소프웨이브|sof[t]?wave|포텐자|텐써마|텐쎄라|리프테라|더블로|올타이트|엑소좀|스컬트라|레디어스|레비나스|히라셀|울트라콜|리즈네|리제반|엘란쎄|쥬비덤|제네시스|라라필|프락셀|젠틀맥스|버츄rf|미라젯|울트라포머|윤곽주사|지방분해주사|물광주사|인텐스울트라|피코슈어|피코토닝|ldm/i;
const clinicName = /피부과|의원|병원|클리닉|성형외과|피부샵|에스테틱|의료원|셀린|톡스앤필|블리비|리엔장|뮤즈의|제이준|닥터스|유앤아이|미앤미/;
const beforeAfter = /전후|비포애프터|beforeafter|전사진|후사진/;

const regions = ["서울", "강남", "언주역", "언주", "논현역", "논현", "역삼역", "역삼", "신사역", "신사", "압구정로데오", "압구정", "청담", "삼성역", "삼성동", "강남구청", "강북", "서초", "반포", "잠실", "송파", "마포", "홍대", "신촌", "성수", "건대", "명동", "용산", "이태원", "종로", "연신내", "은평", "노원", "중랑", "강동", "왕십리", "목동", "영등포", "여의도", "구로", "신림", "신도림", "관악", "수원", "광교", "성남", "분당", "판교", "용인", "동탄", "화성", "평택", "천안", "아산", "안양", "과천", "광명", "김포", "파주", "고양", "일산", "부천", "인천", "송도", "청라", "부평", "의정부", "남양주", "구리", "미사", "하남", "광주", "대구", "부산", "해운대", "서면", "울산", "대전", "세종", "청주", "전주", "익산", "창원", "마산", "김해", "포항", "구미", "진주", "양산", "여수", "순천", "목포", "제주", "춘천", "원주", "강릉", "속초", "경기", "경남", "경북", "충남", "충북", "전남", "전북"];
const regionPattern = new RegExp(regions.sort((a, b) => b.length - a.length).join("|"));

type Match = { start: number; end: number; slugs: string[] };

function matchedAliases(compact: string): Match[] {
  const matches: Match[] = [];
  for (const { alias, slugs } of treatmentAliases) {
    let start = compact.indexOf(alias);
    while (start !== -1) {
      const end = start + alias.length;
      if (!matches.some((match) => start < match.end && end > match.start)) matches.push({ start, end, slugs });
      start = compact.indexOf(alias, end);
    }
  }
  return matches.sort((a, b) => a.start - b.start);
}

function matchedSlugs(matches: Match[]) {
  return [...new Set(matches.flatMap(({ slugs }) => slugs))];
}

export function questionModifier(value: string, treatmentSlugs: string[]): KeywordModifier | null {
  const text = compactTopic(value);
  if (beforeAfter.test(text)) return "review";
  if (treatmentSlugs.length > 1) return "comparison";
  // A query such as 써마지600샷가격 belongs to the shot-count question.
  if (/\d+샷|샷수|몇샷|샷당|샷/.test(text)) return "shots";
  if (/유지|주기|지속|간격|몇개월|얼마마다|오래가|오래가나|다시받|재시술/.test(text)) return "maintenance";
  if (/부작용|붓기|부종|멍|볼패임|볼(?:이)?꺼|화상|통증후|냉찜질|온찜질|회복|주의사항|부작|부음/.test(text)) return "side_effects";
  if (/통증|마취|아픈|아프|수면|무통|아파/.test(text)) return "pain";
  if (/가격|비용|금액|견적|시술비|얼마예|얼마인가|얼마쯤|할인|이벤트/.test(text)) return "price";
  if (/효과|효능|개선|효력|효과언제|변화/.test(text)) return "effect";
  if (/후기|리뷰|경험담/.test(text)) return "review";
  if (/종류|모드|팁종류|장비종류|차이|비교|vs/.test(text)) return "type";
  if (regionPattern.test(text)) return "region";
  return null;
}

// Search-tool suggestions often include unrelated procedures and hospital brands.
// Accept only known device names plus clinical, geographic or question descriptors.
const qualifiers = [
  "리프팅", "레이저", "시술", "주사", "장비", "기계", "정품", "팁", "모드", "사용법", "원리", "시술법", "시술방법", "추천", "잘하는곳", "잘하는", "유명한곳",
  "얼굴", "전체", "남자", "여자", "남성", "여성", "눈가", "눈밑", "눈위", "눈썹", "이마", "미간", "코", "콧볼", "콧대", "입술", "입꼬리", "입가", "광대", "사각턱", "턱끝", "턱선", "턱밑", "턱", "볼살", "앞볼", "옆볼", "볼", "이중턱", "심부볼", "팔자주름", "팔자", "주름", "목주름", "목", "손등", "손", "귓볼", "겨드랑이", "종아리", "승모근", "침샘", "나비존", "입", "얼굴라인", "피부", "탄력", "지방", "지방감소", "지방층", "피하지방", "모공", "피부결", "색소", "흉터", "재생", "미용", "다한증", "스킨", "더블", "프라임",
  "효과", "효능", "개선", "효력", "변화", "언제", "언제부터", "나타나는", "좋은", "유지기간", "유지", "주기", "지속기간", "지속", "간격", "기간", "얼마나", "얼마마다", "오래", "오래가는", "다시", "재시술", "시기", "시간", "개월", "한달", "달", "년", "주", "회", "차", "샷수", "몇샷", "샷당", "샷", "가격", "비용", "금액", "견적", "시술비", "얼마", "할인", "이벤트", "통증", "마취", "아픈", "아프", "아파", "수면", "무통", "부작용", "붓기", "부종", "멍", "볼패임", "볼꺼짐", "화상", "냉찜질", "온찜질", "찜질", "회복", "주의사항", "관리", "후기", "리뷰", "경험담", "전후", "비포애프터", "사진", "종류", "비교", "차이점", "차이", "vs", "같이", "조합", "동시", "또는", "대신", "전", "후", "원", "만원", "만", "천", "대", "cc", "ml", "단위", "역", "동", "점", "구", "시", "근처", "인근", "지역", "선택", "고르는", "기준", "방법", "가능", "어떤", "어디", "뭐", "좋나요", "받기", "받으면", "받고", "받는", "맞나요", "이유", "예방", "과", "와", "랑", "및", "의", "은", "는", "이", "가", "에", "에서", "로", "을", "를", "도", "후에", "안", "잘", "없", "없이", "있는", "하는", "하기", "정도", "몇", "더", "효과적", "정품인증", "재생", "프리미엄", "신형", "최신", "신규", "신제품",
  ...regions,
];
const qualifierPattern = new RegExp([...new Set(qualifiers)].sort((a, b) => b.length - a.length).join("|"), "g");

export function classifyKeyword(keyword: string) {
  const text = compactTopic(keyword);
  const matches = matchedAliases(text);
  const slugs = matchedSlugs(matches);
  const residue = matches.reduceRight((value, match) => value.slice(0, match.start) + " ".repeat(match.end - match.start) + value.slice(match.end), text)
    .replace(/\s|\d/g, "").replace(qualifierPattern, "");
  const allowed = slugs.length > 0 && !residue && !clinicName.test(text) && !unsupportedTreatment.test(text);
  return {
    treatment_slug: allowed ? slugs[0] : null,
    treatmentSlugs: allowed ? slugs : [],
    modifier: questionModifier(keyword, allowed ? slugs : []),
    excluded: !allowed || beforeAfter.test(text),
    shots: [...new Set(Array.from(keyword.normalize("NFKC").matchAll(/(\d[\d,]*)\s*샷/gu), (match) => Number(match[1].replace(/,/g, ""))))]
      .filter((count) => Number.isSafeInteger(count) && count > 0),
  };
}

export function classifyKeywordInput(row: KeywordInput): ClassifiedKeyword {
  const { treatment_slug, modifier } = classifyKeyword(row.keyword);
  return { ...row, keyword_key: normalizeKeyword(row.keyword), treatment_slug, modifier };
}

export function inferQuestionTopic(question: string, fallback: string[] = []) {
  const detected = matchedSlugs(matchedAliases(compactTopic(question)));
  const treatmentSlugs = detected.length ? detected : fallback.filter((slug) => Boolean(getTreatment(slug)));
  return { treatmentSlugs, modifier: questionModifier(question, treatmentSlugs) };
}

export function allowedQuestion(question: string) {
  const value = compactTopic(question);
  return Boolean(value) && question.length <= 180 && !question.includes("\0") && !beforeAfter.test(value)
    && !unsupportedTreatment.test(value) && !findAdRuleWarnings(question).length
    && !/\d[\d,.]*\s*(?:만|천|백)?\s*원|(?:가격|비용|금액)[^?？]*(?:얼마|알려)|얼마(?:예요|에요|인가요|쯤|정도)|얼마\s*\?/.test(question)
    && !/(?:https?:\/\/|www\.|\b[\w.-]+@[\w.-]+\.[a-z]{2,}\b|01[016789][ -]?\d{3,4}[ -]?\d{4})/.test(question);
}
