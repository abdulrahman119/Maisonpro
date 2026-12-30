-- Admin dashboard: an audit log that the database writes itself, and live statistics for admins only.
-- Clients cannot write to the log. Only admins can read it.

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (char_length(action) <= 80),
  target_table text not null check (char_length(target_table) <= 40),
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;
create policy "Admins read the audit log" on public.admin_audit_log for select to authenticated
  using (private.is_admin());

-- Writes come only from triggers below, which run as the table owner.
create function private.write_audit(p_action text, p_table text, p_id uuid, p_details jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit_log (actor_id, action, target_table, target_id, details)
  values ((select auth.uid()), p_action, p_table, p_id, coalesce(p_details, '{}'::jsonb));
$$;

create function private.audit_listing() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      perform private.write_audit('listing_status', tg_table_name, new.id,
        jsonb_build_object('from', old.status, 'to', new.status, 'title', left(new.title, 120)));
    end if;
    if new.featured_until is distinct from old.featured_until then
      perform private.write_audit('listing_featured', tg_table_name, new.id,
        jsonb_build_object('until', new.featured_until, 'title', left(new.title, 120)));
    end if;
  end if;
  return null;
end;
$$;

create trigger audit_property after update on public.properties
  for each row execute function private.audit_listing();
create trigger audit_service after update on public.services
  for each row execute function private.audit_listing();

create function private.audit_profile_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role then
    perform private.write_audit('user_role', 'profiles', new.id,
      jsonb_build_object('from', old.role, 'to', new.role));
  end if;
  return null;
end;
$$;

create trigger audit_profile_role after update of role on public.profiles
  for each row execute function private.audit_profile_role();

create function private.audit_provider() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_verified is distinct from old.is_verified then
    perform private.write_audit('provider_verified', 'providers', new.id,
      jsonb_build_object('verified', new.is_verified, 'name', left(new.name, 120)));
  end if;
  if new.is_suspended is distinct from old.is_suspended then
    perform private.write_audit('provider_suspended', 'providers', new.id,
      jsonb_build_object('suspended', new.is_suspended, 'name', left(new.name, 120)));
  end if;
  return null;
end;
$$;

create trigger audit_provider after update of is_verified, is_suspended on public.providers
  for each row execute function private.audit_provider();

create function private.audit_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    perform private.write_audit('report_status', 'reports', new.id,
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return null;
end;
$$;

create trigger audit_report after update of status on public.reports
  for each row execute function private.audit_report();

-- Statistics ----------------------------------------------------------------------
-- One call returns everything the dashboard shows. Admins only.
create function public.admin_dashboard_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'properties', jsonb_build_object(
      'published', (select count(*) from public.properties where status = 'published'),
      'sale', (select count(*) from public.properties where status = 'published' and purpose = 'sale'),
      'rent', (select count(*) from public.properties where status = 'published' and purpose = 'rent'),
      'pending', (select count(*) from public.properties where status = 'pending_review'),
      'suspended', (select count(*) from public.properties where status = 'suspended'),
      'featured', (select count(*) from public.properties where featured_until > now())),
    'services', jsonb_build_object(
      'published', (select count(*) from public.services where status = 'published'),
      'pending', (select count(*) from public.services where status = 'pending_review'),
      'suspended', (select count(*) from public.services where status = 'suspended'),
      'featured', (select count(*) from public.services where featured_until > now())),
    'providers', jsonb_build_object(
      'total', (select count(*) from public.providers),
      'verified', (select count(*) from public.providers where is_verified),
      'suspended', (select count(*) from public.providers where is_suspended)),
    'users', jsonb_build_object(
      'total', (select count(*) from public.profiles),
      'new30', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
      'customers', (select count(*) from public.profiles where role = 'customer'),
      'providers', (select count(*) from public.profiles where role = 'provider'),
      'agencies', (select count(*) from public.profiles where role = 'agency'),
      'admins', (select count(*) from public.profiles where role = 'admin')),
    'requests', jsonb_build_object(
      'total', (select count(*) from public.requests),
      'pending', (select count(*) from public.requests where status = 'pending'),
      'accepted', (select count(*) from public.requests where status = 'accepted'),
      'completed', (select count(*) from public.requests where status = 'completed'),
      'declined', (select count(*) from public.requests where status = 'declined'),
      'cancelled', (select count(*) from public.requests where status = 'cancelled')),
    'reviews', jsonb_build_object(
      'total', (select count(*) from public.reviews),
      'average', (select round(avg(rating)::numeric, 2) from public.reviews)),
    'reports', jsonb_build_object(
      'open', (select count(*) from public.reports where status = 'open'),
      'resolved', (select count(*) from public.reports where status = 'resolved')),
    'daily', (
      select coalesce(jsonb_agg(d order by d.day), '[]'::jsonb) from (
        select gs::date as day,
          (select count(*) from public.requests r where r.created_at::date = gs::date) as requests,
          (select count(*) from public.profiles p where p.created_at::date = gs::date) as users,
          (select count(*) from public.properties x where x.published_at::date = gs::date) as listings
        from generate_series(current_date - 29, current_date, interval '1 day') gs
      ) d)
  ) into result;
  return result;
end;
$$;

revoke execute on function public.admin_dashboard_stats() from public, anon;
grant execute on function public.admin_dashboard_stats() to authenticated;
