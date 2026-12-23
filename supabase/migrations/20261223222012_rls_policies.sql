-- MISONPRO: privileges and row level security.
-- Supabase grants every new table and function to the API roles by default,
-- so start from zero and grant only what the app needs.

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.properties_near(double precision, double precision, double precision),
  public.services_near(double precision, double precision, double precision),
  public.region_listing_counts(),
  public.set_account_type(public.user_role),
  public.set_request_status(uuid, public.request_status),
  public.start_conversation(uuid, uuid, uuid, uuid),
  public.mark_conversation_read(uuid),
  public.admin_list_users(text, integer, integer),
  public.admin_set_user_role(uuid, public.user_role),
  public.admin_update_provider(uuid, boolean, boolean),
  public.admin_set_listing_suspended(uuid, uuid, boolean)
  from public, anon, authenticated;

alter table public.regions enable row level security;
alter table public.service_categories enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_details enable row level security;
alter table public.providers enable row level security;
alter table public.properties enable row level security;
alter table public.services enable row level security;
alter table public.media enable row level security;
alter table public.provider_documents enable row level security;
alter table public.favorites enable row level security;
alter table public.requests enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.reviews enable row level security;

-- Functions ------------------------------------------------------------------
grant execute on function
  private.is_admin(), private.has_role(public.user_role), private.can_view_profile(uuid),
  private.distance_km(double precision, double precision, double precision, double precision)
  to anon, authenticated;
grant execute on function
  private.owns_provider(uuid, public.provider_kind), private.is_participant(uuid)
  to authenticated;
grant execute on function
  public.properties_near(double precision, double precision, double precision),
  public.services_near(double precision, double precision, double precision),
  public.region_listing_counts()
  to anon, authenticated;
grant execute on function
  public.set_account_type(public.user_role),
  public.set_request_status(uuid, public.request_status),
  public.start_conversation(uuid, uuid, uuid, uuid),
  public.mark_conversation_read(uuid),
  public.admin_list_users(text, integer, integer),
  public.admin_set_user_role(uuid, public.user_role),
  public.admin_update_provider(uuid, boolean, boolean),
  public.admin_set_listing_suspended(uuid, uuid, boolean)
  to authenticated;

-- Reference data: public, read-only ------------------------------------------
grant select on public.regions, public.service_categories to anon, authenticated;
create policy "Anyone reads regions" on public.regions for select using (true);
create policy "Anyone reads categories" on public.service_categories for select using (true);

-- Profiles -------------------------------------------------------------------
-- The role column is left out for anon. Users never update it directly.
grant select (id, full_name, avatar_path, created_at) on public.profiles to anon;
grant select on public.profiles to authenticated;
grant update (full_name, avatar_path) on public.profiles to authenticated;
create policy "Profiles with public activity are visible" on public.profiles for select
  using (id = (select auth.uid()) or (select private.is_admin()) or private.can_view_profile(id));
create policy "Users edit their profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.profile_details to authenticated;
grant update (phone, locale, region_id, address, lat, lng) on public.profile_details to authenticated;
create policy "Users read their details" on public.profile_details for select to authenticated
  using (profile_id = (select auth.uid()) or (select private.is_admin()));
create policy "Users edit their details" on public.profile_details for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

-- Providers and agencies -----------------------------------------------------
-- is_verified, is_suspended and ratings are absent from the write grants on purpose.
grant select on public.providers to anon, authenticated;
grant insert (kind, name, description, phone, whatsapp, email, logo_path, region_id, address, lat, lng)
  on public.providers to authenticated;
grant update (name, description, phone, whatsapp, email, logo_path, region_id, address, lat, lng)
  on public.providers to authenticated;
grant delete on public.providers to authenticated;
create policy "Active providers are public" on public.providers for select
  using (not is_suspended or owner_id = (select auth.uid()) or (select private.is_admin()));
create policy "Provider accounts create their business" on public.providers for insert to authenticated
  with check (owner_id = (select auth.uid()) and (
    (kind = 'service_provider' and (select private.has_role('provider')))
    or (kind = 'agency' and (select private.has_role('agency')))
    or (select private.is_admin())));
create policy "Owners edit their business" on public.providers for update to authenticated
  using (owner_id = (select auth.uid()) and not is_suspended)
  with check (owner_id = (select auth.uid()) and not is_suspended);
create policy "Owners delete their business" on public.providers for delete to authenticated
  using (owner_id = (select auth.uid()) and not is_suspended);

-- Properties -----------------------------------------------------------------
grant select on public.properties to anon, authenticated;
grant insert (provider_id, purpose, type, title, description, price, currency, rent_period, bedrooms,
  bathrooms, area_m2, furnished, amenities, region_id, neighborhood, address, lat, lng, contact_phone, status)
  on public.properties to authenticated;
grant update (provider_id, purpose, type, title, description, price, currency, rent_period, bedrooms,
  bathrooms, area_m2, furnished, amenities, region_id, neighborhood, address, lat, lng, contact_phone, status)
  on public.properties to authenticated;
grant delete on public.properties to authenticated;
create policy "Published properties are public" on public.properties for select
  using (status = 'published' or owner_id = (select auth.uid()) or (select private.is_admin()));
create policy "Users add their properties" on public.properties for insert to authenticated
  with check (owner_id = (select auth.uid())
    and (provider_id is null or private.owns_provider(provider_id, 'agency')));
create policy "Owners edit their properties" on public.properties for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid())
    and (provider_id is null or private.owns_provider(provider_id, 'agency')));
create policy "Owners delete their properties" on public.properties for delete to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_admin()));

-- Services -------------------------------------------------------------------
grant select on public.services to anon, authenticated;
grant insert (provider_id, category_id, title, description, price_type, price, currency, region_id,
  address, lat, lng, status) on public.services to authenticated;
grant update (category_id, title, description, price_type, price, currency, region_id,
  address, lat, lng, status) on public.services to authenticated;
grant delete on public.services to authenticated;
create policy "Published services are public" on public.services for select
  using (status = 'published'
    or exists (select 1 from public.providers p where p.id = provider_id and p.owner_id = (select auth.uid()))
    or (select private.is_admin()));
create policy "Providers add their services" on public.services for insert to authenticated
  with check (private.owns_provider(provider_id, 'service_provider'));
create policy "Providers edit their services" on public.services for update to authenticated
  using (private.owns_provider(provider_id, 'service_provider'))
  with check (private.owns_provider(provider_id, 'service_provider'));
create policy "Providers delete their services" on public.services for delete to authenticated
  using (private.owns_provider(provider_id, 'service_provider') or (select private.is_admin()));

-- Media ----------------------------------------------------------------------
-- The subqueries run under the caller's RLS, so images follow the visibility of their listing.
grant select on public.media to anon, authenticated;
grant insert (property_id, service_id, storage_path, mime_type, size_bytes, position) on public.media to authenticated;
grant update (position) on public.media to authenticated;
grant delete on public.media to authenticated;
create policy "Images follow their listing" on public.media for select
  using (exists (select 1 from public.properties p where p.id = property_id)
    or exists (select 1 from public.services s where s.id = service_id));
create policy "Owners add images" on public.media for insert to authenticated
  with check (owner_id = (select auth.uid())
    and split_part(storage_path, '/', 1) = (select auth.uid())::text
    and (exists (select 1 from public.properties p
                 where p.id = property_id and p.owner_id = (select auth.uid()))
      or exists (select 1 from public.services s
                 where s.id = service_id and private.owns_provider(s.provider_id, 'service_provider'))));
create policy "Owners reorder images" on public.media for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners delete images" on public.media for delete to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_admin()));

-- Verification documents: owner and admins only ------------------------------
grant select, delete on public.provider_documents to authenticated;
grant insert (provider_id, storage_path, file_name, mime_type, size_bytes) on public.provider_documents to authenticated;
create policy "Owners and admins read documents" on public.provider_documents for select to authenticated
  using ((select private.is_admin())
    or exists (select 1 from public.providers p where p.id = provider_id and p.owner_id = (select auth.uid())));
create policy "Owners add documents" on public.provider_documents for insert to authenticated
  with check (split_part(storage_path, '/', 1) = (select auth.uid())::text
    and exists (select 1 from public.providers p where p.id = provider_id and p.owner_id = (select auth.uid())));
create policy "Owners delete documents" on public.provider_documents for delete to authenticated
  using (exists (select 1 from public.providers p where p.id = provider_id and p.owner_id = (select auth.uid())));

-- Favorites ------------------------------------------------------------------
grant select, delete on public.favorites to authenticated;
grant insert (property_id, service_id) on public.favorites to authenticated;
create policy "Users read their favorites" on public.favorites for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users add favorites" on public.favorites for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users remove favorites" on public.favorites for delete to authenticated
  using (user_id = (select auth.uid()));

-- Requests: status changes go through set_request_status() -------------------
grant select on public.requests to authenticated;
grant insert (property_id, service_id, kind, message, contact_phone, preferred_at, address, lat, lng)
  on public.requests to authenticated;
create policy "Both parties read a request" on public.requests for select to authenticated
  using ((select auth.uid()) in (requester_id, recipient_id) or (select private.is_admin()));
create policy "Users send requests" on public.requests for insert to authenticated
  with check (requester_id = (select auth.uid()));

-- Messages: private to the two participants, admins included -----------------
grant select on public.conversations to authenticated;
create policy "Participants read conversations" on public.conversations for select to authenticated
  using ((select auth.uid()) in (initiator_id, recipient_id));

grant select on public.messages to authenticated;
grant insert (conversation_id, body) on public.messages to authenticated;
create policy "Participants read messages" on public.messages for select to authenticated
  using (private.is_participant(conversation_id));
create policy "Participants send messages" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.is_participant(conversation_id));

-- Reviews --------------------------------------------------------------------
grant select on public.reviews to anon, authenticated;
grant insert (request_id, rating, comment) on public.reviews to authenticated;
grant update (rating, comment) on public.reviews to authenticated;
grant delete on public.reviews to authenticated;
create policy "Reviews are public" on public.reviews for select using (true);
create policy "Customers review completed requests" on public.reviews for insert to authenticated
  with check (author_id = (select auth.uid()));
create policy "Authors edit their reviews" on public.reviews for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "Authors and admins delete reviews" on public.reviews for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.is_admin()));

-- Live updates for the inbox and request list (RLS applies to every event).
alter publication supabase_realtime add table public.messages, public.requests;
