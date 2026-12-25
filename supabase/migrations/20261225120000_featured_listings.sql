-- MISONPRO: featured (promoted) listings, managed by admins.
-- Additive only: no existing row, column, policy or function is changed or removed.
--
-- A listing is featured while featured_until is in the future. Owners and providers
-- cannot set it: the column is not in any write grant, and the only writers are the
-- admin functions below. Payment is handled outside the app by an admin, who then
-- sets the featured period here; no payment provider is connected by this migration.

alter table public.properties add column featured_until timestamptz;
alter table public.services add column featured_until timestamptz;

create index properties_featured_idx on public.properties (featured_until desc)
  where status = 'published';
create index services_featured_idx on public.services (featured_until desc)
  where status = 'published';

create function public.admin_set_property_featured(p_property_id uuid, p_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_until is not null and p_until <= now() then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  update public.properties set featured_until = p_until where id = p_property_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

create function public.admin_set_service_featured(p_service_id uuid, p_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_until is not null and p_until <= now() then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  update public.services set featured_until = p_until where id = p_service_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.admin_set_property_featured(uuid, timestamptz) from public, anon;
revoke execute on function public.admin_set_service_featured(uuid, timestamptz) from public, anon;
grant execute on function public.admin_set_property_featured(uuid, timestamptz) to authenticated;
grant execute on function public.admin_set_service_featured(uuid, timestamptz) to authenticated;
