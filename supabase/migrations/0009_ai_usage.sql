create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users(id) on delete cascade,
  model text not null,
  created_at timestamptz not null default now(),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0)
);

create index if not exists ai_usage_admin_created_idx
  on public.ai_usage (admin_user_id, created_at desc);

alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from public, anon, authenticated;
grant select, insert, update on public.ai_usage to service_role;

create or replace function public.reserve_ai_usage(p_admin_user_id uuid, p_model text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  checked_at timestamptz;
  day_start timestamptz;
  last_minute bigint;
  today bigint;
  usage_id uuid;
begin
  if not exists (select 1 from public.admin_users where user_id = p_admin_user_id) then
    raise insufficient_privilege;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || p_admin_user_id::text, 0));
  checked_at := clock_timestamp();
  day_start := date_trunc('day', checked_at at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';

  select count(*) filter (where created_at >= checked_at - interval '1 minute'),
         count(*) filter (where created_at >= day_start)
    into last_minute, today
    from public.ai_usage
    where admin_user_id = p_admin_user_id
      and created_at >= least(day_start, checked_at - interval '1 minute');

  if last_minute >= 3 or today >= 30 then
    return null;
  end if;

  insert into public.ai_usage (admin_user_id, model, created_at)
    values (p_admin_user_id, p_model, checked_at)
    returning id into usage_id;
  return usage_id;
end;
$$;

revoke all on function public.reserve_ai_usage(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, text) to service_role;
