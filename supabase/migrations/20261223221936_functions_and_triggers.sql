-- MISONPRO: helper functions, business rules and the RPC functions the app calls.

-- Policy helpers -------------------------------------------------------------
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

create function private.has_role(p_role public.user_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = p_role);
$$;

-- True when the caller owns this active (not suspended) business profile.
create function private.owns_provider(p_provider_id uuid, p_kind public.provider_kind) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.providers
    where id = p_provider_id and owner_id = (select auth.uid()) and kind = p_kind and not is_suspended);
$$;

create function private.is_participant(p_conversation_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations
    where id = p_conversation_id and (select auth.uid()) in (initiator_id, recipient_id));
$$;

-- A profile is visible once its owner has public activity, or shares a request or chat with the caller.
create function private.can_view_profile(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.properties where owner_id = p_id and status = 'published')
    or exists (select 1 from public.providers where owner_id = p_id and not is_suspended)
    or exists (select 1 from public.reviews where author_id = p_id)
    or exists (select 1 from public.requests
               where (requester_id = p_id and recipient_id = (select auth.uid()))
                  or (recipient_id = p_id and requester_id = (select auth.uid())))
    or exists (select 1 from public.conversations
               where (initiator_id = p_id and recipient_id = (select auth.uid()))
                  or (recipient_id = p_id and initiator_id = (select auth.uid())));
$$;

create function private.distance_km(
  lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision
) returns double precision
language sql immutable parallel safe set search_path = '' as $$
  select 12742 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))));
$$;

-- Generic triggers -----------------------------------------------------------
create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at before update on public.profiles for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.profile_details for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.providers for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.properties for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.services for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.requests for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.reviews for each row execute function private.set_updated_at();

-- New account: create its profile. "admin" can never be requested through sign-up metadata.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    left(coalesce(meta ->> 'full_name', meta ->> 'name', ''), 120),
    case when meta ->> 'account_type' in ('customer', 'provider', 'agency')
      then (meta ->> 'account_type')::public.user_role else 'customer' end);
  insert into public.profile_details (profile_id, phone, locale)
  values (
    new.id,
    case when meta ->> 'phone' ~ '^\+?[0-9 ()-]{6,20}$' then meta ->> 'phone' end,
    case when meta ->> 'locale' in ('ar', 'fr', 'en') then meta ->> 'locale' else 'ar' end);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Listings: stamp the first publication; only admins may suspend or lift a suspension.
create function private.guard_listing_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_admin() then
    if tg_op = 'INSERT' and new.status = 'suspended' then
      raise exception 'listing_suspended' using errcode = '42501';
    elsif tg_op = 'UPDATE' and new.status is distinct from old.status
      and 'suspended' in (new.status, old.status) then
      raise exception 'listing_suspended' using errcode = '42501';
    end if;
  end if;
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger guard_listing_status before insert or update on public.properties
  for each row execute function private.guard_listing_status();
create trigger guard_listing_status before insert or update on public.services
  for each row execute function private.guard_listing_status();

create function private.limit_media() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.media
      where property_id = new.property_id or service_id = new.service_id) >= 20 then
    raise exception 'too_many_images' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger limit_media before insert on public.media
  for each row execute function private.limit_media();

-- Requests: the recipient always comes from the listing, never from the client.
create function private.prepare_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_purpose public.listing_purpose;
begin
  if num_nonnulls(new.property_id, new.service_id) <> 1 then
    raise exception 'request_needs_one_listing' using errcode = '23514';
  end if;
  if new.property_id is not null then
    select owner_id, title, purpose into new.recipient_id, new.subject, v_purpose
      from public.properties where id = new.property_id and status = 'published';
    if (v_purpose = 'sale' and new.kind not in ('viewing', 'purchase'))
      or (v_purpose = 'rent' and new.kind not in ('viewing', 'rental')) then
      raise exception 'request_kind_mismatch' using errcode = '23514';
    end if;
  else
    select p.owner_id, s.title into new.recipient_id, new.subject
      from public.services s join public.providers p on p.id = s.provider_id
      where s.id = new.service_id and s.status = 'published';
    if new.kind <> 'service' then
      raise exception 'request_kind_mismatch' using errcode = '23514';
    end if;
  end if;
  if new.recipient_id is null then
    raise exception 'listing_unavailable' using errcode = 'P0001';
  end if;
  if new.recipient_id = new.requester_id then
    raise exception 'own_listing' using errcode = 'P0001';
  end if;
  new.status := 'pending';
  return new;
end;
$$;

create trigger prepare_request before insert on public.requests
  for each row execute function private.prepare_request();

create function private.touch_conversation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations
    set last_message = left(new.body, 160), last_message_at = new.created_at
    where id = new.conversation_id;
  return null;
end;
$$;

create trigger touch_conversation after insert on public.messages
  for each row execute function private.touch_conversation();

-- Reviews: only the requester of a completed request may write one.
create function private.prepare_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = new.request_id;
  if r.id is null or r.requester_id <> new.author_id or r.status <> 'completed' then
    raise exception 'review_not_allowed' using errcode = '42501';
  end if;
  new.property_id := r.property_id;
  new.service_id := r.service_id;
  new.provider_id := coalesce(
    (select provider_id from public.properties where id = r.property_id),
    (select provider_id from public.services where id = r.service_id));
  return new;
end;
$$;

create trigger prepare_review before insert on public.reviews
  for each row execute function private.prepare_review();

create function private.refresh_ratings() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.reviews;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  update public.properties t
    set rating_avg = coalesce(s.a, 0), rating_count = s.c
    from (select avg(rating) a, count(*) c from public.reviews where property_id = r.property_id) s
    where t.id = r.property_id;
  update public.services t
    set rating_avg = coalesce(s.a, 0), rating_count = s.c
    from (select avg(rating) a, count(*) c from public.reviews where service_id = r.service_id) s
    where t.id = r.service_id;
  update public.providers t
    set rating_avg = coalesce(s.a, 0), rating_count = s.c
    from (select avg(rating) a, count(*) c from public.reviews where provider_id = r.provider_id) s
    where t.id = r.provider_id;
  return null;
end;
$$;

create trigger refresh_ratings after insert or update of rating or delete on public.reviews
  for each row execute function private.refresh_ratings();

-- RPC: search ----------------------------------------------------------------
-- These run with the caller's rights, so RLS still filters the rows.
create function public.properties_near(p_lat double precision, p_lng double precision, p_radius_km double precision)
returns setof public.properties
language sql stable set search_path = '' as $$
  select p.* from public.properties p
  where p.lat between p_lat - p_radius_km / 110.0 and p_lat + p_radius_km / 110.0
    and private.distance_km(p_lat, p_lng, p.lat, p.lng) <= p_radius_km
  order by private.distance_km(p_lat, p_lng, p.lat, p.lng);
$$;

create function public.services_near(p_lat double precision, p_lng double precision, p_radius_km double precision)
returns setof public.services
language sql stable set search_path = '' as $$
  select s.* from public.services s
  where s.lat between p_lat - p_radius_km / 110.0 and p_lat + p_radius_km / 110.0
    and private.distance_km(p_lat, p_lng, s.lat, s.lng) <= p_radius_km
  order by private.distance_km(p_lat, p_lng, s.lat, s.lng);
$$;

create function public.region_listing_counts()
returns table (region_id text, property_count bigint, service_count bigint)
language sql stable set search_path = '' as $$
  select r.id,
    (select count(*) from public.properties p where p.region_id = r.id and p.status = 'published'),
    (select count(*) from public.services s where s.region_id = r.id and s.status = 'published')
  from public.regions r order by r.sort_order;
$$;

-- RPC: accounts --------------------------------------------------------------
create function public.set_account_type(p_type public.user_role) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_type = 'admin' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.profiles set role = p_type where id = auth.uid() and role <> 'admin';
end;
$$;

-- RPC: requests and messages -------------------------------------------------
create function public.set_request_status(p_request_id uuid, p_status public.request_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = p_request_id for update;
  if r.id is null or auth.uid() is null or auth.uid() not in (r.requester_id, r.recipient_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not (
    (auth.uid() = r.recipient_id and r.status = 'pending' and p_status in ('accepted', 'declined'))
    or (r.status = 'accepted' and p_status = 'completed')
    or (auth.uid() = r.requester_id and r.status in ('pending', 'accepted') and p_status = 'cancelled')
  ) then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  update public.requests set status = p_status where id = p_request_id;
end;
$$;

-- Opens (or returns) the chat about a listing, a provider, or an existing request.
create function public.start_conversation(
  p_property_id uuid default null, p_service_id uuid default null,
  p_provider_id uuid default null, p_request_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_initiator uuid := auth.uid();
  v_recipient uuid;
  v_subject text;
  v_id uuid;
begin
  if v_initiator is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if num_nonnulls(p_property_id, p_service_id, p_provider_id, p_request_id) <> 1 then
    raise exception 'conversation_needs_one_target' using errcode = '23514';
  end if;

  if p_request_id is not null then
    select requester_id, recipient_id, property_id, service_id, subject
      into v_initiator, v_recipient, p_property_id, p_service_id, v_subject
      from public.requests
      where id = p_request_id and auth.uid() in (requester_id, recipient_id);
    if num_nonnulls(p_property_id, p_service_id) = 0 then
      v_recipient := null;
    end if;
  elsif p_property_id is not null then
    select owner_id, title into v_recipient, v_subject
      from public.properties where id = p_property_id and status = 'published';
  elsif p_service_id is not null then
    select p.owner_id, s.title into v_recipient, v_subject
      from public.services s join public.providers p on p.id = s.provider_id
      where s.id = p_service_id and s.status = 'published';
  else
    select owner_id, name into v_recipient, v_subject
      from public.providers where id = p_provider_id and not is_suspended;
  end if;

  if v_recipient is null then
    raise exception 'listing_unavailable' using errcode = 'P0001';
  end if;
  if v_recipient = v_initiator then
    raise exception 'own_listing' using errcode = 'P0001';
  end if;

  insert into public.conversations (initiator_id, recipient_id, property_id, service_id, provider_id, subject)
    values (v_initiator, v_recipient, p_property_id, p_service_id, p_provider_id, v_subject)
    on conflict do nothing
    returning id into v_id;
  if v_id is null then
    select id into v_id from public.conversations
      where initiator_id = v_initiator
        and property_id is not distinct from p_property_id
        and service_id is not distinct from p_service_id
        and provider_id is not distinct from p_provider_id
      limit 1;
  end if;
  return v_id;
end;
$$;

create function public.mark_conversation_read(p_conversation_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.messages set read_at = now()
    where conversation_id = p_conversation_id and read_at is null
      and sender_id <> (select auth.uid()) and private.is_participant(p_conversation_id);
$$;

-- RPC: administration --------------------------------------------------------
create function public.admin_list_users(p_search text default '', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, email text, full_name text, role public.user_role, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select p.id, u.email::text, p.full_name, p.role, p.created_at
    from public.profiles p join auth.users u on u.id = p.id
    where p_search = '' or strpos(lower(p.full_name || ' ' || coalesce(u.email, '')), lower(p_search)) > 0
    order by p.created_at desc
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end;
$$;

create function public.admin_set_user_role(p_user_id uuid, p_role public.user_role) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Admins cannot change their own role, so the platform always keeps at least one.
  if not private.is_admin() or p_user_id = auth.uid() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
end;
$$;

create function public.admin_update_provider(p_provider_id uuid, p_verified boolean, p_suspended boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_was_suspended boolean;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select is_suspended into v_was_suspended from public.providers where id = p_provider_id for update;
  update public.providers set is_verified = p_verified and not p_suspended, is_suspended = p_suspended
    where id = p_provider_id;
  -- Suspending a business hides its listings; lifting it returns them to the owner as drafts.
  if p_suspended then
    update public.properties set status = 'suspended' where provider_id = p_provider_id and status = 'published';
    update public.services set status = 'suspended' where provider_id = p_provider_id and status = 'published';
  elsif v_was_suspended then
    update public.properties set status = 'draft' where provider_id = p_provider_id and status = 'suspended';
    update public.services set status = 'draft' where provider_id = p_provider_id and status = 'suspended';
  end if;
end;
$$;

create function public.admin_set_listing_suspended(p_property_id uuid, p_service_id uuid, p_suspended boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_status public.listing_status := case when p_suspended then 'suspended' else 'published' end;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.properties set status = v_status
    where id = p_property_id and (p_suspended or status = 'suspended');
  update public.services set status = v_status
    where id = p_service_id and (p_suspended or status = 'suspended');
end;
$$;
