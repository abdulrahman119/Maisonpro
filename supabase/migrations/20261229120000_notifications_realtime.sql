-- Live delivery: the app hears new notifications the moment they are written.
-- Realtime still applies row-level security, so each user only hears their own rows.
alter publication supabase_realtime add table public.notifications;
