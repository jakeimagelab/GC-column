begin;

-- The whole promo page is one jsonb document (lib/promo.ts). One row only.
create table public.promo_page (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  published boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Earlier saves, newest 20. Server (service role) only.
create table public.promo_page_revisions (
  id bigint generated always as identity primary key,
  data jsonb not null,
  saved_at timestamptz not null
);

alter table public.promo_page enable row level security;
alter table public.promo_page_revisions enable row level security;
revoke all on public.promo_page, public.promo_page_revisions from public, anon, authenticated;
grant select on public.promo_page to anon, authenticated;
grant select, insert, update on public.promo_page to service_role;
grant select, insert, delete on public.promo_page_revisions to service_role;

create policy promo_page_published_select on public.promo_page
for select to anon, authenticated using (published);

-- save: page_data, with the updated_at the editor opened (null for the first save).
-- publish: is_published only; the last saved time stays as it is.
create function public.manage_promo_page(operation text, expected_version timestamptz, page_data jsonb, is_published boolean)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  current_page public.promo_page;
  saved_version timestamptz;
begin
  if operation is null or operation not in ('save', 'publish') then return jsonb_build_object('result', 'invalid'); end if;
  perform pg_advisory_xact_lock(hashtext('glory_promo_page'));
  select * into current_page from public.promo_page where id = 1;

  if current_page.updated_at is distinct from expected_version then
    return jsonb_build_object('result', 'conflict');
  end if;

  if operation = 'publish' then
    if current_page.id is null or is_published is null then return jsonb_build_object('result', 'invalid'); end if;
    update public.promo_page set published = is_published where id = 1;
    return jsonb_build_object('result', 'saved', 'updated_at', current_page.updated_at);
  end if;

  if page_data is null or jsonb_typeof(page_data) <> 'object' then return jsonb_build_object('result', 'invalid'); end if;

  if current_page.id is null then
    insert into public.promo_page (id, data, updated_at) values (1, page_data, clock_timestamp())
    returning updated_at into saved_version;
  else
    insert into public.promo_page_revisions (data, saved_at) values (current_page.data, current_page.updated_at);
    delete from public.promo_page_revisions where id in (
      select id from public.promo_page_revisions order by id desc offset 20
    );
    update public.promo_page set data = page_data,
      updated_at = greatest(clock_timestamp(), current_page.updated_at + interval '1 microsecond')
    where id = 1 returning updated_at into saved_version;
  end if;
  return jsonb_build_object('result', 'saved', 'updated_at', saved_version);
end;
$$;

revoke all on function public.manage_promo_page(text, timestamptz, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.manage_promo_page(text, timestamptz, jsonb, boolean) to service_role;

commit;
