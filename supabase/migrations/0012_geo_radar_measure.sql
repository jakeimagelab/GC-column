begin;

-- Apply after 0011_geo_keywords.sql. The existing question register and columns
-- are preserved. All business writes below require the server service role.
create table if not exists public.geo_regions (
  key text primary key,
  label text not null,
  latitude double precision not null,
  longitude double precision not null,
  radius_m integer,
  districts text[] not null default '{}'
);
insert into public.geo_regions(key,label,latitude,longitude,radius_m,districts) values
  ('eonju','언주역 1km',37.507287,127.033868,1000,'{}'),
  ('gangnam','강남권',37.514575,127.049555,null,array['강남구','서초구','송파구']),
  ('seoul','서울',37.566535,126.977969,null,array['서울특별시'])
on conflict (key) do nothing;

create table if not exists public.geo_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.geo_settings(key,value) values
  ('budgets','{"project_monthly_usd":20,"global_monthly_usd":100,"warning_ratio":0.8}'),
  ('pricing','{"openai":{"input_per_million":4,"output_per_million":20,"web_search":0.01},"anthropic":{"input_per_million":2,"output_per_million":10,"web_search":0.01},"gemini":{"input_per_million":2,"output_per_million":12,"web_search":0.014},"perplexity":{"input_per_million":1,"output_per_million":5,"web_search":0.01}}'),
  ('schedule','{"region":"eonju"}')
on conflict (key) do nothing;

create table if not exists public.geo_prompts (
  id uuid primary key default gen_random_uuid(),
  source_key text not null unique,
  root_question_id uuid references public.geo_root_questions(id) on delete cascade,
  variant_id uuid references public.geo_question_variants(id) on delete cascade,
  column_id uuid references public.columns(id) on delete set null,
  question text not null,
  treatment_slugs text[] not null default '{}',
  modifier text,
  intent text,
  search_volume bigint not null default 0,
  status text not null check (status in ('active','inactive')),
  created_at timestamptz not null default now()
);
create index if not exists geo_prompts_active_idx on public.geo_prompts(status,root_question_id);
create table if not exists public.geo_prompt_columns (
  prompt_id uuid not null references public.geo_prompts(id) on delete cascade,
  column_id uuid not null references public.columns(id) on delete cascade,
  primary key (prompt_id,column_id)
);
create index if not exists geo_prompt_columns_column_idx on public.geo_prompt_columns(column_id);

create table if not exists public.geo_clinics (
  id uuid primary key default gen_random_uuid(),
  canonical_name text not null,
  normalized_name text not null,
  address text not null,
  address_key text not null,
  phone text,
  phone_key text not null default '',
  latitude double precision,
  longitude double precision,
  district text,
  website text,
  source text not null check (source in ('hira','kakao','manual','merged')),
  aliases text[] not null default '{}',
  excluded boolean not null default false,
  is_glory boolean not null default false,
  last_collected_at timestamptz not null default now(),
  check (not is_glory or not excluded)
);
create unique index if not exists geo_clinics_glory_idx on public.geo_clinics(is_glory) where is_glory;
create index if not exists geo_clinics_name_addr_idx on public.geo_clinics(normalized_name,address_key);
create index if not exists geo_clinics_name_phone_idx on public.geo_clinics(normalized_name,phone_key) where phone_key <> '';
create table if not exists public.geo_clinic_sources (
  source text not null check (source in ('hira','kakao','manual')),
  source_id text not null,
  clinic_id uuid not null references public.geo_clinics(id) on delete cascade,
  primary key (source,source_id)
);
create table if not exists public.geo_region_clinics (
  region_key text not null references public.geo_regions(key) on delete cascade,
  clinic_id uuid not null references public.geo_clinics(id) on delete cascade,
  primary key (region_key,clinic_id)
);
insert into public.geo_clinics(id,canonical_name,normalized_name,address,address_key,phone,phone_key,district,website,source,aliases,is_glory)
values ('00000000-0000-4000-8000-000000000001','글로리의원','글로리의원','서울 강남구 봉은사로 207 KJ빌딩 3층','서울강남구봉은사로207kj빌딩3층',
  '02-6958-7525','0269587525','강남구','https://gloryclinic.kr','manual',array['언주역 글로리의원','글로리피부과','Glory Clinic'],true)
on conflict do nothing;
insert into public.geo_region_clinics(region_key,clinic_id)
select r.key,c.id from public.geo_regions r cross join public.geo_clinics c where c.is_glory
on conflict do nothing;
-- A verified coordinate from HIRA/Kakao is preferred to inventing the clinic position.

create table if not exists public.geo_audit_runs (
  id uuid primary key default gen_random_uuid(),
  run_key text not null unique,
  region_key text not null references public.geo_regions(key),
  source text not null check (source in ('manual','scheduled')),
  status text not null default 'queued' check (status in ('queued','running','completed','partial','failed')),
  question_count integer not null default 0,
  request_count integer not null default 0,
  completed_count integer not null default 0,
  failed_count integer not null default 0,
  providers text[] not null,
  estimated_cost_usd numeric(14,6) not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists geo_runs_region_created_idx on public.geo_audit_runs(region_key,created_at desc);

create table if not exists public.geo_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('ai_query','extract','score','clinic_sync')),
  run_id uuid references public.geo_audit_runs(id) on delete cascade,
  region_key text not null references public.geo_regions(key),
  prompt_id uuid references public.geo_prompts(id) on delete set null,
  provider text check (provider in ('openai','anthropic','gemini','perplexity')),
  model text,
  repeat_no integer check (repeat_no between 1 and 3),
  response_id uuid,
  idempotency_key text not null unique,
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued','running','retry','completed','failed')),
  attempts integer not null default 0 check (attempts between 0 and 4),
  lease_token uuid,
  lease_until timestamptz,
  next_run_at timestamptz not null default now(),
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists geo_jobs_claim_idx on public.geo_jobs(status,next_run_at) where status in ('queued','retry');
create index if not exists geo_jobs_lease_idx on public.geo_jobs(lease_until) where status='running';
create index if not exists geo_jobs_run_idx on public.geo_jobs(run_id,kind,status);
create index if not exists geo_jobs_response_idx on public.geo_jobs(response_id) where response_id is not null;

create table if not exists public.geo_responses (
  id uuid primary key default gen_random_uuid(),
  query_job_id uuid not null unique references public.geo_jobs(id) on delete cascade,
  run_id uuid not null references public.geo_audit_runs(id) on delete cascade,
  prompt_id uuid references public.geo_prompts(id) on delete set null,
  provider text not null,
  model text not null,
  repeat_no integer not null,
  question text not null,
  raw_response text not null,
  citation_urls text[] not null default '{}',
  source_urls text[] not null default '{}',
  citations jsonb not null default '[]',
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  web_search_count integer not null default 0,
  request_parameters jsonb not null default '{}',
  glory_mentioned boolean,
  glory_rank integer,
  glory_cited boolean not null default false,
  created_at timestamptz not null default now(),
  scored_at timestamptz,
  expires_at timestamptz not null default (now()+interval '180 days')
);
create index if not exists geo_responses_run_idx on public.geo_responses(run_id,prompt_id);
create index if not exists geo_responses_prompt_time_idx on public.geo_responses(prompt_id,created_at desc);
create index if not exists geo_responses_expiry_idx on public.geo_responses(expires_at) where raw_response <> '';
do $$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.geo_jobs'::regclass and conname='geo_jobs_response_id_fkey') then
    alter table public.geo_jobs add constraint geo_jobs_response_id_fkey foreign key(response_id) references public.geo_responses(id) on delete cascade;
  end if;
end;
$$;
create table if not exists public.geo_mentions (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null references public.geo_responses(id) on delete cascade,
  run_id uuid not null references public.geo_audit_runs(id) on delete cascade,
  raw_name text not null,
  rank integer not null check (rank>0),
  clinic_id uuid references public.geo_clinics(id) on delete set null,
  proposed_clinic_id uuid references public.geo_clinics(id) on delete set null,
  status text not null check (status in ('matched','review','ignored')),
  confidence numeric not null check (confidence between 0 and 1),
  snippet text not null default '',
  possible_glory boolean not null default false,
  unique (response_id,rank)
);
create index if not exists geo_mentions_run_idx on public.geo_mentions(run_id);
create table if not exists public.geo_review_queue (
  id uuid primary key default gen_random_uuid(),
  mention_id uuid not null unique references public.geo_mentions(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','matched','ignored')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists geo_review_pending_idx on public.geo_review_queue(created_at) where status='pending';

create table if not exists public.geo_cost_ledger (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.geo_jobs(id) on delete cascade,
  run_id uuid not null references public.geo_audit_runs(id) on delete cascade,
  attempt integer not null,
  provider text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  web_search_count integer not null default 0,
  pricing jsonb not null,
  amount_usd numeric(14,6) not null check (amount_usd >= 0),
  cost_status text not null check (cost_status in ('reserved','estimated','reported','unknown','cancelled')),
  created_at timestamptz not null default now(),
  unique (job_id,attempt)
);
create index if not exists geo_cost_month_idx on public.geo_cost_ledger(created_at);

-- Keep history when an approved question is later excluded. The queue always
-- snapshots the question, model and repeat number at the start of the run.
create or replace function public.geo_compact_question(value text) returns text
language sql immutable strict set search_path='' as $$
  select lower(regexp_replace(normalize(value,NFKC),'[^[:alnum:]]','','g'))
$$;
create or replace function public.geo_sync_root(p_root uuid) returns void
language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.geo_root_questions where id=p_root for no key update;
  insert into public.geo_prompts(source_key,root_question_id,question,treatment_slugs,modifier,intent,search_volume,status)
  select 'root:'||id,id,question,case when cardinality(treatment_slugs)>0 then treatment_slugs when treatment_slug is not null then array[treatment_slug] else '{}' end,
         modifier,modifier,search_volume,case when status='approved' then 'active' else 'inactive' end
  from public.geo_root_questions where id=p_root
  on conflict(source_key) do update set question=excluded.question,treatment_slugs=excluded.treatment_slugs,
    modifier=excluded.modifier,intent=excluded.intent,search_volume=excluded.search_volume,status=excluded.status;
  insert into public.geo_prompts(source_key,root_question_id,variant_id,question,treatment_slugs,modifier,intent,search_volume,status)
  select 'variant:'||v.id,r.id,v.id,v.question,p.treatment_slugs,p.modifier,coalesce(v.intent,p.intent),
    coalesce(v.search_volume,r.search_volume),case when r.status='approved' and v.status='approved' then 'active' else 'inactive' end
  from public.geo_question_variants v join public.geo_root_questions r on r.id=v.root_question_id
  join public.geo_prompts p on p.source_key='root:'||r.id
  where r.id=p_root
  on conflict(source_key) do update set question=excluded.question,treatment_slugs=excluded.treatment_slugs,
    modifier=excluded.modifier,intent=excluded.intent,search_volume=excluded.search_volume,status=excluded.status;
end;
$$;
create or replace function public.geo_sync_question_trigger() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_table_name='geo_root_questions' then perform public.geo_sync_root(new.id);
  else perform public.geo_sync_root(new.root_question_id); end if;
  return new;
end;
$$;
drop trigger if exists geo_root_prompt_sync on public.geo_root_questions;
create trigger geo_root_prompt_sync after insert or update of question,status,treatment_slug,treatment_slugs,modifier,search_volume
on public.geo_root_questions for each row execute function public.geo_sync_question_trigger();
drop trigger if exists geo_variant_prompt_sync on public.geo_question_variants;
create trigger geo_variant_prompt_sync after insert or update of question,status,root_question_id,intent,search_volume
on public.geo_question_variants for each row execute function public.geo_sync_question_trigger();

-- Publishing is the approval of a new editorial question. Do not override a
-- question explicitly excluded by the question manager. One prompt can have
-- several published articles, and column_id points to its latest linked article.
create or replace function public.geo_sync_column(p_column uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare
  c public.columns%rowtype;
  q text;
  root_id uuid;
  variant_ref uuid;
  prompt_ref uuid;
  affected uuid[];
  slugs text[];
begin
  perform pg_advisory_xact_lock(hashtext('glory_geo_column_sync'));
  select * into c from public.columns where id=p_column;
  select coalesce(array_agg(prompt_id),'{}') into affected from public.geo_prompt_columns where column_id=p_column;
  delete from public.geo_prompt_columns where column_id=p_column;
  if c.status='published' then
    slugs := coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(c.data->'treatmentSlugs')='array' then c.data->'treatmentSlugs' else to_jsonb(c.treatment_slugs) end)), '{}');
    for q in
      select distinct btrim(question) from (
        select c.title as question
        union all
        select faq->>'q' from jsonb_array_elements(case when jsonb_typeof(c.data->'faqs')='array' then c.data->'faqs' else '[]'::jsonb end) faq
      ) questions where char_length(btrim(question)) between 1 and 180
    loop
      root_id:=null; variant_ref:=null; prompt_ref:=null;
      select id into root_id from public.geo_root_questions
        where public.geo_compact_question(question)=public.geo_compact_question(q) order by (status='approved') desc,created_at limit 1;
      if root_id is null then
        select id,root_question_id into variant_ref,root_id from public.geo_question_variants
          where public.geo_compact_question(question)=public.geo_compact_question(q) order by (status='approved') desc,created_at limit 1;
      end if;
      if root_id is null then
        insert into public.geo_root_questions(question,treatment_slug,treatment_slugs,source,status)
          values(q,slugs[1],slugs,'manual','approved')
        on conflict(question) do update set question=excluded.question returning id into root_id;
      else
        if not exists(select 1 from public.geo_prompts where id=any(affected)
            and source_key=case when variant_ref is null then 'root:'||root_id else 'variant:'||variant_ref end)
          and (variant_ref is null or exists(select 1 from public.geo_question_variants where id=variant_ref and status<>'rejected')) then
          update public.geo_root_questions set status='approved' where id=root_id and status='draft';
          update public.geo_question_variants set status='approved' where id=variant_ref and status='draft';
        end if;
      end if;
      perform public.geo_sync_root(root_id);
      select id into prompt_ref from public.geo_prompts where source_key=case when variant_ref is null then 'root:'||root_id else 'variant:'||variant_ref end;
      if prompt_ref is not null then
        insert into public.geo_prompt_columns(prompt_id,column_id) values(prompt_ref,p_column) on conflict do nothing;
        affected:=array_append(affected,prompt_ref);
      end if;
    end loop;
  end if;
  update public.geo_prompts p set column_id=(
    select l.column_id from public.geo_prompt_columns l join public.columns col on col.id=l.column_id
    where l.prompt_id=p.id and col.status='published' order by col.published_at desc,col.id limit 1
  ) where p.id=any(affected);
end;
$$;
create or replace function public.geo_column_prompt_trigger() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.status='published' then perform public.geo_sync_column(new.id); end if;
  elsif old.status is distinct from new.status or (new.status='published' and (old.data is distinct from new.data or old.title is distinct from new.title or old.published_at is distinct from new.published_at)) then
    perform public.geo_sync_column(new.id);
  end if;
  return new;
end;
$$;
drop trigger if exists geo_column_prompt_sync on public.columns;
create trigger geo_column_prompt_sync after insert or update of status,title,data,published_at
on public.columns for each row execute function public.geo_column_prompt_trigger();

-- Backfill approved questions and the public snapshots of already-published columns.
do $$
declare item record;
begin
  for item in select id from public.geo_root_questions loop perform public.geo_sync_root(item.id); end loop;
  for item in select id from public.columns where status='published' loop perform public.geo_sync_column(item.id); end loop;
end;
$$;

create or replace function public.geo_budget_status() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'spent',coalesce((select sum(amount_usd) from public.geo_cost_ledger where created_at >= (date_trunc('month',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')),0),
    'limit',least((value->>'project_monthly_usd')::numeric,(value->>'global_monthly_usd')::numeric),
    'project_limit',(value->>'project_monthly_usd')::numeric,'global_limit',(value->>'global_monthly_usd')::numeric,'warning_ratio',(value->>'warning_ratio')::numeric)
  from public.geo_settings where key='budgets'
$$;

create or replace function public.geo_price(p_provider text,p_model text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(value->p_provider->'models'->p_model,value->p_provider) from public.geo_settings where key='pricing'
$$;
create or replace function public.geo_estimate(p_price jsonb) returns numeric
language sql immutable strict set search_path='' as $$
  select case when (p_price->>'input_per_million')::numeric>=0 and (p_price->>'output_per_million')::numeric>=0 and (p_price->>'web_search')::numeric>=0
    then round(((p_price->>'input_per_million')::numeric*2400+(p_price->>'output_per_million')::numeric*2400)/1000000+(p_price->>'web_search')::numeric*5,6) end
$$;

create or replace function public.geo_start_run(p_region text,p_source text,p_key text,p_providers jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare
  run_ref uuid;
  budget jsonb;
  provider_keys text[];
  v_question_count integer;
  v_request_count integer;
  estimate numeric;
  minimum_estimate numeric;
  priced_count integer;
begin
  perform pg_advisory_xact_lock(hashtext('glory_geo_queue'));
  select id into run_ref from public.geo_audit_runs where run_key=p_key;
  if run_ref is not null then return run_ref; end if;
  if exists(select 1 from public.geo_audit_runs where region_key=p_region and status in ('queued','running')) then raise exception 'GEO_RUN_ACTIVE'; end if;
  budget:=public.geo_budget_status();
  if (budget->>'spent')::numeric >= (budget->>'limit')::numeric then raise exception 'GEO_BUDGET_EXHAUSTED'; end if;
  select array_agg(provider order by provider),sum(public.geo_estimate(public.geo_price(provider,model))),
         min(public.geo_estimate(public.geo_price(provider,model))),count(public.geo_estimate(public.geo_price(provider,model)))
    into provider_keys,estimate,minimum_estimate,priced_count
    from jsonb_to_recordset(p_providers) x(provider text,model text)
    where provider in ('openai','anthropic','gemini','perplexity') and length(btrim(model))>0;
  if coalesce(cardinality(provider_keys),0)=0 then raise exception 'GEO_NO_PROVIDER'; end if;
  if cardinality(provider_keys)<>cardinality(array(select distinct unnest(provider_keys))) or cardinality(provider_keys)<>jsonb_array_length(p_providers) or priced_count<>cardinality(provider_keys) or estimate is null then raise exception 'GEO_PROVIDER_CONFIG'; end if;
  if (budget->>'spent')::numeric+minimum_estimate>(budget->>'limit')::numeric then raise exception 'GEO_BUDGET_INSUFFICIENT'; end if;
  select count(*) into v_question_count from public.geo_prompts where status='active';
  if v_question_count=0 then raise exception 'GEO_NO_QUESTIONS'; end if;
  insert into public.geo_audit_runs(run_key,region_key,source,question_count,request_count,providers,estimated_cost_usd)
    values(p_key,p_region,p_source,v_question_count,v_question_count*cardinality(provider_keys)*3,provider_keys,estimate*v_question_count*3)
    returning id into run_ref;
  insert into public.geo_jobs(kind,run_id,region_key,prompt_id,provider,model,repeat_no,idempotency_key,payload)
    select 'ai_query',run_ref,p_region,p.id,x.provider,x.model,n,
      'ai_query:'||run_ref||':'||p.id||':'||x.provider||':'||n,jsonb_build_object('question',p.question)
    from public.geo_prompts p cross join jsonb_to_recordset(p_providers) x(provider text,model text) cross join generate_series(1,3) n
    where p.status='active';
  get diagnostics v_request_count=row_count;
  if v_request_count=0 then raise exception 'GEO_NO_QUESTIONS'; end if;
  update public.geo_audit_runs set request_count=v_request_count,question_count=v_request_count/(cardinality(provider_keys)*3),
    estimated_cost_usd=estimate*v_request_count/cardinality(provider_keys) where id=run_ref;
  return run_ref;
end;
$$;

create or replace function public.geo_refresh_run(p_run uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare done_count integer; fail_count integer; total integer; new_status text;
begin
  if p_run is null then return; end if;
  select request_count into total from public.geo_audit_runs where id=p_run for update;
  select count(*) filter(where r.scored_at is not null),
         count(*) filter(where r.scored_at is null and (j.status='failed' or exists(select 1 from public.geo_jobs child where child.response_id=r.id and child.status='failed')))
    into done_count,fail_count
    from public.geo_jobs j left join public.geo_responses r on r.query_job_id=j.id where j.run_id=p_run and j.kind='ai_query';
  new_status:=case when done_count+fail_count<total then 'running' when fail_count=0 then 'completed' when done_count=0 then 'failed' else 'partial' end;
  update public.geo_audit_runs set status=new_status,completed_count=done_count,failed_count=fail_count,
    finished_at=case when new_status='running' then null else coalesce(finished_at,now()) end where id=p_run;
end;
$$;

-- First attempt plus up to three retries, spaced 1, 5 and 30 minutes.
create or replace function public.geo_retry_delay(p_attempt integer) returns interval
language sql immutable set search_path='' as $$
  select case when p_attempt<=1 then interval '1 minute' when p_attempt=2 then interval '5 minutes' else interval '30 minutes' end
$$;

create or replace function public.geo_claim_job(p_providers text[],p_sources text[]) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.geo_jobs%rowtype; expired record; budget jsonb; price jsonb; estimate numeric;
begin
  perform pg_advisory_xact_lock(hashtext('glory_geo_queue'));
  for expired in select * from public.geo_jobs where status='running' and lease_until<=now() for update skip locked loop
    update public.geo_cost_ledger set cost_status='unknown' where job_id=expired.id and attempt=expired.attempts and cost_status='reserved';
    update public.geo_jobs set status=case when attempts>=4 then 'failed' else 'retry' end,
      lease_token=null,lease_until=null,next_run_at=now()+public.geo_retry_delay(attempts),error='작업 임대 시간 초과',
      finished_at=case when attempts>=4 then now() else null end where id=expired.id;
    if expired.attempts>=4 then perform public.geo_refresh_run(expired.run_id); end if;
  end loop;
  for expired in
    update public.geo_jobs queued_job set status='failed',error='질문 승인 해제',finished_at=now()
    where queued_job.kind='ai_query' and queued_job.status in ('queued','retry')
      and not exists(select 1 from public.geo_prompts p where p.id=queued_job.prompt_id and p.status='active')
    returning queued_job.run_id
  loop perform public.geo_refresh_run(expired.run_id); end loop;
  budget:=public.geo_budget_status();
  select * into j from public.geo_jobs
    where status in ('queued','retry') and next_run_at<=now() and attempts<4 and (
      kind in ('extract','score') or
      (kind='clinic_sync' and payload->>'source'=any(p_sources)) or
      (kind='ai_query' and provider=any(p_providers)
       and exists(select 1 from public.geo_prompts p where p.id=prompt_id and p.status='active') and (budget->>'spent')::numeric < (budget->>'limit')::numeric
       and (budget->>'spent')::numeric + public.geo_estimate(public.geo_price(provider,model)) <= (budget->>'limit')::numeric)
    )
    order by case kind when 'score' then 0 when 'extract' then 1 when 'clinic_sync' then 2 else 3 end,next_run_at,created_at
    limit 1 for update skip locked;
  if j.id is null then return null; end if;
  update public.geo_jobs set status='running',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '10 minutes',error=null
    where id=j.id returning * into j;
  if j.kind='ai_query' then
    price:=public.geo_price(j.provider,j.model); estimate:=public.geo_estimate(price);
    insert into public.geo_cost_ledger(job_id,run_id,attempt,provider,model,pricing,amount_usd,cost_status)
      values(j.id,j.run_id,j.attempts,j.provider,j.model,price,estimate,'reserved');
  end if;
  update public.geo_audit_runs set status='running' where id=j.run_id and status='queued';
  return to_jsonb(j);
end;
$$;

create or replace function public.geo_lock_job(p_job uuid,p_lease uuid,p_kind text default null) returns public.geo_jobs
language plpgsql security invoker set search_path='' as $$
declare j public.geo_jobs%rowtype;
begin
  select * into j from public.geo_jobs where id=p_job and status='running' and lease_token=p_lease and lease_until>now()
    and (p_kind is null or kind=p_kind) for update;
  if j.id is null then raise exception 'GEO_LEASE_LOST'; end if;
  return j;
end;
$$;

create or replace function public.geo_record_cost(p_job uuid,p_attempt integer,p_usage jsonb,p_request_made boolean) returns void
language plpgsql security invoker set search_path='' as $$
declare price jsonb; reported numeric; amount numeric; in_tokens integer; out_tokens integer; searches integer;
begin
  select pricing into price from public.geo_cost_ledger where job_id=p_job and attempt=p_attempt for update;
  if price is null then return; end if;
  if p_usage is null then
    update public.geo_cost_ledger set cost_status=case when p_request_made then 'unknown' else 'cancelled' end,
      amount_usd=case when p_request_made then amount_usd else 0 end where job_id=p_job and attempt=p_attempt;
    return;
  end if;
  in_tokens:=greatest(0,coalesce((p_usage->>'input_tokens')::integer,0));
  out_tokens:=greatest(0,coalesce((p_usage->>'output_tokens')::integer,0));
  searches:=greatest(0,coalesce((p_usage->>'web_search_count')::integer,0));
  reported:=(p_usage->>'reported_cost_usd')::numeric;
  amount:=round((in_tokens*(price->>'input_per_million')::numeric+out_tokens*(price->>'output_per_million')::numeric)/1000000+searches*(price->>'web_search')::numeric,6);
  update public.geo_cost_ledger set model=coalesce(p_usage->>'model',model),input_tokens=in_tokens,output_tokens=out_tokens,web_search_count=searches,
    amount_usd=coalesce(reported,amount),cost_status=case when reported is not null then 'reported' else 'estimated' end
    where job_id=p_job and attempt=p_attempt;
end;
$$;

create or replace function public.geo_finish_job(p_job uuid) returns void
language sql security invoker set search_path='' as $$
  update public.geo_jobs set status='completed',lease_token=null,lease_until=null,finished_at=now(),error=null where id=p_job
$$;

create or replace function public.geo_fail_job(p_job uuid,p_lease uuid,p_message text,p_retryable boolean,p_usage jsonb,p_request_made boolean) returns void
language plpgsql security invoker set search_path='' as $$
declare j public.geo_jobs%rowtype; retry boolean;
begin
  perform pg_advisory_xact_lock(hashtext('glory_geo_queue'));
  j:=public.geo_lock_job(p_job,p_lease);
  retry:=p_retryable and j.attempts<4;
  if j.kind='ai_query' then perform public.geo_record_cost(j.id,j.attempts,p_usage,p_request_made); end if;
  update public.geo_jobs set status=case when retry then 'retry' else 'failed' end,lease_token=null,lease_until=null,
    next_run_at=now()+public.geo_retry_delay(attempts),error=left(p_message,500),finished_at=case when retry then null else now() end where id=j.id;
  if not retry then perform public.geo_refresh_run(j.run_id); end if;
end;
$$;

create or replace function public.geo_complete_query(p_job uuid,p_lease uuid,p_result jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare j public.geo_jobs%rowtype; response_ref uuid;
begin
  perform pg_advisory_xact_lock(hashtext('glory_geo_queue'));
  j:=public.geo_lock_job(p_job,p_lease,'ai_query');
  if p_result->>'provider' is distinct from j.provider or length(btrim(coalesce(p_result->>'raw_response','')))=0 or coalesce((p_result->>'web_search_count')::integer,0)<1 then raise exception 'GEO_INVALID_RESPONSE'; end if;
  insert into public.geo_responses(query_job_id,run_id,prompt_id,provider,model,repeat_no,question,raw_response,citation_urls,source_urls,citations,input_tokens,output_tokens,web_search_count,request_parameters,glory_cited)
  values(j.id,j.run_id,j.prompt_id,j.provider,p_result->>'model',j.repeat_no,j.payload->>'question',p_result->>'raw_response',
    array(select jsonb_array_elements_text(coalesce(p_result->'citation_urls','[]'))),
    array(select jsonb_array_elements_text(coalesce(p_result->'source_urls','[]'))),
    coalesce(p_result->'citations','[]'),coalesce((p_result->>'input_tokens')::integer,0),coalesce((p_result->>'output_tokens')::integer,0),
    (p_result->>'web_search_count')::integer,coalesce(p_result->'request_parameters','{}'),
    exists(select 1 from jsonb_array_elements_text(coalesce(p_result->'citation_urls','[]')) url where url~*'^https?://([a-z0-9-]+[.])*gloryclinic[.]kr(:[0-9]+)?([/?#]|$)'))
    returning id into response_ref;
  perform public.geo_record_cost(j.id,j.attempts,p_result,true);
  insert into public.geo_jobs(kind,run_id,region_key,prompt_id,response_id,idempotency_key)
    values('extract',j.run_id,j.region_key,j.prompt_id,response_ref,'extract:'||response_ref) on conflict do nothing;
  perform public.geo_finish_job(j.id);
  return response_ref;
end;
$$;

create or replace function public.geo_complete_extract(p_job uuid,p_lease uuid,p_mentions jsonb) returns void
language plpgsql security invoker set search_path='' as $$
declare j public.geo_jobs%rowtype;
begin
  j:=public.geo_lock_job(p_job,p_lease,'extract');
  with inserted as (
    insert into public.geo_mentions(response_id,run_id,raw_name,rank,clinic_id,proposed_clinic_id,status,confidence,snippet,possible_glory)
    select j.response_id,j.run_id,raw_name,rank,clinic_id,proposed_clinic_id,status,confidence,left(snippet,500),possible_glory
    from jsonb_to_recordset(p_mentions) m(raw_name text,rank integer,clinic_id uuid,proposed_clinic_id uuid,status text,confidence numeric,snippet text,possible_glory boolean)
    returning id,status
  )
  insert into public.geo_review_queue(mention_id) select id from inserted where status='review' on conflict do nothing;
  insert into public.geo_jobs(kind,run_id,region_key,prompt_id,response_id,idempotency_key)
    values('score',j.run_id,j.region_key,j.prompt_id,j.response_id,'score:'||j.response_id) on conflict do nothing;
  perform public.geo_finish_job(j.id);
end;
$$;

create or replace function public.geo_recalculate_response(p_response uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare own_rank integer; waiting boolean; root_ref uuid; last_run uuid; exposed boolean; measured timestamptz;
begin
  perform 1 from public.geo_responses where id=p_response for update;
  select min(m.rank) into own_rank from public.geo_mentions m join public.geo_clinics c on c.id=m.clinic_id
    where m.response_id=p_response and m.status='matched' and c.is_glory and not c.excluded;
  select exists(select 1 from public.geo_mentions where response_id=p_response and status='review' and possible_glory) into waiting;
  update public.geo_responses set glory_mentioned=case when own_rank is not null then true when waiting then null else false end,glory_rank=own_rank
    where id=p_response;
  select p.root_question_id into root_ref from public.geo_responses r join public.geo_prompts p on p.id=r.prompt_id where r.id=p_response;
  -- Preserve the earlier root-level recommendation fields for existing consumers.
  select a.id into last_run from public.geo_audit_runs a
    where a.region_key='eonju' and exists(select 1 from public.geo_responses r join public.geo_prompts p on p.id=r.prompt_id where r.run_id=a.id and r.scored_at is not null and p.root_question_id=root_ref)
    order by a.created_at desc limit 1;
  if last_run is not null then
    select case when bool_or(r.glory_mentioned is true) then true when bool_or(r.glory_mentioned is null) then null else false end,max(r.created_at)
      into exposed,measured from public.geo_responses r join public.geo_prompts p on p.id=r.prompt_id
      where r.scored_at is not null and r.run_id=last_run and p.root_question_id=root_ref;
    update public.geo_root_questions set measured_at=measured,glory_mentioned=exposed where id=root_ref;
  end if;
end;
$$;
create or replace function public.geo_complete_score(p_job uuid,p_lease uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare j public.geo_jobs%rowtype;
begin
  j:=public.geo_lock_job(p_job,p_lease,'score');
  update public.geo_responses set scored_at=now() where id=j.response_id;
  perform public.geo_recalculate_response(j.response_id);
  perform public.geo_finish_job(j.id);
  perform public.geo_refresh_run(j.run_id);
end;
$$;

-- Merge across successive imports and across API providers without resetting
-- aliases, exclusion choices or the identity of the client's clinic.
create or replace function public.geo_upsert_clinic(p_region text,p_record jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare clinic_ref uuid; name_key text; addr_key text; tel_key text; src text; external_id text;
begin
  perform pg_advisory_xact_lock(hashtext('glory_geo_clinic_merge'));
  name_key:=p_record->>'normalized_name'; addr_key:=p_record->>'address_key'; tel_key:=coalesce(p_record->>'phone_key','');
  src:=p_record->>'source'; external_id:=p_record->>'source_id';
  if name_key is null or length(name_key)=0 or addr_key is null or length(addr_key)=0 then raise exception 'GEO_CLINIC_INVALID'; end if;
  select clinic_id into clinic_ref from public.geo_clinic_sources where source=src and source_id=external_id;
  if clinic_ref is null then
    select id into clinic_ref from public.geo_clinics c
      where (c.is_glory and name_key~'(글로리(피부과)?(의원|클리닉)|글로리피부과|glory(clinic|dermatology))' and addr_key~'봉은사로207([^0-9]|$)' and name_key!~'(명동|제주)')
        or (not c.is_glory and c.normalized_name=name_key and (c.address_key=addr_key or (tel_key<>'' and c.phone_key=tel_key)))
      order by is_glory desc, case source when 'hira' then 0 else 1 end,id limit 1;
  end if;
  if clinic_ref is null then
    insert into public.geo_clinics(canonical_name,normalized_name,address,address_key,phone,phone_key,latitude,longitude,district,website,source)
    values(p_record->>'canonical_name',name_key,p_record->>'address',addr_key,p_record->>'phone',tel_key,(p_record->>'latitude')::double precision,(p_record->>'longitude')::double precision,p_record->>'district',p_record->>'website',src)
    returning id into clinic_ref;
  else
    update public.geo_clinics set
      canonical_name=case when src='hira' and not is_glory then p_record->>'canonical_name' else canonical_name end,
      normalized_name=case when src='hira' and not is_glory then name_key else normalized_name end,
      address=case when src='hira' and not is_glory then p_record->>'address' else address end,
      address_key=case when src='hira' and not is_glory then addr_key else address_key end,
      aliases=case when not is_glory and p_record->>'canonical_name'<>canonical_name
        then array(select distinct alias from unnest(array_append(aliases,case when src='hira' then canonical_name else p_record->>'canonical_name' end)) alias) else aliases end,
      phone=coalesce(case when src='hira' then p_record->>'phone' end,phone,p_record->>'phone'),
      phone_key=coalesce(case when src='hira' and tel_key<>'' then tel_key end,nullif(phone_key,''),tel_key),
      latitude=coalesce(case when src='hira' then (p_record->>'latitude')::double precision end,latitude,(p_record->>'latitude')::double precision),
      longitude=coalesce(case when src='hira' then (p_record->>'longitude')::double precision end,longitude,(p_record->>'longitude')::double precision),
      district=coalesce(district,p_record->>'district'),
      website=case when is_glory then website else coalesce(case when src='hira' then p_record->>'website' end,website,p_record->>'website') end,
      source=case when is_glory then 'manual' when source<>src then 'merged' else source end,last_collected_at=now()
    where id=clinic_ref;
  end if;
  insert into public.geo_clinic_sources(source,source_id,clinic_id) values(src,external_id,clinic_ref)
    on conflict(source,source_id) do update set clinic_id=excluded.clinic_id;
  insert into public.geo_region_clinics(region_key,clinic_id) values(p_region,clinic_ref) on conflict do nothing;
  return clinic_ref;
end;
$$;
create or replace function public.geo_enqueue_clinics(p_region text,p_key text,p_tasks jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare count_jobs integer;
begin
  perform pg_advisory_xact_lock(hashtext('glory_geo_queue'));
  if exists(select 1 from public.geo_jobs where region_key=p_region and kind='clinic_sync' and status in ('queued','retry','running')) then raise exception 'GEO_CLINIC_SYNC_ACTIVE'; end if;
  insert into public.geo_jobs(kind,region_key,idempotency_key,payload)
    select 'clinic_sync',p_region,'clinic_sync:'||p_key||':'||t.source||':'||coalesce(t.district,''),jsonb_build_object('source',t.source,'district',t.district)
    from jsonb_to_recordset(p_tasks) t(source text,district text) where t.source in ('hira','kakao')
    on conflict do nothing;
  get diagnostics count_jobs=row_count;
  return count_jobs;
end;
$$;
create or replace function public.geo_complete_clinic_sync(p_job uuid,p_lease uuid,p_clinics jsonb) returns void
language plpgsql security invoker set search_path='' as $$
declare j public.geo_jobs%rowtype; item jsonb;
begin
  j:=public.geo_lock_job(p_job,p_lease,'clinic_sync');
  for item in select jsonb_array_elements(p_clinics) loop perform public.geo_upsert_clinic(j.region_key,item); end loop;
  perform public.geo_finish_job(j.id);
end;
$$;

create or replace function public.geo_resolve_review(p_review uuid,p_clinic uuid,p_ignore boolean,p_actor uuid,p_new_clinic jsonb default null) returns void
language plpgsql security invoker set search_path='' as $$
declare m public.geo_mentions%rowtype; clinic_ref uuid; region_ref text; own_clinic boolean;
begin
  select mrow.* into m from public.geo_review_queue q join public.geo_mentions mrow on mrow.id=q.mention_id
    where q.id=p_review and q.status='pending' for update of q,mrow;
  if m.id is null then raise exception 'GEO_REVIEW_RESOLVED'; end if;
  select region_key into region_ref from public.geo_audit_runs where id=m.run_id;
  if not p_ignore then
    clinic_ref:=p_clinic;
    if clinic_ref is null and p_new_clinic is not null then clinic_ref:=public.geo_upsert_clinic(region_ref,p_new_clinic); end if;
    select is_glory into own_clinic from public.geo_clinics where id=clinic_ref and not excluded;
    if own_clinic is null or (own_clinic and not m.possible_glory) then raise exception 'GEO_CLINIC_MISMATCH'; end if;
    insert into public.geo_region_clinics(region_key,clinic_id) values(region_ref,clinic_ref) on conflict do nothing;
  end if;
  update public.geo_mentions set clinic_id=clinic_ref,status=case when p_ignore then 'ignored' else 'matched' end,confidence=1 where id=m.id;
  update public.geo_review_queue set status=case when p_ignore then 'ignored' else 'matched' end,reviewed_by=p_actor,reviewed_at=now() where id=p_review;
  perform public.geo_recalculate_response(m.response_id);
end;
$$;

create or replace function public.geo_purge_responses() returns void
language plpgsql security invoker set search_path='' as $$
begin
  update public.geo_mentions m set snippet='' from public.geo_responses r where r.id=m.response_id and r.expires_at<now() and r.raw_response<>'';
  update public.geo_responses set raw_response='',citations='[]',citation_urls='{}',source_urls='{}',request_parameters='{}'
    where expires_at<now() and raw_response<>'';
end;
$$;

create or replace function public.geo_add_clinic_alias(p_clinic uuid,p_alias text) returns void
language plpgsql security invoker set search_path='' as $$
begin
  update public.geo_clinics set aliases=array_append(aliases,btrim(p_alias)) where id=p_clinic
    and not exists(select 1 from unnest(aliases) a where public.geo_compact_question(a)=public.geo_compact_question(p_alias))
    and public.geo_compact_question(canonical_name)<>public.geo_compact_question(p_alias);
end;
$$;
create or replace function public.geo_set_budget(p_limit numeric,p_global numeric) returns void
language plpgsql security invoker set search_path='' as $$
begin
  if p_limit<0 or p_global<0 or p_limit>100000 or p_global>100000 then raise exception 'GEO_BUDGET_INVALID'; end if;
  perform pg_advisory_xact_lock(hashtext('glory_geo_queue'));
  update public.geo_settings set value=value||jsonb_build_object('project_monthly_usd',p_limit,'global_monthly_usd',p_global),updated_at=now() where key='budgets';
end;
$$;

-- No public or unauthenticated access. The application checks the administrator
-- session before using its service-role client; SQL functions are server-only.
do $$
declare table_name text; fn record;
begin
  foreach table_name in array array['geo_regions','geo_settings','geo_prompts','geo_prompt_columns','geo_clinics','geo_clinic_sources','geo_region_clinics','geo_audit_runs','geo_jobs','geo_responses','geo_mentions','geo_review_queue','geo_cost_ledger']
  loop
    execute format('alter table public.%I enable row level security',table_name);
    execute format('revoke all on table public.%I from public,anon,authenticated',table_name);
    execute format('grant select,insert,update,delete on table public.%I to service_role',table_name);
  end loop;
  for fn in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any(array[
    'geo_compact_question','geo_sync_root','geo_sync_question_trigger','geo_sync_column','geo_column_prompt_trigger',
    'geo_budget_status','geo_price','geo_estimate','geo_start_run','geo_refresh_run','geo_retry_delay','geo_claim_job','geo_lock_job',
    'geo_record_cost','geo_finish_job','geo_fail_job','geo_complete_query','geo_complete_extract','geo_recalculate_response','geo_complete_score',
    'geo_upsert_clinic','geo_enqueue_clinics','geo_complete_clinic_sync','geo_resolve_review','geo_purge_responses','geo_add_clinic_alias','geo_set_budget'
  ]) loop
    execute format('revoke all on function %s from public,anon,authenticated',fn.signature);
    execute format('grant execute on function %s to service_role',fn.signature);
  end loop;
end;
$$;
commit;
