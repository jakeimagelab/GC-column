begin;

create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null,
  role text not null check (role in ('director', 'agency')),
  created_at timestamptz not null default now()
);

create table public.columns (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  status text not null default 'draft' check (status in ('draft', 'published')),
  title text not null,
  category_slug text not null,
  treatment_slugs text[] not null default '{}',
  concerns text[] not null default '{}',
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  meta_title text,
  meta_description text,
  keywords text[] not null default '{}',
  og_image text,
  published_at date,
  updated_at timestamptz not null default now(),
  reviewed_at date,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  check (status <> 'published' or published_at is not null)
);

create table public.column_revisions (
  id uuid primary key default gen_random_uuid(),
  column_id uuid not null references public.columns(id) on delete cascade,
  data jsonb not null,
  saved_by uuid references auth.users(id) on delete set null,
  saved_at timestamptz not null default now()
);
create index column_revisions_history_idx on public.column_revisions (column_id, saved_at desc);

create table public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.popups (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  image_pc text,
  image_mobile text,
  link_url text,
  starts_at timestamptz,
  ends_at timestamptz,
  enabled boolean not null default false,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  check (starts_at is null or ends_at is null or ends_at > starts_at)
);

-- Historical question IDs are text, such as q-xerf-001.
create table public.reader_questions (
  id text primary key default gen_random_uuid()::text,
  column_slug text,
  question text not null,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'answered', 'published', 'rejected')),
  consent_privacy boolean not null,
  consent_public boolean not null default false,
  answer text,
  answered_at date,
  answered_by text,
  approved_by_doctor boolean not null default false,
  source_columns text[] not null default '{}',
  tags text[] not null default '{}'
);
create index reader_questions_public_idx on public.reader_questions (column_slug, created_at)
  where status = 'published' and consent_public;

-- Membership lookup must not recurse into the admin_users RLS policy.
-- Keep the definer function outside the exposed API schemas.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users where user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['admin_users', 'columns', 'column_revisions', 'site_settings', 'popups', 'reader_questions']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to authenticated, service_role', table_name);
    execute format('create policy admin_access on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', table_name);
  end loop;
end;
$$;

grant select on public.columns, public.popups, public.reader_questions to anon;
grant insert (column_slug, question, consent_privacy, consent_public, source_columns) on public.reader_questions to anon;

create policy published_columns on public.columns for select to anon, authenticated
  using (status = 'published');

create policy active_popups on public.popups for select to anon, authenticated
  using (enabled and (starts_at is null or starts_at <= now()) and (ends_at is null or now() < ends_at));

create policy public_questions on public.reader_questions for select to anon, authenticated
  using (status = 'published' and consent_public);

create policy submit_question on public.reader_questions for insert to anon
  with check (
    status = 'pending' and consent_privacy and answer is null
    and (source_columns = '{}' or (column_slug is not null and source_columns = array[column_slug]))
    and char_length(btrim(question)) between 10 and 500
    and question !~* '(https?://|www[.]|[a-z0-9-]+[.](com|net|org|kr|io))'
  );

create function private.record_column_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.column_revisions (column_id, data, saved_by)
  values (new.id, new.data, coalesce((select auth.uid()), new.updated_by, new.created_by));
  return new;
end;
$$;
revoke all on function private.record_column_revision() from public;

create trigger record_column_revision
after insert or update on public.columns
for each row execute function private.record_column_revision();

insert into storage.buckets (id, name, public)
values ('column-images', 'column-images', true)
on conflict (id) do update set public = true;

create policy column_images_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'column-images');

create policy column_images_admin_write on storage.objects for all to authenticated
  using (bucket_id = 'column-images' and (select private.is_admin()))
  with check (bucket_id = 'column-images' and (select private.is_admin()));

commit;
