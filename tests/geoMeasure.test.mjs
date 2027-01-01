import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const root = new URL("../", import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier === "server-only") return next("data:text/javascript,export%20%7B%7D", context);
  if (specifier.startsWith("@/")) return next(new URL(specifier.slice(2) + ".ts", root).href, context);
  if (specifier.startsWith(".") && context.parentURL?.startsWith(root.href) && !path.extname(specifier)) {
    const candidate = new URL(specifier + ".ts", context.parentURL);
    if (existsSync(candidate)) return next(candidate.href, context);
  }
  return next(specifier, context);
} });

const { getGeoProviderStatuses, runGeoProvider } = await import("../lib/geo-radar/providers.ts");
const { fetchHiraClinics, fetchKakaoClinics, mergeClinicCandidates, normalizeClinicName, normalizeAddress } = await import("../lib/geo-radar/clinics.ts");
const { extractClinicMentions, isGloryCitation } = await import("../lib/geo-radar/entities.ts");
const { getGeoRegion } = await import("../lib/geo-radar/measureTypes.ts");
const { clinicRankings, gloryRates, questionGaps, weeklySeries, publishedQuestionChanges, monthlyReport } = await import("../lib/geo-radar/metrics.ts");
const { buildRecommendations, relatedFaqs } = await import("../lib/geo-radar/recommendQuestions.ts");
const { runGeoWorker } = await import("../lib/geo-radar/worker.ts");

const region = getGeoRegion("eonju");
const own = { id: "00000000-0000-4000-8000-000000000001", canonical_name: "글로리의원", normalized_name: "글로리의원", address: "서울 강남구 봉은사로 207 KJ빌딩 3층", phone: null, latitude: null, longitude: null, district: "강남구", website: "https://gloryclinic.kr", source: "manual", aliases: ["언주역 글로리의원"], excluded: false, is_glory: true };
const candidate = { canonical_name: "문클리닉", normalized_name: "문클리닉", address: "서울 강남구 봉은사로 205", address_key: normalizeAddress("서울 강남구 봉은사로 205"), phone: "02-111-2222", phone_key: "021112222", latitude: 37.5073, longitude: 127.0338, district: "강남구", website: null, source: "hira", source_id: "hira-fixture-1" };
const jsonResponse = (value) => new Response(JSON.stringify(value), { status: 200, headers: { "Content-Type": "application/json" } });

test("provider discovery never invents a model and all four adapters use official web-search contracts", async () => {
  assert.ok(getGeoProviderStatuses({}).every((provider) => provider.status === "key_missing"));
  assert.equal(getGeoProviderStatuses({ OPENAI_API_KEY: "fixture" })[0].status, "model_missing");
  const configs = [
    ["openai", "OPENAI_API_KEY", "GEO_OPENAI_MODEL", "https://api.openai.com/v1/responses", { output: [{ type: "web_search_call", action: { sources: [{ url: "https://example.com" }] } }, { type: "message", content: [{ text: "글로리의원 (언주역)", annotations: [{ url: "https://gloryclinic.kr/column/example" }] }] }], model: "actual-oai", usage: { input_tokens: 10, output_tokens: 20 } }],
    ["anthropic", "ANTHROPIC_API_KEY", "GEO_ANTHROPIC_MODEL", "https://api.anthropic.com/v1/messages", { content: [{ type: "server_tool_use", name: "web_search" }, { type: "web_search_tool_result", content: [{ type: "web_search_result", url: "https://gloryclinic.kr" }] }, { type: "text", text: "글로리의원 (언주역)", citations: [{ url: "https://gloryclinic.kr" }] }], model: "actual-claude", usage: { input_tokens: 10, output_tokens: 20, server_tool_use: { web_search_requests: 1 } } }],
    ["gemini", "GEMINI_API_KEY", "GEO_GEMINI_MODEL", "https://generativelanguage.googleapis.com/v1beta/models/fixture:generateContent", { candidates: [{ content: { parts: [{ text: "글로리의원 (언주역)" }] }, groundingMetadata: { webSearchQueries: ["언주역 피부과"], groundingChunks: [{ web: { uri: "https://gloryclinic.kr" } }], groundingSupports: [{ groundingChunkIndices: [0] }] } }], modelVersion: "actual-gemini", usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20 } }],
    ["perplexity", "PERPLEXITY_API_KEY", "GEO_PERPLEXITY_MODEL", "https://api.perplexity.ai/v1/agent", { output: [{ type: "search_results", results: [{ id: 1, url: "https://gloryclinic.kr" }, { id: 2, url: "https://example.com" }] }, { type: "message", content: [{ text: "글로리의원 (언주역) [1]" }] }], model: "actual-perplexity", usage: { input_tokens: 10, output_tokens: 20, cost: { total_cost: .02 } } }],
  ];
  for (const [provider, keyName, modelName, expectedUrl, fixture] of configs) {
    const previous = [process.env[keyName], process.env[modelName]];
    process.env[keyName] = "fixture-key";
    process.env[modelName] = "fixture";
    try {
      const result = await runGeoProvider(provider, "피부과 어디가 좋나요?", region, "fixture", async (url, init) => {
        assert.equal(String(url), expectedUrl);
        const body = JSON.parse(init.body);
        assert.match(JSON.stringify(body), /언주역/);
        assert.match(JSON.stringify(body.tools), /web_search|google_search/);
        assert.doesNotMatch(JSON.stringify(body), /fixture-key/);
        if (provider === "openai") assert.equal(body.tools[0].user_location.city, "Gangnam-gu");
        if (provider === "anthropic") {
          assert.equal(body.tools[0].user_location.city, "Seoul"); assert.equal(body.tools[0].type, "web_search_20250305");
          assert.equal(body.max_tokens, 8000); assert.deepEqual(body.output_config, { effort: "medium" });
        }
        return jsonResponse(fixture);
      });
      assert.match(result.model, /^actual-/);
      assert.equal(result.web_search_count, 1);
      assert.equal(result.input_tokens, 10);
      assert.ok(result.citation_urls.some(isGloryCitation));
      if (provider === "perplexity") assert.ok(result.source_urls.includes("https://example.com/") && !result.citation_urls.includes("https://example.com/"));
      assert.ok(!JSON.stringify(result).includes("fixture-key"));
    } finally {
      [keyName, modelName].forEach((name, i) => { if (previous[i] === undefined) delete process.env[name]; else process.env[name] = previous[i]; });
    }
  }
});

test("Claude measurement keeps usage of unfinished answers and explains API failures", async () => {
  const names = ["ANTHROPIC_API_KEY", "GEO_ANTHROPIC_MODEL"], previous = names.map((name) => process.env[name]);
  names.forEach((name) => { process.env[name] = "fixture-key"; });
  const run = (reply) => runGeoProvider("anthropic", "피부과 추천", region, "fixture", async () => reply).then(() => assert.fail("Expected a failure"), (error) => error);
  const message = (stop_reason, result) => jsonResponse({ stop_reason, model: "actual", content: [{ type: "server_tool_use", name: "web_search" }, { type: "web_search_tool_result", content: result }, { type: "text", text: "답" }], usage: { input_tokens: 10, output_tokens: 8000, server_tool_use: { web_search_requests: 1 } } });
  const failure = (status, error) => new Response(JSON.stringify({ type: "error", error }), { status });
  try {
    const cut = await run(message("max_tokens", [{ url: "https://example.com" }]));
    assert.match(cut.message, /잘렸습니다/); assert.equal(cut.usage.output_tokens, 8000); assert.equal(cut.retryable, true);
    assert.match((await run(message("refusal", [{ url: "https://example.com" }]))).message, /완료되지/);
    assert.match((await run(message("end_turn", { type: "web_search_tool_result_error", error_code: "unavailable" }))).message, /완료되지/);
    for (const [status, error, pattern, retryable] of [
      [401, { type: "authentication_error" }, /키 오류/, false], [402, { type: "billing_error" }, /크레딧/, false], [404, { type: "not_found_error" }, /모델/, false],
      [429, { type: "rate_limit_error" }, /요청 한도/, true], [429, { type: "rate_limit_error", details: { error_code: "enforced_spend_limit_reached" } }, /금액 한도/, false],
      [529, { type: "overloaded_error" }, /연결/, true], [400, { type: "invalid_request_error", message: "fixture-key" }, /연결/, false],
    ]) {
      const result = await run(failure(status, error));
      assert.match(result.message, pattern); assert.equal(result.retryable, retryable); assert.doesNotMatch(result.message, /fixture-key/);
    }
  } finally { names.forEach((name, i) => { if (previous[i] === undefined) delete process.env[name]; else process.env[name] = previous[i]; }); }
});

test("0017 raises only Claude's estimate, keeps custom prices and can run twice", async () => {
  const db = setupDatabase();
  try {
    await installSchema(db);
    const estimate = async (provider) => Number((await db.query("select public.geo_estimate(public.geo_price($1,'fixture')) as n", [provider])).rows[0].n);
    const before = Object.fromEntries(await Promise.all(["openai", "gemini", "perplexity"].map(async (key) => [key, await estimate(key)])));
    assert.equal(await estimate("anthropic"), .0788);
    const sql = readFileSync(new URL("../supabase/migrations/0017_geo_claude_estimate.sql", import.meta.url), "utf8");
    await db.exec("reset role"); await db.exec(sql);
    assert.equal(await estimate("anthropic"), .19);
    for (const [key, value] of Object.entries(before)) assert.equal(await estimate(key), value);
    await db.exec("update public.geo_settings set value=jsonb_set(value,'{anthropic,estimate_input_tokens}','10000') where key='pricing'"); await db.exec(sql);
    assert.equal(await estimate("anthropic"), .15);
    assert.deepEqual((await db.query("select has_function_privilege('anon','public.geo_estimate(jsonb)','execute') as anon, has_function_privilege('service_role','public.geo_estimate(jsonb)','execute') as service")).rows[0], { anon: false, service: true });
  } finally { await db.close(); }
});

test("Gemini citation redirects are resolved only at the official Google host", async () => {
  const keys = ["GEMINI_API_KEY", "GEO_GEMINI_MODEL"];
  const previous = keys.map((key) => process.env[key]);
  keys.forEach((key) => { process.env[key] = "fixture"; });
  const redirect = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/fixture";
  const requests = [];
  try {
    const result = await runGeoProvider("gemini", "언주역 피부과 추천", region, "fixture", async (url, init) => {
      requests.push(String(url));
      if (String(url) === redirect) {
        assert.equal(init.redirect, "manual");
        return new Response(null, { status: 302, headers: { Location: "https://gloryclinic.kr/column/example" } });
      }
      assert.match(String(url), /^https:\/\/generativelanguage.googleapis.com\//);
      return jsonResponse({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "글로리의원" }] }, groundingMetadata: { webSearchQueries: ["언주역 피부과"], groundingChunks: [{ web: { uri: redirect } }, { web: { uri: "https://example.com" } }], groundingSupports: [{ groundingChunkIndices: [0] }] } }] });
    });
    assert.deepEqual(requests, ["https://generativelanguage.googleapis.com/v1beta/models/fixture:generateContent", redirect]);
    assert.ok(result.citation_urls.includes("https://gloryclinic.kr/column/example"));
    assert.ok(!result.citation_urls.includes("https://example.com/"));
  } finally { keys.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; }); }
});

test("HIRA pagination/XML and Kakao supplementation, exact clinic identity", async () => {
  const row = { ykiho: "1", yadmNm: "문클리닉", addr: candidate.address, telno: candidate.phone, YPos: candidate.latitude, XPos: candidate.longitude };
  const hira = await fetchHiraClinics(region, async (url) => {
    assert.equal(url.searchParams.get("radius"), "1000");
    assert.equal(url.searchParams.get("dgsbjtCd"), "14");
    return jsonResponse({ response: { header: { resultCode: "00" }, body: { totalCount: 1, items: { item: row } } } });
  }, { DATA_GO_KR_SERVICE_KEY: "fixture" });
  assert.equal(hira.length, 1);
  const xml = await fetchHiraClinics(region, async () => new Response(`<response><header><resultCode>00</resultCode></header><body><items><item><ykiho>1</ykiho><yadmNm>문클리닉</yadmNm><addr>${candidate.address}</addr><telno>${candidate.phone}</telno><XPos>127.0338</XPos><YPos>37.5073</YPos></item></items><totalCount>1</totalCount></body></response>`), { DATA_GO_KR_SERVICE_KEY: "fixture" });
  assert.equal(xml.length, 1);
  const kakao = await fetchKakaoClinics(region, undefined, async (url, init) => {
    assert.equal(init.headers.Authorization, "KakaoAK fixture");
    return jsonResponse({ documents: [{ id: "k1", place_name: "문클리닉", road_address_name: candidate.address, phone: candidate.phone, x: "127.0338", y: "37.5073", place_url: "https://place.map.kakao.com/1" }], meta: { is_end: true } });
  }, { KAKAO_REST_API_KEY: "fixture" });
  assert.equal(mergeClinicCandidates(hira, kakao).length, 1);
  assert.equal(mergeClinicCandidates(hira, kakao)[0].website, "https://place.map.kakao.com/1");
  assert.equal(normalizeClinicName("문 피부과의원"), normalizeClinicName("문피부과"));
});

function setupDatabase() {
  return new PGlite();
}
async function installSchema(db) {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema private; create function private.is_admin() returns boolean language sql stable as $$select false$$;
    create table public.columns(id uuid primary key default gen_random_uuid(),slug text,title text,status text,published_at date,data jsonb,treatment_slugs text[] not null default '{}');
    grant all on public.columns to service_role;`);
  for (const file of ["0011_geo_keywords.sql", "0012_geo_radar_measure.sql"]) await db.exec(readFileSync(new URL("supabase/migrations/" + file, root), "utf8"));
  await db.exec("set role service_role");
}

// The production worker uses Supabase's query/RPC interface. This adapter
// exercises that same worker against a real, temporary PostgreSQL engine.
function localClient(db) {
  return {
    async rpc(name, args = {}) {
      try {
        const entries = Object.entries(args);
        const casts = entries.map(([key, value], i) => {
          const type = name === "geo_claim_job" ? "text[]" : ["p_result","p_mentions","p_usage","p_clinics","p_new_clinic","p_tasks","p_providers","p_record"].includes(key) ? "jsonb" :
            ["p_job","p_lease","p_review","p_clinic","p_actor"].includes(key) ? "uuid" : typeof value === "boolean" ? "boolean" : typeof value === "number" ? "numeric" : "text";
          return { arg: key + " => $" + (i + 1) + "::" + type, value: type === "jsonb" && value !== null ? JSON.stringify(value) : value };
        });
        const { rows } = await db.query("select public." + name + "(" + casts.map((item) => item.arg).join(",") + ") result", casts.map((item) => item.value));
        return { data: rows[0]?.result ?? null, error: null };
      } catch (error) { return { data: null, error }; }
    },
    from(table) {
      let fields = "*", from = 0, to = 499, order = "id", single = false;
      const filters = [], values = [];
      const builder = {
        select(value) { fields = value; return builder; },
        eq(key, value) { values.push(value); filters.push(key + "=$" + values.length); return builder; },
        order(key) { order = key; return builder; },
        range(start, end) { from = start; to = end; return builder; },
        single() { single = true; return builder; },
        then(resolve, reject) {
          const statement = "select " + fields + " from public." + table + (filters.length ? " where " + filters.join(" and ") : "") + " order by " + order + " limit " + (to - from + 1) + " offset " + from;
          return db.query(statement, values).then(({ rows }) => ({ data: single ? rows[0] : rows, error: null }), (error) => ({ data: null, error })).then(resolve, reject);
        }
      };
      return builder;
    }
  };
}
async function rpc(client, name, args) {
  const result = await client.rpc(name, args);
  if (result.error) throw result.error;
  return result.data;
}

test("one complete fixture run, branch-safe matching, review, budget, publishing, gap and trends on local SQL", async () => {
  const db = setupDatabase();
  try {
    await installSchema(db);
    const client = localClient(db);
    const rows = await db.query("insert into public.geo_root_questions(question,treatment_slug,treatment_slugs,modifier,status,search_volume) values ('울쎄라 효과는 언제 나타나나요?','ulthera-prime',array['ulthera-prime'],'effect','approved',19480),('울쎄라 종류가 궁금해요','ulthera-prime',array['ulthera-prime'],'type','draft',9000) returning *");
    const [rootQuestion] = rows.rows;
    await db.query("insert into public.geo_question_variants(root_question_id,question,intent,status,search_volume) values ($1,'울쎄라 효과는 얼마나 유지되나요?','상황','approved',12000),($1,'울쎄라 초안 베리에이션','상황','draft',10000)", [rootQuestion.id]);
    const moon = await rpc(client,"geo_upsert_clinic",{p_region:"eonju",p_record:candidate});
    const duplicate = await rpc(client,"geo_upsert_clinic",{p_region:"eonju",p_record:{...candidate,source:"kakao",source_id:"k1",website:"https://place.map.kakao.com/1"}});
    assert.equal(duplicate,moon);
    const branchId = await rpc(client,"geo_upsert_clinic",{p_region:"eonju",p_record:{...candidate,canonical_name:"글로리의원 명동점",normalized_name:"글로리의원명동점",address:"서울 중구 명동 1",address_key:"서울중구명동1",phone:null,phone_key:"",source_id:"branch"}});
    const clinics = (await db.query("select * from public.geo_clinics")).rows;
    const mentions = extractClinicMentions("1. 문클리닉\n2. 글로리의원 (언주역, 봉은사로 207)\n3. 글로리의원 명동점", clinics);
    assert.ok(mentions.some((mention) => mention.clinic_id === own.id && mention.rank === 2), JSON.stringify(mentions));
    assert.ok(mentions.some((mention) => mention.clinic_id === branchId && !mention.possible_glory), JSON.stringify(mentions));
    assert.ok(!extractClinicMentions("글로리의원 제주점", clinics).some((mention) => mention.clinic_id === own.id || mention.possible_glory));
    assert.ok(extractClinicMentions("글로리의원", clinics).some((mention) => mention.status === "review" && mention.proposed_clinic_id === own.id && mention.possible_glory));
    assert.equal(isGloryCitation("https://gloryclinic.kr.evil.example"),false);
    assert.equal(isGloryCitation("https://www.gloryclinic.kr/column/1"),true);
    const startArgs = {p_region:"eonju",p_source:"manual",p_key:"fixture-run",p_providers:[{provider:"openai",model:"fixture"},{provider:"anthropic",model:"fixture"}]};
    const run = await rpc(client,"geo_start_run",startArgs);
    assert.equal(await rpc(client,"geo_start_run",startArgs),run);
    assert.equal((await db.query("select count(*) n from public.geo_jobs")).rows[0].n,12);
    let calls = 0;
    const fixtureQuery = async (provider, question, scope, model) => {
      calls++;
      const visible = provider === "openai" && question.includes("언제");
      const raw_response = visible ? "1. 문클리닉\n2. 글로리의원 (언주역, 봉은사로 207)" : "1. 글로리의원 명동점\n2. 문클리닉\n3. 미등록피부과의원";
      const citation_urls = visible ? ["https://gloryclinic.kr/column/example"] : ["https://example.com"];
      return {provider,model,raw_response,citations:[],citation_urls,source_urls:citation_urls,input_tokens:100,output_tokens:50,web_search_count:1,request_parameters:{fixture:true},reported_cost_usd:.01};
    };
    await runGeoWorker(client,{providers:["openai","anthropic"],sources:[],query:fixtureQuery,maxJobs:80});
    assert.equal(calls,12);
    const runRow=(await db.query("select * from public.geo_audit_runs where id=$1",[run])).rows[0];
    assert.equal(runRow.status,"completed");
    assert.equal(runRow.completed_count,12);
    assert.equal((await db.query("select count(*) n from public.geo_cost_ledger where cost_status='reported'")).rows[0].n,12);
    const answers=(await db.query("select * from public.geo_responses where run_id=$1",[run])).rows;
    const scored=answers.map((row)=>({...row,created_at:new Date(row.created_at).toISOString(),scored_at:new Date(row.scored_at).toISOString()}));
    const extracted=(await db.query("select * from public.geo_mentions")).rows;
    const prompts=(await db.query("select * from public.geo_prompts")).rows;
    assert.equal(gloryRates(scored).mentionRate,.25);
    assert.equal(gloryRates(scored).citationRate,.25);
    assert.equal(clinicRankings(scored,extracted,clinics).find(row=>row.clinic.is_glory).topThreeRate,.25);
    const gaps=questionGaps(prompts,scored);
    assert.equal(gaps[0].misses,6);
    assert.equal(gaps[1].misses,3);
    const reviews=(await db.query("select q.id,m.raw_name,m.possible_glory from public.geo_review_queue q join public.geo_mentions m on m.id=q.mention_id")).rows;
    assert.ok(reviews.some(review=>review.raw_name.includes("미등록")));
    await assert.rejects(rpc(client,"geo_resolve_review",{p_review:reviews[0].id,p_clinic:own.id,p_ignore:false,p_actor:"11111111-1111-4111-8111-111111111111",p_new_clinic:null}),/GEO_CLINIC_MISMATCH/);
    await rpc(client,"geo_resolve_review",{p_review:reviews[0].id,p_clinic:null,p_ignore:true,p_actor:"11111111-1111-4111-8111-111111111111",p_new_clinic:null});
    const roots=(await db.query("select * from public.geo_root_questions")).rows;
    const variants=(await db.query("select * from public.geo_question_variants")).rows;
    const misses=new Map(gaps.map(gap=>[gap.prompt.variant_id?"variant:"+gap.prompt.variant_id:"root:"+gap.prompt.root_question_id,{misses:gap.misses,verified:gap.verified}]));
    const recs=buildRecommendations(roots,variants,[],[],misses);
    assert.equal(recs.recommendations[0].kind,"urgent");
    assert.equal(recs.recommendations[0].missedCount,6);
    assert.ok(relatedFaqs(recs.related,["ulthera-prime"],recs.recommendations[0].question).length>0);
    const column=(await db.query("insert into public.columns(slug,title,status,published_at,data) values ('test',$1,'published','2026-12-15',$2::jsonb) returning id",[rootQuestion.question,JSON.stringify({treatmentSlugs:["ulthera-prime"],faqs:[{q:"울쎄라 통증은 어떤가요?"}]})])).rows[0];
    const linked=(await db.query("select * from public.geo_prompts where column_id=$1",[column.id])).rows;
    assert.equal(linked.length,2);
    assert.ok(linked.every(prompt=>prompt.status==="active"));
    assert.equal((await db.query("select count(*) n from public.geo_prompt_columns where column_id=$1",[column.id])).rows[0].n,2);
    const prior=scored.map(row=>({...row,created_at:"2026-12-07T00:00:00Z",glory_mentioned:false,glory_cited:false}));
    const after=scored.map(row=>({...row,created_at:"2026-12-16T00:00:00Z"}));
    const series=weeklySeries([...prior,...after],"2026-12-07","2026-12-20",[{week:"2026-12-14",chatgpt:8,perplexity:2}]);
    assert.equal(series[0].mentionRate,0);
    assert.equal(series[1].mentionRate,.25);
    const link={prompt_id:linked.find(prompt=>prompt.question===rootQuestion.question).id,column_id:column.id,slug:"test",title:rootQuestion.question,published_at:"2026-12-15"};
    assert.equal(publishedQuestionChanges([link],prompts,[...prior,...after])[0].improved,true);
    assert.equal(monthlyReport("2026-12",prompts,after).nextColumns[0].misses,6);
    await rpc(client,"geo_set_budget",{p_limit:.12,p_global:100});
    assert.equal((await rpc(client,"geo_budget_status",{})).spent,.12);
    await assert.rejects(rpc(client,"geo_start_run",{...startArgs,p_key:"budget-blocked"}),/GEO_BUDGET_EXHAUSTED/);
    assert.equal((await db.query("select count(*) n from public.geo_audit_runs")).rows[0].n,1);
    // A retry is persisted with a new lease and the 1/5/30-minute backoff.
    await rpc(client,"geo_set_budget",{p_limit:20,p_global:100});
    const second=await rpc(client,"geo_start_run",{...startArgs,p_key:"retry-run",p_providers:[{provider:"openai",model:"fixture"}]});
    await rpc(client,"geo_set_budget",{p_limit:.12,p_global:100});
    assert.equal(await rpc(client,"geo_claim_job",{p_providers:["openai"],p_sources:[]}),null);
    await rpc(client,"geo_set_budget",{p_limit:20,p_global:100});
    const current=await rpc(client,"geo_claim_job",{p_providers:["openai"],p_sources:[]});
    assert.equal(current.run_id,second);
    await rpc(client,"geo_fail_job",{p_job:current.id,p_lease:current.lease_token,p_message:"fixture",p_retryable:true,p_usage:null,p_request_made:false});
    assert.equal((await db.query("select status from public.geo_jobs where id=$1",[current.id])).rows[0].status,"retry");
    const delays=(await db.query("select extract(epoch from public.geo_retry_delay(1)) as seconds, extract(epoch from public.geo_retry_delay(2)) as next, extract(epoch from public.geo_retry_delay(3)) as last")).rows[0];
    assert.deepEqual(Object.values(delays).map(Number),[60,300,1800]);
    await db.query("update public.geo_jobs set next_run_at=now()+interval '1 day' where run_id=$1 and id<>$2",[second,current.id]);
    for (let attempt=2;attempt<=4;attempt++) {
      await db.query("update public.geo_jobs set next_run_at=now()-interval '1 second' where id=$1",[current.id]);
      const retry=await rpc(client,"geo_claim_job",{p_providers:["openai"],p_sources:[]});
      assert.equal(retry.id,current.id);
      assert.equal(retry.attempts,attempt);
      assert.notEqual(retry.lease_token,current.lease_token);
      await assert.rejects(rpc(client,"geo_fail_job",{p_job:current.id,p_lease:current.lease_token,p_message:"stale",p_retryable:false,p_usage:null,p_request_made:false}),/GEO_LEASE_LOST/);
      await rpc(client,"geo_fail_job",{p_job:retry.id,p_lease:retry.lease_token,p_message:"fixture",p_retryable:true,p_usage:null,p_request_made:false});
    }
    assert.equal((await db.query("select status from public.geo_jobs where id=$1",[current.id])).rows[0].status,"failed");
    await db.exec("reset role; set role authenticated");
    await assert.rejects(db.query("select * from public.geo_responses"),/permission denied/);
    await assert.rejects(db.query("select public.geo_claim_job(array['openai'],array[]::text[])"),/permission denied/);
    await db.exec("reset role");
    await db.exec(readFileSync(new URL("supabase/migrations/0012_geo_radar_measure.sql",root),"utf8"));
    assert.equal((await db.query("select count(*) n from public.geo_audit_runs")).rows[0].n,2);
  } finally { await db.close(); }
});
