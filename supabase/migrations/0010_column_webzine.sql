begin;

-- Article JSON remains the published snapshot; the generated column exposes
-- the same confirmed sentences without a separately writable copy.
alter table public.columns add column if not exists key_sentences jsonb
  generated always as (coalesce(data->'key_sentences', '[]'::jsonb)) stored;
alter table public.columns drop constraint if exists column_key_sentences_limit;
alter table public.columns add constraint column_key_sentences_limit check (
  case when jsonb_typeof(key_sentences) = 'array' then jsonb_array_length(key_sentences) <= 3 else false end
);
alter table public.columns drop constraint if exists column_draft_key_sentences_limit;
alter table public.columns add constraint column_draft_key_sentences_limit check (
  case when draft_data is null or not (draft_data ? 'key_sentences') then true
       when jsonb_typeof(draft_data->'key_sentences') = 'array' then jsonb_array_length(draft_data->'key_sentences') <= 3
       else false end
);
grant select (key_sentences) on public.columns to anon, authenticated;

alter table public.ai_usage add column if not exists kind text not null default 'draft'
  check (kind in ('draft', 'image'));
create index if not exists ai_usage_image_day_idx on public.ai_usage(created_at) where kind = 'image';

-- Reserve four image records atomically before calling the model. A failed
-- upstream request still counts toward the spending limit.
create or replace function public.reserve_ai_image_usage(p_admin_user_id uuid, p_model text, p_daily_limit integer, p_image_count integer)
returns boolean language plpgsql set search_path = '' as $$
declare
  day_start timestamptz;
  today bigint;
begin
  if not exists (select 1 from public.admin_users where user_id = p_admin_user_id) then
    raise insufficient_privilege;
  end if;
  if p_daily_limit is null or p_daily_limit < 0 or p_daily_limit > 200 or p_image_count is distinct from 4 then
    raise invalid_parameter_value;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ai_image_usage', 0));
  day_start := date_trunc('day', clock_timestamp() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  select count(*) into today from public.ai_usage where kind = 'image' and created_at >= day_start;
  if today + p_image_count > p_daily_limit then return false; end if;
  insert into public.ai_usage (admin_user_id, model, kind) select p_admin_user_id, p_model, 'image' from generate_series(1, p_image_count);
  return true;
end;
$$;
revoke all on function public.reserve_ai_image_usage(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_image_usage(uuid, text, integer, integer) to service_role;

-- Keep the existing text-draft rate limit independent of image reservations.
create or replace function public.reserve_ai_usage(p_admin_user_id uuid, p_model text)
returns uuid language plpgsql set search_path = '' as $$
declare
  checked_at timestamptz;
  day_start timestamptz;
  last_minute bigint;
  today bigint;
  usage_id uuid;
begin
  if not exists (select 1 from public.admin_users where user_id = p_admin_user_id) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || p_admin_user_id::text, 0));
  checked_at := clock_timestamp();
  day_start := date_trunc('day', checked_at at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  select count(*) filter (where created_at >= checked_at - interval '1 minute'),
         count(*) filter (where created_at >= day_start) into last_minute, today
    from public.ai_usage where admin_user_id = p_admin_user_id and kind = 'draft'
      and created_at >= least(day_start, checked_at - interval '1 minute');
  if last_minute >= 3 or today >= 30 then return null; end if;
  insert into public.ai_usage (admin_user_id, model, created_at) values (p_admin_user_id, p_model, checked_at) returning id into usage_id;
  return usage_id;
end;
$$;
revoke all on function public.reserve_ai_usage(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, text) to service_role;
commit;
