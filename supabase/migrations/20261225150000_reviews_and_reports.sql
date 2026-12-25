-- Detailed star ratings per category (like Airbnb) and user reports (البلاغات).
-- The overall rating stays in reviews.rating, so existing averages keep working.

-- Category ratings -------------------------------------------------------------
-- Keys: location, quality, value, communication, punctuality. Each is 1 to 5.
create function private.valid_category_ratings(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(v) = 'object' and not exists (
    select 1 from jsonb_each(v) e
    where e.key not in ('location', 'quality', 'value', 'communication', 'punctuality')
      or jsonb_typeof(e.value) <> 'number'
      or (e.value #>> '{}')::numeric not between 1 and 5
  );
$$;

alter table public.reviews add column category_ratings jsonb not null default '{}'::jsonb
  constraint reviews_category_ratings_valid check (private.valid_category_ratings(category_ratings));

grant insert (request_id, rating, comment, category_ratings) on public.reviews to authenticated;
grant update (rating, comment, category_ratings) on public.reviews to authenticated;

-- Reports ----------------------------------------------------------------------
create type public.report_reason as enum ('fraud', 'wrong_info', 'inappropriate', 'spam', 'other');
create type public.report_status as enum ('open', 'resolved', 'dismissed');

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  property_id uuid references public.properties (id) on delete cascade,
  service_id uuid references public.services (id) on delete cascade,
  provider_id uuid references public.providers (id) on delete cascade,
  reason public.report_reason not null,
  details text not null default '' check (char_length(details) <= 1000),
  status public.report_status not null default 'open',
  created_at timestamptz not null default now(),
  constraint reports_one_target check (num_nonnulls(property_id, service_id, provider_id) = 1)
);
-- One report per person and target, so nobody can flood the queue.
create unique index reports_once_property on public.reports (reporter_id, property_id) where property_id is not null;
create unique index reports_once_service on public.reports (reporter_id, service_id) where service_id is not null;
create unique index reports_once_provider on public.reports (reporter_id, provider_id) where provider_id is not null;
create index reports_queue_idx on public.reports (status, created_at desc);

alter table public.reports enable row level security;
grant select on public.reports to authenticated;
grant insert (property_id, service_id, provider_id, reason, details) on public.reports to authenticated;
grant update (status) on public.reports to authenticated;
create policy "Reporters and admins read reports" on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select private.is_admin()));
create policy "Signed-in users report listings" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));
create policy "Only admins resolve reports" on public.reports for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
