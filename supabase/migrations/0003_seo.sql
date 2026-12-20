begin;

alter table public.columns add column og_image_alt text;

-- Phase 1 populated og_image with the card artwork by default. Store only overrides.
alter table public.columns disable trigger stamp_column_update;
alter table public.columns disable trigger record_column_revision;
update public.columns
set og_image = null
where og_image = coalesce(data->>'listImage', data->>'heroImage', data->'photo'->>'src');
update public.columns
set data = data || jsonb_build_object('ogImage', og_image),
    draft_data = case when draft_data is not null then draft_data || jsonb_build_object('ogImage', og_image) end
where og_image is not null;
alter table public.columns enable trigger stamp_column_update;
alter table public.columns enable trigger record_column_revision;

create table public.redirects (
  from_path text primary key,
  to_path text not null,
  created_at timestamptz not null default now(),
  check (from_path <> to_path),
  check (from_path ~ '^/[^/][^?#%[:cntrl:]]*$' and from_path not like '%//%'
    and from_path !~ '(^|/)\.\.?(/|$)' and position(chr(92) in from_path) = 0
    and length(from_path) <= 500 and from_path !~ '^/(admin|api|_next)(/|$)'),
  check (to_path ~ '^/([^/][^?#%[:cntrl:]]*)?$' and to_path not like '%//%'
    and to_path !~ '(^|/)\.\.?(/|$)' and position(chr(92) in to_path) = 0
    and length(to_path) <= 500 and to_path !~ '^/(admin|api|_next)(/|$)')
);
create index redirects_destination_idx on public.redirects (to_path);

create table public.indexing_log (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('indexnow', 'manual', 'sitemap', 'llms')),
  url text not null,
  status text not null check (status in ('pending', 'success', 'failed', 'skipped')),
  response text,
  requested_at timestamptz not null default now()
);
create index indexing_log_recent_idx on public.indexing_log (kind, requested_at desc, id desc);
create index indexing_log_dedup_idx on public.indexing_log (url, requested_at desc) where kind = 'indexnow';

alter table public.redirects enable row level security;
alter table public.indexing_log enable row level security;
revoke all on public.redirects, public.indexing_log from public, anon, authenticated;
grant select on public.redirects to anon, authenticated;
grant select on public.indexing_log to authenticated;
grant select, insert, update, delete on public.redirects, public.indexing_log to service_role;

create policy redirects_public_read on public.redirects for select to anon, authenticated using (true);
create policy indexing_log_admin_read on public.indexing_log for select to authenticated
  using ((select private.is_admin()));

-- This settings key contains only the verification codes and other public metadata.
grant select (key, value) on public.site_settings to anon;
create policy site_settings_public_seo on public.site_settings for select to anon using (key = 'seo');

create function private.reserve_column_path()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('seo_redirects'));
  if new.slug in ('all', 'category') or exists (
    select 1 from public.redirects where from_path = '/column/' || new.slug
  ) then
    raise unique_violation using message = 'Column path is reserved';
  end if;
  return new;
end;
$$;
revoke all on function private.reserve_column_path() from public;
create trigger reserve_column_path before insert or update of slug on public.columns
for each row execute function private.reserve_column_path();

create function public.save_column_seo(
  column_uuid uuid, row_version timestamptz, actor uuid, new_slug text,
  seo_title text, seo_description text, seo_keywords text[], seo_image text, seo_image_alt text,
  confirm_redirect boolean
)
returns text
language plpgsql set search_path = ''
as $$
declare
  current_row public.columns;
  old_path text;
  new_path text;
  seo_patch jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('seo_redirects'));
  select * into current_row from public.columns
  where id = column_uuid and updated_at = row_version and status <> 'archived' for update;
  if not found then return 'conflict'; end if;

  old_path := '/column/' || current_row.slug;
  new_path := '/column/' || new_slug;
  if new_path <> old_path then
    if exists (select 1 from public.columns where slug = new_slug) or new_slug in ('all', 'category')
      or exists (select 1 from public.redirects where from_path = new_path and to_path <> old_path)
    then return 'slug_taken'; end if;
    if current_row.published_at is not null and not confirm_redirect then return 'confirm_redirect'; end if;

    -- Reclaim the column's own former alias if it is moving back to an old slug.
    delete from public.redirects where from_path = new_path and to_path = old_path;
    update public.redirects set to_path = new_path where to_path = old_path;
    if current_row.published_at is not null then
      insert into public.redirects (from_path, to_path) values (old_path, new_path);
    end if;

    update public.reader_questions set column_slug = new_slug where column_slug = current_row.slug;
    update public.reader_questions set source_columns = array_replace(source_columns, current_row.slug, new_slug)
    where source_columns @> array[current_row.slug];
  end if;

  seo_patch := jsonb_build_object('slug', new_slug, 'keywords', seo_keywords);
  if new_slug <> current_row.slug and current_row.published_at is not null then
    seo_patch := seo_patch || jsonb_build_object('originalSlug', coalesce(current_row.data->>'originalSlug', current_row.slug));
  end if;
  seo_patch := seo_patch || jsonb_strip_nulls(jsonb_build_object(
    'metaTitle', seo_title, 'metaDescription', seo_description, 'ogImage', seo_image, 'ogImageAlt', seo_image_alt
  ));
  update public.columns
  set slug = new_slug, meta_title = seo_title, meta_description = seo_description, keywords = seo_keywords,
      og_image = seo_image, og_image_alt = seo_image_alt,
      data = (data - array['metaTitle', 'metaDescription', 'ogImage', 'ogImageAlt']) || seo_patch,
      draft_data = case when draft_data is not null then
        (draft_data - array['metaTitle', 'metaDescription', 'ogImage', 'ogImageAlt']) || seo_patch
      end,
      updated_by = actor
  where id = column_uuid;

  return 'saved';
end;
$$;
revoke all on function public.save_column_seo(uuid, timestamptz, uuid, text, text, text, text[], text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.save_column_seo(uuid, timestamptz, uuid, text, text, text, text[], text, text, boolean)
  to service_role;

create function public.add_seo_redirect(source_path text, target_path text)
returns text
language plpgsql set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('seo_redirects'));
  if source_path = target_path or source_path in ('/', '/column', '/column/all', '/column/category')
    or exists (select 1 from public.columns where '/column/' || slug = source_path)
    or exists (select 1 from public.redirects where from_path in (source_path, target_path))
  then return 'conflict'; end if;

  insert into public.redirects (from_path, to_path) values (source_path, target_path);
  update public.redirects set to_path = target_path where to_path = source_path;
  return 'saved';
end;
$$;
revoke all on function public.add_seo_redirect(text, text) from public, anon, authenticated;
grant execute on function public.add_seo_redirect(text, text) to service_role;

create function public.claim_indexnow(urls text[], manual_request boolean, skip_reason text)
returns jsonb
language plpgsql set search_path = ''
as $$
declare
  claim_time timestamptz;
  day_start timestamptz;
  claims jsonb;
  count_today integer;
begin
  perform pg_advisory_xact_lock(hashtext('seo_indexnow'));
  claim_time := clock_timestamp();
  if manual_request then
    day_start := date_trunc('day', claim_time at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
    select count(*) into count_today from public.indexing_log where kind = 'manual' and requested_at >= day_start;
    if count_today >= 3 then return jsonb_build_object('limited', true); end if;
    insert into public.indexing_log (kind, url, status, response, requested_at)
    values ('manual', '/admin/seo', case when skip_reason is null then 'success' else 'skipped' end,
      coalesce(skip_reason, '관리자 수동 요청 접수'), claim_time);
  end if;

  with inserted as (
    insert into public.indexing_log (kind, url, status, response, requested_at)
    select 'indexnow', input.url, case when skip_reason is null then 'pending' else 'skipped' end, skip_reason, claim_time
    from (select distinct url from unnest(urls) as item(url)) as input
    where not exists (
      select 1 from public.indexing_log as recent
      where recent.kind = 'indexnow' and recent.url = input.url
        and recent.requested_at > claim_time - interval '10 minutes'
        and (recent.status <> 'skipped' or skip_reason is not null)
    )
    returning id, url
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'url', url)), '[]') into claims from inserted;

  return jsonb_build_object('entries', claims);
end;
$$;
revoke all on function public.claim_indexnow(text[], boolean, text) from public, anon, authenticated;
grant execute on function public.claim_indexnow(text[], boolean, text) to service_role;

commit;
