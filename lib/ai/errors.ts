export type AiErrorKind = "key" | "credit" | "limit" | "spend" | "model" | "timeout" | "other";

const messages: Record<AiErrorKind, string> = {
  key: "AI API 키 오류입니다. 키와 사용 권한을 확인해 주세요.",
  credit: "AI API 크레딧이 부족합니다. 결제 상태를 확인해 주세요.",
  limit: "AI 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.",
  spend: "AI API 사용 금액 한도에 도달했습니다. 한도 설정을 확인해 주세요.",
  model: "AI 모델을 사용할 수 없습니다. 모델 이름 설정을 확인해 주세요.",
  timeout: "AI 응답 시간이 초과됐습니다. 잠시 후 다시 시도해 주세요.",
  other: "AI 서비스 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.",
};

export function aiErrorMessage(kind: AiErrorKind) { return messages[kind]; }

// Retrying cannot help until an administrator changes a key, plan or setting.
export function aiErrorRetryable(kind: AiErrorKind) { return kind === "limit" || kind === "timeout" || kind === "other"; }

const object = (value: unknown) => value && typeof value === "object" ? value as Record<string, unknown> : {};

// Reads an error response body from Claude or OpenAI. Only the resulting kind
// may leave this function: the body can quote the request.
export function aiErrorKind(status: number | undefined, body: unknown): AiErrorKind {
  const error = object(object(body).error);
  const type = error.type;
  const code = object(error.details).error_code ?? error.code;
  const message = typeof error.message === "string" ? error.message : "";
  if (status === 402 || type === "billing_error" || code === "insufficient_quota") return "credit";
  if (code === "enforced_spend_limit_reached" || code === "contract_spend_limit_reached") return "spend";
  // A 400 for an empty balance or a self-imposed spend limit carries no code,
  // so the wording is the only signal. Anything else stays a generic failure.
  if (status === 400 && /credit balance/i.test(message)) return "credit";
  if (status === 400 && /specified (?:workspace )?API usage limits/i.test(message)) return "spend";
  if (status === 401 || status === 403) return "key";
  if (status === 404 || code === "model_not_found") return "model";
  if (status === 408 || status === 504 || type === "timeout_error") return "timeout";
  if (status === 429) return "limit";
  return "other";
}
