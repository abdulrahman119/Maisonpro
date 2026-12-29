-- In-app notifications for providers and customers.
-- Rows are created only by triggers below, so the app never writes them directly.
-- Each user reads their own rows and can only mark them as read.

create type public.notification_kind as enum ('request_received', 'request_updated', 'review_received');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  request_id uuid references public.requests (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;

alter table public.notifications enable row level security;

-- Supabase grants new public tables to every role by default, so start from nothing.
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "Users read their notifications" on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy "Users mark their notifications read" on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

-- Triggers -----------------------------------------------------------------------

-- A new request notifies the provider (the recipient).
create function private.notify_request_received() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (recipient_id, kind, request_id)
    values (new.recipient_id, 'request_received', new.id);
  return null;
end;
$$;

create trigger notify_request_received after insert on public.requests
  for each row execute function private.notify_request_received();

-- A status change notifies the other party, never the one who made the change.
create function private.notify_request_updated() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  target := case when (select auth.uid()) = new.requester_id then new.recipient_id else new.requester_id end;
  insert into public.notifications (recipient_id, kind, request_id)
    values (target, 'request_updated', new.id);
  return null;
end;
$$;

create trigger notify_request_updated after update of status on public.requests
  for each row when (old.status is distinct from new.status)
  execute function private.notify_request_updated();

-- A new review notifies the provider who received it.
create function private.notify_review_received() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (recipient_id, kind, request_id)
    select r.recipient_id, 'review_received', r.id from public.requests r where r.id = new.request_id;
  return null;
end;
$$;

create trigger notify_review_received after insert on public.reviews
  for each row execute function private.notify_review_received();

-- Helper for the header badge. Counts only the caller's unread rows.
create function public.unread_notification_count() returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from public.notifications
  where recipient_id = (select auth.uid()) and read_at is null;
$$;

grant execute on function public.unread_notification_count() to authenticated;
