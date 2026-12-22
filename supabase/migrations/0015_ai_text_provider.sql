begin;

-- Existing records were generated through OpenAI. Keep image reservations
-- and their existing limit unchanged.
alter table public.ai_usage add column if not exists provider text not null default 'openai'
  check (provider in ('anthropic', 'openai'));
-- Scheduled GEO extraction has no human actor. Its provider calls still use
-- the same daily/minute limit in a separate system-owned quota bucket.
alter table public.ai_usage alter column admin_user_id drop not null;

create or replace function public.reserve_ai_text_usage(p_admin_user_id uuid, p_provider text, p_model text)
returns uuid language plpgsql set search_path = '' as $$
declare
  checked_at timestamptz;
  day_start timestamptz;
  last_minute bigint;
  today bigint;
  usage_id uuid;
begin
  if p_provider is null or p_provider not in ('anthropic', 'openai') or p_model is null or length(p_model) not between 1 and 200 then
    raise invalid_parameter_value;
  end if;
  if p_admin_user_id is not null and not exists (select 1 from public.admin_users where user_id = p_admin_user_id) then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || coalesce(p_admin_user_id::text, 'system'), 0));
  checked_at := clock_timestamp();
  day_start := date_trunc('day', checked_at at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  select count(*) filter (where created_at >= checked_at - interval '1 minute'),
         count(*) filter (where created_at >= day_start) into last_minute, today
    from public.ai_usage where admin_user_id is not distinct from p_admin_user_id and kind = 'draft'
      and created_at >= least(day_start, checked_at - interval '1 minute');
  if last_minute >= 3 or today >= 30 then return null; end if;
  insert into public.ai_usage (admin_user_id, provider, model, kind, created_at)
    values (p_admin_user_id, p_provider, p_model, 'draft', checked_at) returning id into usage_id;
  return usage_id;
end;
$$;
revoke all on function public.reserve_ai_text_usage(uuid, text, text) from public, anon, authenticated;
grant execute on function public.reserve_ai_text_usage(uuid, text, text) to service_role;
commit;
