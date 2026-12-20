-- Seed the split settings from the legacy SEO row. Keep the legacy row for
-- rollback and never overwrite settings already saved by the new admin.
insert into public.site_settings (key, value)
select 'site', jsonb_strip_nulls(jsonb_build_object(
  'name', value->>'titleSuffix',
  'shareImage', value->>'defaultOgImage',
  'favicon', value->>'favicon'
))
from public.site_settings
where key = 'seo'
on conflict (key) do nothing;

insert into public.site_settings (key, value)
select 'search', coalesce((
  select jsonb_object_agg(new_key, jsonb_build_object('code', legacy.value->>old_key, 'enabled', true))
  from (values ('google', 'google'), ('naver', 'naver'), ('bing', 'bing'), ('ga4', 'gaId')) as providers(new_key, old_key)
  where nullif(legacy.value->>old_key, '') is not null
), '{}'::jsonb)
from public.site_settings as legacy
where key = 'seo'
on conflict (key) do nothing;

insert into public.site_settings (key, value)
values ('geo', '{}'::jsonb)
on conflict (key) do nothing;
