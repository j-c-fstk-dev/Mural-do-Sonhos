-- Optional cloud copy of the mural and its photos. The app keeps everything
-- on the device; when the person chooses, the mural goes with the plan copy
-- (mural_private.cloud_copies) and each photo goes to a private bucket, in a
-- folder named after the account: mural-photos/<user id>/<photo id>.
-- Sending photos needs active access; reading and deleting your own photos
-- do not, so a person can always get back or remove what is theirs.
begin;

-- The copy with the mural is larger than the plan alone.
alter table mural_private.cloud_copies
  drop constraint if exists cloud_copies_data_check;
alter table mural_private.cloud_copies
  add constraint cloud_copies_data_check
  check (octet_length(data::text) <= 5 * 1024 * 1024);

-- Whether the person can save to the cloud now.
create or replace function public.mural_can_save()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from mural_private.manual_access
    where user_id = auth.uid() and valid_until > now()
  )
$$;
revoke all on function public.mural_can_save() from public, anon;
grant execute on function public.mural_can_save() to authenticated;

-- Private bucket: photos are only reached by their owner, through the API.
-- The app sends photos of up to 1600 px, already compressed.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mural-photos',
  'mural-photos',
  false,
  3 * 1024 * 1024,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "mural photos: owner reads" on storage.objects;
create policy "mural photos: owner reads"
on storage.objects for select to authenticated
using (
  bucket_id = 'mural-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "mural photos: owner with access sends" on storage.objects;
create policy "mural photos: owner with access sends"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'mural-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and array_length(storage.foldername(name), 1) = 1
  and (select public.mural_can_save())
);

drop policy if exists "mural photos: owner with access replaces" on storage.objects;
create policy "mural photos: owner with access replaces"
on storage.objects for update to authenticated
using (
  bucket_id = 'mural-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
)
with check (
  bucket_id = 'mural-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and array_length(storage.foldername(name), 1) = 1
  and (select public.mural_can_save())
);

drop policy if exists "mural photos: owner deletes" on storage.objects;
create policy "mural photos: owner deletes"
on storage.objects for delete to authenticated
using (
  bucket_id = 'mural-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

commit;
