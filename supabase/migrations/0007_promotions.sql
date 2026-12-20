begin;

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (char_length(slug) <= 120 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> ''),
  summary text not null default '',
  category text not null default '',
  thumb_image text not null default '',
  thumb_mode text not null default 'photo' check (thumb_mode in ('photo', 'equipment')),
  thumb_bg text not null default 'white' check (thumb_bg in ('thermage', 'onda', 'ulthera', 'white')),
  thumb_size integer not null default 86 check (thumb_size between 40 and 260),
  thumb_x integer not null default 0 check (thumb_x between -250 and 250),
  thumb_y integer not null default 22 check (thumb_y between -200 and 200),
  detail_image text,
  detail_image_alt text not null default '',
  target text not null default '',
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  notice text not null default '',
  booking_url text,
  related_treatment text,
  related_column_slug text,
  starts_at timestamptz,
  ends_at timestamptz,
  enabled boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_at is null or ends_at is null or starts_at < ends_at),
  check (not enabled or btrim(thumb_image) <> '')
);

create index promotions_sort_order_idx on public.promotions (sort_order, id);
alter table public.promotions enable row level security;
revoke all on public.promotions from public, anon, authenticated;
grant select on public.promotions to anon, authenticated;
grant select, insert, update on public.promotions to service_role;

create policy promotions_active_select on public.promotions
for select to anon, authenticated using (
  enabled
  and (starts_at is null or starts_at <= now())
  and (ends_at is null or ends_at > now())
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('promotion-images', 'promotion-images', true, 4194304, array['image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create function public.manage_promotion(operation text, promotion_id uuid, expected_version timestamptz, changes jsonb)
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
      id, slug, title, summary, category, thumb_image, thumb_mode, thumb_bg, thumb_size, thumb_x, thumb_y,
      detail_image, detail_image_alt, target, items, notice, booking_url, related_treatment,
      related_column_slug, starts_at, ends_at, enabled, sort_order
    ) values (
      promotion_id, draft.slug, draft.title, draft.summary, draft.category, coalesce(draft.thumb_image, ''),
      draft.thumb_mode, draft.thumb_bg, draft.thumb_size, draft.thumb_x, draft.thumb_y, draft.detail_image,
      draft.detail_image_alt, draft.target, draft.items, draft.notice, draft.booking_url, draft.related_treatment,
      draft.related_column_slug, draft.starts_at, draft.ends_at, draft.enabled,
      (select coalesce(max(sort_order), -1) + 1 from public.promotions)
    );
  else
    update public.promotions set
      slug = draft.slug, title = draft.title, summary = draft.summary, category = draft.category,
      thumb_image = draft.thumb_image, thumb_mode = draft.thumb_mode, thumb_bg = draft.thumb_bg,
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

revoke all on function public.manage_promotion(text, uuid, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.manage_promotion(text, uuid, timestamptz, jsonb) to service_role;

commit;
