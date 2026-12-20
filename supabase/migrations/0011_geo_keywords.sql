begin;

-- The current project has not yet installed the GEO question register.
-- Keep 0010_column_webzine intact and provide the question tables used by
-- keyword collection and future exposure measurements here.
create table if not exists public.geo_root_questions (
  id uuid primary key default gen_random_uuid(),
  group_key text unique,
  question text not null unique check (char_length(btrim(question)) between 1 and 180),
  treatment_slug text,
  treatment_slugs text[] not null default '{}',
  modifier text check (modifier in ('effect','maintenance','shots','price','pain','side_effects','review','comparison','type','region')),
  source text not null default 'manual' check (source in ('manual','naver','reader')),
  status text not null default 'draft' check (status in ('draft','approved','rejected','archived')),
  search_volume bigint not null default 0 check (search_volume >= 0),
  measured_at timestamptz,
  glory_mentioned boolean,
  created_at timestamptz not null default now()
);

create table if not exists public.geo_question_variants (
  id uuid primary key default gen_random_uuid(),
  root_question_id uuid not null references public.geo_root_questions(id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 180),
  intent text,
  status text not null default 'draft' check (status in ('draft','approved','rejected')),
  search_volume bigint check (search_volume is null or search_volume >= 0),
  created_at timestamptz not null default now(),
  unique (root_question_id, question)
);

create table if not exists public.geo_keywords (
  id uuid primary key default gen_random_uuid(),
  seed text not null check (char_length(btrim(seed)) between 1 and 300),
  keyword text not null check (char_length(btrim(keyword)) between 1 and 200),
  keyword_key text not null unique,
  pc_volume integer not null check (pc_volume >= 0),
  mobile_volume integer not null check (mobile_volume >= 0),
  total_volume bigint generated always as (pc_volume::bigint + mobile_volume::bigint) stored,
  competition text,
  treatment_slug text,
  modifier text check (modifier in ('effect','maintenance','shots','price','pain','side_effects','review','comparison','type','region')),
  source text not null check (source in ('naver_api','excel_upload')),
  is_low_volume boolean not null default false,
  collected_at timestamptz not null default now()
);

create table if not exists public.geo_keyword_history (
  keyword_id uuid not null references public.geo_keywords(id) on delete cascade,
  collected_on date not null,
  total_volume bigint not null check (total_volume >= 0),
  primary key (keyword_id, collected_on)
);

create index if not exists geo_keywords_collected_idx on public.geo_keywords (collected_at desc);
create index if not exists geo_root_questions_volume_idx on public.geo_root_questions (search_volume desc, id);

-- Raw keywords and reader-question recommendations are staff data.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['geo_root_questions', 'geo_question_variants', 'geo_keywords', 'geo_keyword_history']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select on table public.%I to authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to service_role', table_name);
    execute format('drop policy if exists geo_admin_read on public.%I', table_name);
    execute format('create policy geo_admin_read on public.%I for select to authenticated using ((select private.is_admin()))', table_name);
  end loop;
end;
$$;

-- The server merges the latest deduplicated keywords and computes approved
-- rule-based question candidates. The revision prevents a concurrent import
-- from overwriting their aggregate with an older snapshot.
create or replace function public.geo_import_keywords(
  p_expected_revision timestamptz,
  p_rows jsonb,
  p_questions jsonb
)
returns jsonb
language plpgsql security invoker
set search_path = ''
as $$
declare
  revision timestamptz;
  collected timestamptz;
  imported_count integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('glory_geo_keyword_import'));
  select max(collected_at) into revision from public.geo_keywords;
  if revision is distinct from p_expected_revision then
    raise exception 'geo keyword snapshot changed' using errcode = '40001';
  end if;

  collected := greatest(clock_timestamp(), revision + interval '1 microsecond');
  with imported as (
    insert into public.geo_keywords (
      seed, keyword, keyword_key, pc_volume, mobile_volume, competition,
      treatment_slug, modifier, source, is_low_volume, collected_at
    )
    select seed, keyword, keyword_key, pc_volume, mobile_volume, competition,
           treatment_slug, modifier, source, is_low_volume, collected
    from jsonb_to_recordset(p_rows) as row(
      seed text, keyword text, keyword_key text, pc_volume integer, mobile_volume integer,
      competition text, treatment_slug text, modifier text, source text, is_low_volume boolean
    )
    on conflict (keyword_key) do update set
      seed = excluded.seed, keyword = excluded.keyword, pc_volume = excluded.pc_volume,
      mobile_volume = excluded.mobile_volume, competition = excluded.competition,
      treatment_slug = excluded.treatment_slug, modifier = excluded.modifier,
      source = excluded.source, is_low_volume = excluded.is_low_volume, collected_at = excluded.collected_at
    returning id, total_volume
  )
  insert into public.geo_keyword_history (keyword_id, collected_on, total_volume)
    select id, (collected at time zone 'Asia/Seoul')::date, total_volume from imported
    on conflict (keyword_id, collected_on) do update set total_volume = excluded.total_volume;
  get diagnostics imported_count = row_count;

  -- Preserve questions that have been edited, approved or rejected. A matching
  -- question receives only an updated volume, including previously entered questions.
  with candidates as (
    select * from jsonb_to_recordset(p_questions) as item(
      group_key text, question text, treatment_slug text, treatment_slugs text[], modifier text, search_volume bigint
    )
  )
  update public.geo_root_questions q set search_volume = c.search_volume
  from candidates c where q.group_key = c.group_key or q.question = c.question;

  insert into public.geo_root_questions (group_key, question, treatment_slug, treatment_slugs, modifier, search_volume, source, status)
  select c.group_key, c.question, c.treatment_slug, c.treatment_slugs, c.modifier, c.search_volume, 'naver', 'draft'
  from jsonb_to_recordset(p_questions) as c(
    group_key text, question text, treatment_slug text, treatment_slugs text[], modifier text, search_volume bigint
  )
  where not exists (select 1 from public.geo_root_questions q where q.group_key = c.group_key or q.question = c.question)
  on conflict (question) do update set search_volume = excluded.search_volume;

  update public.geo_root_questions q set search_volume = 0
  where q.source = 'naver' and q.group_key is not null and not exists (
    select 1 from jsonb_to_recordset(p_questions) as c(group_key text) where c.group_key = q.group_key
  );

  return jsonb_build_object('imported', imported_count, 'questions', jsonb_array_length(p_questions), 'collected_at', collected);
end;
$$;

revoke all on function public.geo_import_keywords(timestamptz, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.geo_import_keywords(timestamptz, jsonb, jsonb) to service_role;

commit;
