begin;

alter table public.promotions
  add column thumb_overlay boolean not null default true;

create or replace function public.manage_promotion(operation text, promotion_id uuid, expected_version timestamptz, changes jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  item public.promotions;
  neighbor public.promotions;
  draft public.promotions;
begin
  if operation is null or operation not in ('save', 'toggle', 'up', 'down') then return 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtext('glory_promotions'));

  if expected_version is not null then
    select * into item from public.promotions where id = promotion_id and updated_at = expected_version;
    if not found then return 'conflict'; end if;
  elsif operation <> 'save' then
    return 'invalid';
  end if;

  if operation in ('up', 'down') then
    if operation = 'up' then
      select * into neighbor from public.promotions where (sort_order, id) < (item.sort_order, item.id)
      order by sort_order desc, id desc limit 1;
    else
      select * into neighbor from public.promotions where (sort_order, id) > (item.sort_order, item.id)
      order by sort_order, id limit 1;
    end if;
    if not found then return 'unchanged'; end if;

    with ranked as (
      select id, (row_number() over (order by sort_order, id) - 1)::integer as slot
      from public.promotions
    ), reordered as (
      select id, case
        when id = item.id then (select slot from ranked where id = neighbor.id)
        when id = neighbor.id then (select slot from ranked where id = item.id)
        else slot end as slot
      from ranked
    )
    update public.promotions as promotion set sort_order = reordered.slot,
      updated_at = greatest(clock_timestamp(), promotion.updated_at + interval '1 microsecond')
    from reordered where promotion.id = reordered.id and promotion.sort_order <> reordered.slot;
    return 'saved';
  end if;

  if operation = 'toggle' then
    if (changes->>'enabled')::boolean and btrim(item.thumb_image) = '' then return 'required_image'; end if;
    update public.promotions set enabled = (changes->>'enabled')::boolean,
      updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
    where id = promotion_id;
    return 'saved';
  end if;

  draft := jsonb_populate_record(item, changes);
  if draft.enabled and coalesce(btrim(draft.thumb_image), '') = '' then return 'required_image'; end if;

  if expected_version is null then
    insert into public.promotions (
      id, slug, title, summary, category, thumb_image, thumb_mode, thumb_overlay, thumb_bg, thumb_size, thumb_x, thumb_y,
      detail_image, detail_image_alt, target, items, notice, booking_url, related_treatment,
      related_column_slug, starts_at, ends_at, enabled, sort_order
    ) values (
      promotion_id, draft.slug, draft.title, draft.summary, draft.category, coalesce(draft.thumb_image, ''),
      draft.thumb_mode, coalesce(draft.thumb_overlay, true), draft.thumb_bg, draft.thumb_size, draft.thumb_x, draft.thumb_y, draft.detail_image,
      draft.detail_image_alt, draft.target, draft.items, draft.notice, draft.booking_url, draft.related_treatment,
      draft.related_column_slug, draft.starts_at, draft.ends_at, draft.enabled,
      (select coalesce(max(sort_order), -1) + 1 from public.promotions)
    );
  else
    update public.promotions set
      slug = draft.slug, title = draft.title, summary = draft.summary, category = draft.category,
      thumb_image = draft.thumb_image, thumb_mode = draft.thumb_mode, thumb_overlay = draft.thumb_overlay, thumb_bg = draft.thumb_bg,
      thumb_size = draft.thumb_size, thumb_x = draft.thumb_x, thumb_y = draft.thumb_y,
      detail_image = draft.detail_image, detail_image_alt = draft.detail_image_alt, target = draft.target,
      items = draft.items, notice = draft.notice, booking_url = draft.booking_url,
      related_treatment = draft.related_treatment, related_column_slug = draft.related_column_slug,
      starts_at = draft.starts_at, ends_at = draft.ends_at, enabled = draft.enabled,
      updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
    where id = promotion_id;
  end if;
  return 'saved';
exception when unique_violation then
  return 'duplicate_slug';
end;
$$;

commit;
