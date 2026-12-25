-- MISONPRO: listings are reviewed by an admin before they are shown to visitors.
-- When an ordinary user publishes (or re-publishes) a listing, it is held as 'pending_review'.
-- Admins publish it through admin_review_listing(); rejecting sends it back to draft.
-- Existing published rows are not changed. Admins and server-side SQL (no user session) are not held.

alter type public.listing_status add value if not exists 'pending_review' before 'published';

create or replace function private.guard_listing_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_admin() then
    if tg_op = 'INSERT' and new.status = 'suspended' then
      raise exception 'listing_suspended' using errcode = '42501';
    elsif tg_op = 'UPDATE' and new.status is distinct from old.status
      and 'suspended' in (new.status, old.status) then
      raise exception 'listing_suspended' using errcode = '42501';
    end if;
    -- Publishing by a user goes to the review queue instead of going live.
    if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
      new.status := 'pending_review';
    end if;
  end if;
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create function public.admin_review_listing(p_table text, p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_table = 'properties' then
    update public.properties set status = (case when p_approve then 'published' else 'draft' end)::public.listing_status
      where id = p_id and status = 'pending_review';
  elsif p_table = 'services' then
    update public.services set status = (case when p_approve then 'published' else 'draft' end)::public.listing_status
      where id = p_id and status = 'pending_review';
  else
    raise exception 'invalid_table' using errcode = '22023';
  end if;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.admin_review_listing(text, uuid, boolean) from public, anon;
grant execute on function public.admin_review_listing(text, uuid, boolean) to authenticated;
