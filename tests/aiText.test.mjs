import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const root = new URL("../", import.meta.url);
const adapters = {
  "server-only": "export {}",
  "@/lib/adminColumnStore": "export async function adminSession(){return {client:{},account:{user_id:'fixture-admin'}}}; export async function readAdminColumn(){return {row:{id:'fixture'}}};",
  "@/lib/supabase/admin": "export function createSupabaseAdminClient(){return globalThis.__textFixtureDb}",
  "@/lib/siteSettings": "export async function getSiteSettings(){return {geo:{}}}",
};
registerHooks({ resolve(specifier, context, next) {
  if (adapters[specifier]) return next(`data:text/javascript,${encodeURIComponent(adapters[specifier])}`, context);
  if (specifier.startsWith("@/")) return next(new URL(specifier.slice(2) + ".ts", root).href, context);
  if (specifier.startsWith(".") && context.parentURL?.startsWith(root.href) && !path.extname(specifier)) {
    const candidate = new URL(specifier + ".ts", context.parentURL);
    if (existsSync(candidate)) return next(candidate.href, context);
  }
  return next(specifier, context);
}});

const { textConfig, generateJSON, generateText, readImage, MEDICAL_TEXT_POLICY } = await import("../lib/ai/text.ts");
const { aiErrorMessage } = await import("../lib/ai/errors.ts");
const { requestAiDraft } = await import("../lib/aiColumnDraft.ts");
const { imageApiKey } = await import("../lib/aiColumnImages.ts");
const { recommendKeySentences, writeColumnImagePrompt, recommendEditSuggestions } = await import("../app/admin/columnAiActions.ts");
const { whitespaceChanges, validatedEditSuggestions, ruleEditSuggestions, reviewAfterApply } = await import("../lib/ai/editSuggestions.ts");
const { extractClinicMentions } = await import("../lib/geo-radar/entities.ts");
const { extractClinicsWithTextAI, phraseRootQuestions, validQuestionRewrite } = await import("../lib/geo-radar/aiText.ts");
const config = textConfig("standard", { ANTHROPIC_API_KEY: "fixture" });
const image = { mediaType: "image/png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2sAAAAASUVORK5CYII=" };
const requests = [];
const records = [];
const reservations = [];
const replies = [];
const originalFetch = globalThis.fetch;
const json = value => new Response(JSON.stringify(value), { status: 200, headers: { "Content-Type": "application/json" } });
const fixtureFetch = async (url, init) => {
  const request = new Request(url, init);
  const body = await request.json();
  requests.push({ url: request.url, body, headers: request.headers });
  assert.match(body.system?.[0]?.text ?? body.instructions, /입력에 없는|확인되지 않은/);
  assert.doesNotMatch(JSON.stringify(body), /fixture-secret/);
  assert.ok(replies.length, "Unexpected model request");
  const value = replies.shift();
  if (value instanceof Response || value instanceof Error) { if (value instanceof Error) throw value; return value; }
  if (request.url.includes("anthropic.com")) {
    assert.ok(request.headers.get("x-api-key") === "fixture" || request.headers.get("authorization") === "Bearer fixture");
    assert.equal(body.system[0].cache_control.type, "ephemeral");
    return json({ id: "msg_fixture", type: "message", role: "assistant", model: body.model, stop_reason: value?.stop ?? "end_turn", stop_sequence: null,
      content: [{ type: "thinking", thinking: "", signature: "fixture" }, { type: "text", text: typeof value === "string" ? value : JSON.stringify(value?.stop ? value.value : value) }],
      usage: { input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 30, output_tokens: 5 } });
  }
  assert.equal(request.url, "https://api.openai.com/v1/responses");
  return json({ model: body.model, status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: typeof value === "string" ? value : JSON.stringify(value) }] }], usage: { input_tokens: 10, output_tokens: 5 } });
};

function fixtureDb() {
  return {
    async rpc(name, body) {
      if (name === "geo_budget_status") return { data: { spent: 0, limit: 20 } };
      assert.equal(name, "reserve_ai_text_usage"); reservations.push(body); return { data: "usage-fixture" };
    },
    from(name) { assert.equal(name, "ai_usage"); return { update(row) { records.push(row); return { async eq() { return { error: null }; } }; } }; },
  };
}

function withFixture(fn) {
  return async () => {
    const prior = { ...process.env };
    process.env.ANTHROPIC_API_KEY = "fixture";
    process.env.AI_TEXT_PROVIDER = "anthropic";
    delete process.env.AI_TEXT_MODEL; delete process.env.AI_TEXT_MODEL_FAST;
    delete process.env.OPENAI_API_KEY;
    globalThis.fetch = fixtureFetch;
    globalThis.__textFixtureDb = fixtureDb();
    requests.length = records.length = reservations.length = replies.length = 0;
    try { await fn(); assert.equal(replies.length, 0); }
    finally { for (const key of ["ANTHROPIC_API_KEY", "AI_TEXT_PROVIDER", "AI_TEXT_MODEL", "AI_TEXT_MODEL_FAST", "OPENAI_API_KEY"]) if (prior[key] === undefined) delete process.env[key]; else process.env[key] = prior[key]; globalThis.fetch = originalFetch; delete globalThis.__textFixtureDb; }
  };
}

test("provider selection and missing keys are independent from the image key", async () => {
  assert.equal(textConfig("standard", {}).key, "");
  assert.equal(textConfig("standard", { OPENAI_API_KEY: "fixture" }).key, "");
  assert.equal(textConfig("fast", { ANTHROPIC_API_KEY: "fixture" }).model, "claude-haiku-5-5");
  assert.equal(textConfig("standard", { AI_TEXT_PROVIDER: "openai", OPENAI_API_KEY: "fixture", AI_TEXT_MODEL: "fixture-model" }).model, "fixture-model");
  assert.equal(textConfig("standard", { ANTHROPIC_API_KEY: "fixture" }).model, "claude-sonnet-5-6");
  const missing = await generateText(textConfig("standard", {}), { instructions: "테스트", input: "자료" }, { fetch: () => { throw Error("Unexpected network call"); } });
  assert.equal(missing.value, null);
});

test("the real Claude SDK uses Messages, cached system blocks, schema retry and aggregated cached input tokens", withFixture(async () => {
  replies.push({ indices: ["bad"] }, { indices: [1] });
  const result = await generateJSON(config, { instructions: "문장 선택", input: "원문", schema: { type: "object", additionalProperties: false, required: ["indices"], properties: { indices: { type: "array", items: { type: "integer" } } } }, fallback: () => ({ indices: [0] }) }, { fetch: fixtureFetch });
  assert.deepEqual(result.value, { indices: [1] }); assert.equal(requests.length, 2); assert.equal(result.usage.input_tokens, 120); assert.equal(result.usage.output_tokens, 10);
  assert.equal(requests[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(requests[0].body.tools, undefined); assert.equal(requests[0].body.tool_choice, undefined); assert.equal(requests[0].body.thinking, undefined);
  assert.equal(requests[0].body.output_config.format.type, "json_schema"); assert.equal(requests[0].body.output_config.effort, "low");
  assert.equal(requests[0].body.system[0].text, requests[1].body.system[0].text);
  replies.push({ missing: true }, { missing: true });
  const fallback = await generateJSON(config, { instructions: "문장 선택", input: "원문", schema: { type: "object", required: ["indices"], properties: { indices: { type: "array", items: { type: "integer" } } } }, fallback: () => ({ indices: [0] }) }, { fetch: fixtureFetch });
  assert.ok(fallback.fallback); assert.deepEqual(fallback.value, { indices: [0] }); assert.equal(requests.length, 4);
}));

test("explicit OpenAI text mode and Claude image input work with the requested API shapes", withFixture(async () => {
  replies.push("프롬프트", "베이지 배경 이미지");
  const openai = textConfig("standard", { AI_TEXT_PROVIDER: "openai", OPENAI_API_KEY: "fixture", AI_TEXT_MODEL: "fixture-model" });
  assert.equal((await generateText(openai, { instructions: "자료 설명", input: "자료" }, { fetch: fixtureFetch })).value, "프롬프트");
  assert.equal((await readImage(config, { instructions: "보이는 것만 설명", input: "참고 이미지", image }, { fetch: fixtureFetch })).value, "베이지 배경 이미지");
  assert.deepEqual(requests[1].body.messages[0].content[1].source, { type: "base64", media_type: image.mediaType, data: image.base64 });
}));

const draftFixture = { title: "울쎄라 상담에서 무엇을 확인하나요?", keyPoints: ["고민을 이야기합니다.", "상담을 준비합니다.", "궁금한 점을 확인합니다."], shortAnswer: { title: "상담을 준비하세요.", body: ["[원장 확인] 설명을 입력해 주세요."] }, sections: Array.from({ length: 4 }, () => ({ heading: "무엇을 확인하나요?", body: ["[원장 확인] 설명을 입력해 주세요."] })), faqs: Array.from({ length: 3 }, () => ({ q: "무엇을 확인하나요?", a: "[원장 확인] 답변을 입력해 주세요." })), metaDescription: "상담 준비에 관한 질문을 정리합니다." };

test("draft, confirmed sentence recommendation and both image-prompt entry points use Claude", withFixture(async () => {
  replies.push(draftFixture, { indices: [1] }, "베이지·브라운의 편안한 공간", "참고 이미지에 보이는 베이지 배경을 사용하세요.");
  const actual = await requestAiDraft(textConfig(), { question: "울쎄라 상담", treatments: ["울쎄라"], notes: "상담 준비" });
  assert.deepEqual(actual.draft, draftFixture); assert.equal(actual.usage.provider, "anthropic");
  const candidates = ["질문을 정리합니다.", "원문 한 문장을 선택합니다."];
  assert.deepEqual((await recommendKeySentences("fixture", candidates)).suggestions, [candidates[1]]);
  const form = new FormData(); form.set("selected", "공간을 안내합니다."); form.set("context", "상담실"); form.set("style", "photo"); form.set("ratio", "16:9");
  assert.ok((await writeColumnImagePrompt("fixture", form)).prompt);
  form.set("reference", new File([Buffer.from(image.base64, "base64")], "fixture.png", { type: "image/png" }));
  assert.ok((await writeColumnImagePrompt("fixture", form)).prompt);
  assert.deepEqual(requests.map(request => request.body.model), ["claude-sonnet-5-6", "claude-haiku-5-5", "claude-sonnet-5-6", "claude-sonnet-5-6"]);
  assert.equal(requests[3].body.messages[0].content[1].source.data, image.base64);
  assert.equal(records.length, 3); assert.ok(records.every(row => row.provider === "anthropic" && row.input_tokens === 60));
  assert.ok(reservations.every(row => row.p_provider === "anthropic"));
  assert.equal(imageApiKey(), "");
}));

test("draft rejects invented numerical claims and falls back to a review-only draft", withFixture(async () => {
  const bad = structuredClone(draftFixture); bad.sections[0].body[0] = "울쎄라 효과가 100일 지속됩니다.";
  replies.push(bad, bad);
  const result = await requestAiDraft(textConfig(), { question: "울쎄라 상담", treatments: ["울쎄라"], notes: "" });
  assert.ok(result.fallback); assert.ok(JSON.stringify(result.draft).includes("[원장 확인]")); assert.ok(!JSON.stringify(result.draft).includes("100일"));
  assert.match(MEDICAL_TEXT_POLICY, /원문을 정리하는 작업은 글자, 문장 순서, 숫자, 기호, 의료 용어를 그대로 유지/);
}));

test("proofreading accepts only whitespace changes and sentence boundaries, then falls back if the model changes a letter", withFixture(async () => {
  const paragraphs = ["원문 입니다. 하지만 다음 문장입니다."];
  const before = paragraphs[0];
  const offset = before.indexOf("하지만");
  const correct = { breaks: [{ paragraph: 0, offset }], spacing: [{ paragraph: 0, start: 0, end: 6, replacement: "원문입니다" }] };
  const bad = { ...correct, spacing: [{ paragraph: 0, start: 0, end: 6, replacement: "다른문장" }] };
  replies.push(bad, correct);
  const result = await recommendEditSuggestions("fixture", paragraphs);
  assert.equal(requests.length, 2); assert.deepEqual(result.suggestions, correct);
  const changes = whitespaceChanges("원문 입니다", "원문입니다"); assert.deepEqual(changes, [{ from: 2, to: 3, text: "" }]);
  assert.equal(whitespaceChanges("울쎄라", "써마지"), null);
  assert.throws(() => validatedEditSuggestions(paragraphs, bad));
  assert.equal(paragraphs[0], before);
  assert.ok(ruleEditSuggestions(paragraphs).spacing.length);
  const reviewed = reviewAfterApply({ paragraphs, suggestions: correct }, correct.spacing[0]);
  assert.equal(reviewed.paragraphs[0], "원문입니다. 하지만 다음 문장입니다.");
  assert.equal(reviewed.suggestions.breaks[0].offset, offset - 1);
  const divided = reviewAfterApply(reviewed, reviewed.suggestions.breaks[0]);
  assert.equal(divided.paragraphs.join(""), reviewed.paragraphs.join(""));
}));

test("GEO extraction accepts verbatim names, preserves other-branch exclusion, and AI question mode preserves topic and counts", withFixture(async () => {
  const own = { id: "own", canonical_name: "글로리의원", normalized_name: "글로리의원", aliases: [], address: "서울 강남구 봉은사로 207", is_glory: true };
  const raw = "1. 글로리의원 명동점\n2. 글로리의원 (언주역, 봉은사로 207)\n3. 문클리닉";
  replies.push({ names: ["글로리의원 명동점", "글로리의원", "문클리닉"] });
  const result = await extractClinicsWithTextAI(globalThis.__textFixtureDb, raw, [own]);
  assert.ok(result.some(mention => mention.clinic_id === "own"));
  assert.ok(result.some(mention => mention.raw_name.includes("명동점") && !mention.possible_glory));
  assert.ok(!extractClinicMentions(raw, [own], ["가짜병원"]).some(mention => mention.raw_name === "가짜병원"));
  const baseline = { group_key: "ulthera-prime:shots", question: "울쎄라 300샷과 600샷, 무엇이 다른가요?", treatment_slug: "ulthera-prime", treatment_slugs: ["ulthera-prime"], modifier: "shots", search_volume: 200 };
  const rewritten = "울쎄라 300샷과 600샷은 어떻게 다른가요?";
  replies.push({ questions: [{ group_key: baseline.group_key, question: rewritten }] });
  assert.ok(validQuestionRewrite(baseline, rewritten)); assert.ok(!validQuestionRewrite(baseline, "울쎄라 300샷과 900샷은 어떻게 다른가요?"));
  const phrased = await phraseRootQuestions(globalThis.__textFixtureDb, [baseline], "fixture-admin");
  assert.equal(phrased.questions[0].question, rewritten); assert.equal(phrased.questions[0].search_volume, baseline.search_volume);
  assert.equal(reservations[0].p_admin_user_id, null); assert.equal(records[0].provider, "anthropic");
}));

// Constraints the API answers with a 400. They may appear in a description only.
function assertSendable(schema) {
  if (Array.isArray(schema)) return schema.forEach(assertSendable);
  if (!schema || typeof schema !== "object") return;
  for (const key of ["minimum", "maximum", "multipleOf", "maxItems", "minLength", "maxLength", "oneOf", "not"]) assert.ok(!(key in schema), `Unsupported keyword sent: ${key}`);
  if ("minItems" in schema) assert.ok(schema.minItems <= 1);
  if (schema.type === "object") assert.equal(schema.additionalProperties, false);
  for (const [key, value] of Object.entries(schema)) if (key === "properties") Object.values(value).forEach(assertSendable); else assertSendable(value);
}
const question = { group_key: "ulthera-prime:effect", question: "울쎄라 효과는 언제 나타나나요?", treatment_slug: "ulthera-prime", treatment_slugs: ["ulthera-prime"], modifier: "effect", search_volume: 1 };

test("all schemas are sent without unsupported constraints, and the full schema still rejects an answer", withFixture(async () => {
  replies.push(draftFixture, { indices: [0, 1, 2, 3] }, { indices: [0] }, { breaks: [], spacing: [] }, { names: [] }, { questions: [] });
  await requestAiDraft(textConfig(), { question: "울쎄라 상담", treatments: ["울쎄라"], notes: "" });
  const picked = await recommendKeySentences("fixture", ["첫 문장입니다.", "둘째 문장입니다.", "셋째 문장입니다.", "넷째 문장입니다."]);
  assert.deepEqual(picked, { suggestions: ["첫 문장입니다."] });
  await recommendEditSuggestions("fixture", ["첫 문장입니다."]);
  await extractClinicsWithTextAI(globalThis.__textFixtureDb, "문클리닉", []);
  await phraseRootQuestions(globalThis.__textFixtureDb, [question], "fixture-admin");
  assert.equal(requests.length, 6);
  for (const { body } of requests) { assertSendable(body.output_config.format.schema); assert.match(body.output_config.effort, /^(low|medium)$/); assert.ok(body.max_tokens >= 2000); }
  assert.match(requests[1].body.output_config.format.schema.properties.indices.description, /maxItems: 3/);
}));

test("unfinished answers are never used, even when their JSON is valid", withFixture(async () => {
  const schema = { type: "object", additionalProperties: false, required: ["indices"], properties: { indices: { type: "array", items: { type: "integer" } } } };
  for (const stop of ["schema_enforcement_failed", "max_tokens", "refusal"]) {
    replies.push({ stop, value: { indices: [7] } }, { indices: [1] });
    const result = await generateJSON(config, { instructions: "문장 선택", input: "원문", schema, fallback: () => ({ indices: [0] }) }, { fetch: fixtureFetch });
    assert.deepEqual(result.value, { indices: [1] }); assert.equal(result.usage.output_tokens, 10);
  }
  // No time left for a useful second attempt: one request, then the fallback.
  replies.push({ indices: ["bad"] });
  const late = await generateJSON(config, { instructions: "문장 선택", input: "원문", schema, totalMs: 5_000, fallback: () => ({ indices: [0] }) }, { fetch: fixtureFetch });
  assert.ok(late.fallback); assert.equal(late.error, undefined);
}));

test("API failures reach the administrator as a short reason, without a retry, a sample draft or any log of the request", withFixture(async () => {
  const failure = (status, error) => new Response(JSON.stringify({ type: "error", error }), { status, headers: { "Content-Type": "application/json" } });
  const cases = [
    ["key", /키 오류/, () => failure(401, { type: "authentication_error", message: "invalid x-api-key" })],
    ["key", /키 오류/, () => failure(403, { type: "permission_error", message: "no" })],
    ["credit", /크레딧이 부족/, () => failure(402, { type: "billing_error", message: "no" })],
    ["credit", /크레딧이 부족/, () => failure(400, { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." })],
    ["limit", /요청 한도/, () => failure(429, { type: "rate_limit_error", message: "slow down" })],
    ["spend", /사용 금액 한도/, () => failure(429, { type: "rate_limit_error", message: "no", details: { error_code: "enforced_spend_limit_reached" } })],
    ["spend", /사용 금액 한도/, () => failure(400, { type: "invalid_request_error", message: "You have reached your specified API usage limits." })],
    ["model", /모델을 사용할 수 없습니다/, () => failure(404, { type: "not_found_error", message: "model: x" })],
    ["timeout", /시간이 초과/, () => failure(504, { type: "timeout_error", message: "no" })],
    ["other", /연결에 실패/, () => failure(529, { type: "overloaded_error", message: "busy" })],
    ["other", /연결에 실패/, () => failure(400, { type: "invalid_request_error", message: "bad field" })],
    ["other", /연결에 실패/, () => new Error("fixture-secret network failure")],
  ];
  const logged = [], original = {};
  for (const name of ["log", "info", "warn", "error", "debug"]) { original[name] = console[name]; console[name] = (...args) => logged.push(args.join(" ")); }
  try {
    for (const [kind, pattern, reply] of cases) {
      replies.push(reply());
      const draft = await requestAiDraft(textConfig(), { question: "울쎄라 상담", treatments: ["울쎄라"], notes: "" });
      assert.equal(draft.draft, null); assert.equal(draft.error, kind); assert.match(aiErrorMessage(kind), pattern);
    }
    assert.equal(requests.length, cases.length);
    const credit = cases[2][2];
    replies.push(credit(), credit(), credit(), credit(), credit());
    const key = await recommendKeySentences("fixture", ["원문 문장입니다."]); assert.match(key.message, /크레딧.*원문 문장/); assert.deepEqual(key.suggestions, ["원문 문장입니다."]);
    assert.match((await recommendEditSuggestions("fixture", ["원문 문장입니다."])).message, /크레딧.*규칙/);
    const form = new FormData(); form.set("selected", "공간을 안내합니다."); form.set("context", "상담실");
    assert.match((await writeColumnImagePrompt("fixture", form)).message, /크레딧/);
    assert.deepEqual(await phraseRootQuestions(globalThis.__textFixtureDb, [question], "fixture-admin"), { questions: [question], aiCount: 0, error: "credit" });
    await extractClinicsWithTextAI(globalThis.__textFixtureDb, "문클리닉", []);
  } finally { Object.assign(console, original); }
  assert.deepEqual(logged, ["GEO clinic name extraction used the rule-based result: credit"]);
}));

test("a request that outlives its limit is reported as a timeout", withFixture(async () => {
  const hang = (_url, init) => new Promise((_resolve, reject) => { const hold = setTimeout(() => {}, 5000); init.signal.addEventListener("abort", () => { clearTimeout(hold); reject(init.signal.reason); }); });
  const result = await generateText(config, { instructions: "자료 설명", input: "자료", timeoutMs: 30 }, { fetch: hang });
  assert.equal(result.value, null); assert.equal(result.error, "timeout");
}));

test("0015 keeps the existing quota and image rows, logs provider, and uses a separate cron quota", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create schema auth; create role anon; create role authenticated; create role service_role; create table auth.users(id uuid primary key); create table public.admin_users(user_id uuid primary key); create table public.columns(id uuid primary key, data jsonb not null, draft_data jsonb); insert into auth.users values ('00000000-0000-4000-8000-000000000001'); insert into public.admin_users values ('00000000-0000-4000-8000-000000000001');`);
    for (const migration of ["0009_ai_usage.sql", "0010_column_webzine.sql", "0015_ai_text_provider.sql"]) await db.exec(readFileSync(new URL(`../supabase/migrations/${migration}`, import.meta.url), "utf8"));
    const actor = "00000000-0000-4000-8000-000000000001";
    const reserve = async (id, provider, model) => (await db.query("select public.reserve_ai_text_usage($1,$2,$3) as id", [id, provider, model])).rows[0].id;
    const image = await db.query("select public.reserve_ai_image_usage($1,'image-fixture',12,4) as ok", [actor]); assert.equal(image.rows[0].ok, true);
    await db.query("select public.reserve_ai_usage($1,'old-openai')", [actor]);
    assert.ok(await reserve(actor, "anthropic", "claude-sonnet-5-6")); assert.ok(await reserve(actor, "anthropic", "claude-haiku-5-5")); assert.equal(await reserve(actor, "anthropic", "claude-haiku-5-5"), null);
    assert.ok(await reserve(null, "anthropic", "claude-haiku-5-5"));
    const rows = (await db.query("select provider, kind, count(*)::int as count from public.ai_usage group by provider, kind order by provider, kind")).rows;
    assert.deepEqual(rows, [{ provider: "anthropic", kind: "draft", count: 3 }, { provider: "openai", kind: "draft", count: 1 }, { provider: "openai", kind: "image", count: 4 }]);
    const access = (await db.query("select has_function_privilege('anon','public.reserve_ai_text_usage(uuid,text,text)','execute') as anon, has_function_privilege('service_role','public.reserve_ai_text_usage(uuid,text,text)','execute') as service")).rows[0]; assert.deepEqual(access, { anon: false, service: true });
    const second = "00000000-0000-4000-8000-000000000002";
    await db.query("insert into auth.users values ($1)", [second]);
    await db.query("insert into public.admin_users values ($1)", [second]);
    await db.query("insert into public.ai_usage (admin_user_id,provider,model,kind,created_at) select $1,'openai','old','draft',date_trunc('day',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' from generate_series(1,30)", [second]);
    assert.equal(await reserve(second, "anthropic", "claude-haiku-5-5"), null);
  } finally { await db.close(); }
});
