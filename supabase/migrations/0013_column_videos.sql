begin;

-- Apply after 0012_geo_radar_measure.sql. Storage bucket for column hero
-- videos (doctor's-answer clips), uploaded directly from the admin editor's
-- browser session so large files bypass the server action body limit.
insert into storage.buckets (id, name, public, file_size_limit)
values ('column-videos', 'column-videos', true, 200 * 1024 * 1024)
on conflict (id) do update set public = true, file_size_limit = 200 * 1024 * 1024;

create policy column_videos_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'column-videos');

create policy column_videos_admin_write on storage.objects for all to authenticated
  using (bucket_id = 'column-videos' and (select private.is_admin()))
  with check (bucket_id = 'column-videos' and (select private.is_admin()));

commit;
