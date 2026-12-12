begin;

alter table public.popups
  add column position jsonb not null default '{}'::jsonb
  check (jsonb_typeof(position) = 'object');

grant select (position) on public.popups to anon, authenticated;

create function public.set_home_popup_layout(layout jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  item_count integer;
  matching_count integer;
begin
  if jsonb_typeof(layout) is distinct from 'array' then return 'invalid'; end if;
  item_count := jsonb_array_length(layout);
  if item_count not between 1 and 5 then return 'invalid'; end if;

  perform pg_advisory_xact_lock(hashtext('glory_home_popups'));
  select count(distinct popup.id) into matching_count
  from jsonb_to_recordset(layout) as entry(id uuid, version timestamptz, position jsonb)
  join public.popups as popup on popup.id = entry.id and popup.updated_at = entry.version
  where jsonb_typeof(entry.position) = 'object';
  if matching_count <> item_count then return 'conflict'; end if;

  -- Reuse the selected rows' sort slots so scheduled and disabled rows keep their order.
  with requested as (
    select (entry.value->>'id')::uuid as id, entry.value->'position' as position, entry.ordinality as slot
    from jsonb_array_elements(layout) with ordinality as entry(value, ordinality)
  ), slots as (
    select popup.sort_order, row_number() over (order by popup.sort_order, popup.id) as slot
    from public.popups as popup join requested on requested.id = popup.id
  )
  update public.popups as popup
  set sort_order = slots.sort_order, position = requested.position,
      updated_at = greatest(clock_timestamp(), popup.updated_at + interval '1 microsecond')
  from requested join slots using (slot)
  where popup.id = requested.id
    and (popup.sort_order <> slots.sort_order or popup.position is distinct from requested.position);

  return 'saved';
end;
$$;

revoke all on function public.set_home_popup_layout(jsonb) from public, anon, authenticated;
grant execute on function public.set_home_popup_layout(jsonb) to service_role;

commit;
