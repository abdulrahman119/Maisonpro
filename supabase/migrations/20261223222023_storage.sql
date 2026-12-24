-- MISONPRO: storage buckets and object policies.
-- Every object lives under "<user id>/...", and that first folder decides who may write it.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('listing-images', 'listing-images', true, 6291456, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('provider-documents', 'provider-documents', false, 10485760,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Public buckets are read through their public URL, so nobody needs a listing policy on them.
create policy "misonpro: users upload to their folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('listing-images', 'avatars', 'provider-documents')
    and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "misonpro: users and admins read files" on storage.objects for select to authenticated
  using (bucket_id in ('listing-images', 'avatars', 'provider-documents')
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin())));

create policy "misonpro: users and admins delete files" on storage.objects for delete to authenticated
  using (bucket_id in ('listing-images', 'avatars', 'provider-documents')
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin())));
