begin;

alter table public.columns drop constraint columns_status_check;
alter table public.columns add constraint columns_status_check
  check (status in ('draft', 'published', 'archived'));
alter table public.columns add column draft_data jsonb
  check (draft_data is null or jsonb_typeof(draft_data) = 'object');

-- Let the database issue a distinct optimistic-lock token for every update.
create function private.stamp_column_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;
revoke all on function private.stamp_column_update() from public;
create trigger stamp_column_update
before update on public.columns
for each row execute function private.stamp_column_update();

-- A row update, its revision, and pruning are committed as a single transaction.
create or replace function private.record_column_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.column_revisions (column_id, data, saved_by, saved_at)
  values (
    new.id,
    coalesce(new.draft_data, new.data),
    coalesce((select auth.uid()), new.updated_by, new.created_by),
    clock_timestamp()
  );

  delete from public.column_revisions
  where column_id = new.id and id in (
    select id from public.column_revisions
    where column_id = new.id
    order by saved_at desc, id desc
    offset 30
  );
  return new;
end;
$$;

-- Published snapshots remain available to readers. In-progress edits and staff
-- identifiers must not be readable through the public Data API.
revoke select on public.columns from anon, authenticated;
revoke insert, update, delete on public.columns, public.column_revisions from authenticated;
drop policy column_images_admin_write on storage.objects;
grant select (id, slug, status, title, category_slug, treatment_slugs, concerns,
              data, meta_title, meta_description, keywords, og_image,
              published_at, updated_at, reviewed_at)
  on public.columns to anon, authenticated;

-- Scoped RPCs let authorized staff read the draft field without granting all
-- authenticated accounts column access to unpublished snapshots.
create function public.admin_column_draft(column_uuid uuid, row_version timestamptz)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('data', draft_data) from public.columns
  where id = column_uuid and updated_at = row_version and (select private.is_admin());
$$;
revoke all on function public.admin_column_draft(uuid, timestamptz) from public;
grant execute on function public.admin_column_draft(uuid, timestamptz) to authenticated;

commit;
