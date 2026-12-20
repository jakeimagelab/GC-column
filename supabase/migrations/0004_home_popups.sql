begin;

alter table public.popups
  add column alt_text text not null default '',
  add column open_in_new_tab boolean not null default false;

update public.popups set alt_text = title where btrim(title) <> '';
with ranked as (
  select id, (row_number() over (order by sort_order, id) - 1)::integer as slot
  from public.popups
)
update public.popups as popup set sort_order = ranked.slot
from ranked where popup.id = ranked.id and popup.sort_order <> ranked.slot;

create index popups_sort_order_idx on public.popups (sort_order, id);

-- Writes are authorized by the application server. Anonymous reads retain their
-- existing enabled and date-window RLS policy.
revoke select, insert, update, delete on public.popups from anon, authenticated;
grant select (id, image_pc, image_mobile, alt_text, link_url, open_in_new_tab, starts_at, ends_at, enabled, sort_order)
  on public.popups to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('popup-images', 'popup-images', true, 4194304, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create function public.manage_home_popup(
  operation text, popup_id uuid, expected_version timestamptz, changes jsonb
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  item public.popups;
  neighbor public.popups;
  requested_enabled boolean;
  image text;
  alt text;
  start_time timestamptz;
  end_time timestamptz;
begin
  if operation not in ('save', 'toggle', 'up', 'down', 'delete') or operation is null then return 'invalid'; end if;

  -- Every mutation shares the lock so concurrent saves cannot overbook or race a move.
  perform pg_advisory_xact_lock(hashtext('glory_home_popups'));
  if expected_version is not null then
    select * into item from public.popups where id = popup_id and updated_at = expected_version;
    if not found then return 'conflict'; end if;
  elsif operation <> 'save' then
    return 'invalid';
  end if;

  if operation = 'delete' then
    delete from public.popups where id = popup_id;
    return 'deleted';
  end if;

  if operation in ('up', 'down') then
    if operation = 'up' then
      select * into neighbor from public.popups where sort_order < item.sort_order order by sort_order desc limit 1;
    else
      select * into neighbor from public.popups where sort_order > item.sort_order order by sort_order limit 1;
    end if;
    if not found then return 'unchanged'; end if;
    update public.popups
    set sort_order = case when id = item.id then neighbor.sort_order else item.sort_order end,
        updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
    where id in (item.id, neighbor.id);
    return 'moved';
  end if;

  requested_enabled := coalesce((changes->>'enabled')::boolean, false);
  if requested_enabled and not coalesce(item.enabled, false)
    and (select count(*) from public.popups where enabled) >= 5 then
    return 'limit';
  end if;

  image := coalesce(changes->>'image_pc', item.image_pc);
  alt := coalesce(changes->>'alt_text', item.alt_text);
  if (requested_enabled or operation = 'save')
    and (nullif(btrim(image), '') is null or nullif(btrim(alt), '') is null) then
    return 'required_image';
  end if;

  if operation = 'toggle' then
    update public.popups set enabled = requested_enabled,
      updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond') where id = popup_id;
    return 'saved';
  end if;

  start_time := (changes->>'starts_at')::timestamptz;
  end_time := (changes->>'ends_at')::timestamptz;
  if nullif(btrim(changes->>'title'), '') is null or end_time <= start_time then return 'invalid'; end if;

  if expected_version is null then
    insert into public.popups (
      id, title, image_pc, image_mobile, alt_text, link_url, open_in_new_tab,
      starts_at, ends_at, enabled, sort_order
    ) values (
      popup_id, changes->>'title', image, changes->>'image_mobile', alt, changes->>'link_url',
      coalesce((changes->>'open_in_new_tab')::boolean, false), start_time, end_time, requested_enabled,
      (select coalesce(max(sort_order), -1) + 1 from public.popups)
    );
  else
    update public.popups set
      title = changes->>'title',
      image_pc = image,
      image_mobile = case when changes ? 'image_mobile' then changes->>'image_mobile' else item.image_mobile end,
      alt_text = alt,
      link_url = changes->>'link_url',
      open_in_new_tab = coalesce((changes->>'open_in_new_tab')::boolean, false),
      starts_at = start_time,
      ends_at = end_time,
      enabled = requested_enabled,
      updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
    where id = popup_id;
  end if;
  return 'saved';
end;
$$;

revoke all on function public.manage_home_popup(text, uuid, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.manage_home_popup(text, uuid, timestamptz, jsonb) to service_role;

commit;
