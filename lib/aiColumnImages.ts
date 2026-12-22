import "server-only";
import sharp from "sharp";
import { isAdminPreview } from "./adminPreview";

export function imageApiKey() { return isAdminPreview() ? "" : process.env.OPENAI_API_KEY?.trim() || ""; }

const stylePrompts = {
  photo: "웹진 사진풍, 자연스럽고 사실적인 정물·공간 사진",
  illustration: "부드러운 일러스트, 차분하고 간결한 질감",
  diagram: "단순 도해, 구조가 쉽게 구분되도록 표현",
} as const;

const gloryTone = `글로리의원 웹진의 시각 스타일: 베이지·브라운 팔레트(#F3EDE6, #D9C7B4, #A6854F, #6B4E3D), 부드러운 자연광, 여백 많은 구도, 이미지 안에 글자 없음.
실제 환자처럼 보이는 얼굴, 시술 전후 비교, 효과 보장 표현, 의료 장비 이미지 생성은 금지합니다. 장비는 정품 사진을 사용합니다. 확인되지 않은 의학적 내용이나 해부학적 관계를 임의로 만들지 않습니다.`;

export function aiImageModel(reference: boolean) {
  return reference ? process.env.OPENAI_IMAGE_EDIT_MODEL?.trim() || "gpt-image-2.5-sunburst"
    : process.env.OPENAI_IMAGE_GENERATION_MODEL?.trim() || "gpt-image-2.5-flare";
}

export type AiImageCandidate = { dataUrl: string; width: number; height: number; source: string };

export async function requestColumnImages(input: { description: string; style: keyof typeof stylePrompts; reference?: File; external: boolean; referenceSource: string; similar: boolean; ratio?: "16:9" | "4:3" | "1:1" | "9:16" }) {
  const key = imageApiKey();
  if (!key) throw new Error("API 키 연결 후 사용 가능");
  const model = aiImageModel(Boolean(input.reference));
  const guidance = input.reference ? input.external || !input.similar
    ? "참고 자료의 일반적인 구도와 내용만 참고하되, 독립적인 새 표현으로 제작하십시오. 자료의 글자, 고유한 형태 및 시각적 표현을 복제하지 마십시오."
    : "사용자가 제공한 원본의 구도와 내용에 충실하게 편집하십시오." : "";
  const ratio = input.ratio ?? "16:9";
  const prompt = `${input.description}\n스타일: ${stylePrompts[input.style]}\n비율: ${ratio}, 핵심 요소가 안전한 중앙 영역에 유지되도록 구성\n${guidance}\n${gloryTone}`;
  const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
  const common = { model, prompt, n: 4, output_format: "webp", size: ratio === "1:1" ? "1024x1024" : ratio === "9:16" ? "1024x1536" : "1536x1024" };
  let body: BodyInit;
  if (input.reference) {
    const form = new FormData();
    for (const [name, value] of Object.entries(common)) form.set(name, String(value));
    // Reference bytes are forwarded from memory and are never persisted.
    form.set("image", input.reference);
    body = form;
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(common);
  }
  const response = await fetch(`https://api.openai.com/v1/images/${input.reference ? "edits" : "generations"}`, {
    method: "POST", headers, body, cache: "no-store", signal: AbortSignal.timeout(150_000),
  });
  if (!response.ok) throw new Error("AI 이미지 생성에 실패했습니다. 모델 설정을 확인해 주세요.");
  const result = await response.json() as { data?: { b64_json?: string }[] };
  const entries = result.data ?? [];
  if (entries.length !== 4 || entries.some((item) => !item.b64_json)) throw new Error("이미지 4장을 받지 못했습니다.");
  const source = input.external && input.referenceSource ? `참고: ${input.referenceSource}` : "AI 생성 이미지";
  return Promise.all(entries.map(async ({ b64_json }): Promise<AiImageCandidate> => {
    const original = Buffer.from(b64_json!, "base64");
    const [width, height] = ratio === "9:16" ? [864, 1536] : ratio === "4:3" ? [1360, 1020] : ratio === "1:1" ? [1024, 1024] : [1536, 864];
    let image = await sharp(original, { limitInputPixels: 48_000_000 }).resize({ width, height, fit: "cover" }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    if (image.data.length > 700_000) image = await sharp(original).resize({ width: Math.round(width * .7), height: Math.round(height * .7), fit: "cover" }).webp({ quality: 72 }).toBuffer({ resolveWithObject: true });
    if (image.data.length > 700_000) throw new Error("생성 이미지 용량이 너무 큽니다.");
    return { dataUrl: `data:image/webp;base64,${image.data.toString("base64")}`, width: image.info.width, height: image.info.height, source };
  }));
}
