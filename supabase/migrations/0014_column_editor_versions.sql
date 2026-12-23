begin;

-- Reuse the atomic revision trigger already installed by 0002.
create or replace function private.record_column_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.data is not distinct from old.data
    and new.draft_data is not distinct from old.draft_data then
    return new;
  end if;

  insert into public.column_revisions (column_id, data, saved_by, saved_at)
  values (new.id, coalesce(new.draft_data, new.data),
    coalesce((select auth.uid()), new.updated_by, new.created_by), clock_timestamp());

  delete from public.column_revisions
  where column_id = new.id and id in (
    select id from public.column_revisions where column_id = new.id
    order by saved_at desc, id desc offset 50
  );
  return new;
end;
$$;

commit;
