-- MISONPRO: core schema (types, tables, indexes).

create extension if not exists pg_trgm with schema extensions;

-- Helpers used by policies and triggers live here. The Data API never exposes this schema.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create type public.user_role as enum ('customer', 'provider', 'agency', 'admin');
create type public.provider_kind as enum ('service_provider', 'agency');
create type public.listing_purpose as enum ('sale', 'rent');
create type public.property_type as enum
  ('apartment', 'house', 'villa', 'room', 'land', 'office', 'shop', 'warehouse', 'building');
create type public.rent_period as enum ('day', 'week', 'month', 'year');
create type public.listing_status as enum ('draft', 'published', 'closed', 'suspended');
create type public.service_price_type as enum ('fixed', 'hourly', 'starting_from', 'quote');
create type public.currency_code as enum ('DJF', 'USD', 'EUR');
create type public.request_kind as enum ('viewing', 'purchase', 'rental', 'service');
create type public.request_status as enum ('pending', 'accepted', 'declined', 'completed', 'cancelled');

-- Geography -----------------------------------------------------------------
create table public.regions (
  id text primary key check (id ~ '^[a-z_]{2,40}$'),
  name_ar text not null,
  name_fr text not null,
  name_en text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  zoom smallint not null default 12 check (zoom between 5 and 18),
  sort_order smallint not null default 0
);

create table public.service_categories (
  id text primary key check (id ~ '^[a-z_]{2,40}$'),
  name_ar text not null,
  name_fr text not null,
  name_en text not null,
  icon text not null,
  sort_order smallint not null default 0
);

-- Accounts ------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  avatar_path text check (char_length(avatar_path) <= 300),
  role public.user_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Contact details and home location: readable only by the owner and admins.
create table public.profile_details (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  phone text check (phone ~ '^\+?[0-9 ()-]{6,20}$'),
  locale text not null default 'ar' check (locale in ('ar', 'fr', 'en')),
  region_id text references public.regions (id) on delete set null,
  address text check (char_length(address) <= 300),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  updated_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);

-- Public business profiles: home-service providers and real-estate agencies.
create table public.providers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind public.provider_kind not null,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 3000),
  phone text check (phone ~ '^\+?[0-9 ()-]{6,20}$'),
  whatsapp text check (whatsapp ~ '^\+?[0-9 ()-]{6,20}$'),
  email text check (char_length(email) <= 254 and email like '%_@_%'),
  logo_path text check (char_length(logo_path) <= 300),
  region_id text not null references public.regions (id),
  address text check (char_length(address) <= 300),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  is_verified boolean not null default false,
  is_suspended boolean not null default false,
  rating_avg numeric(3, 2) not null default 0,
  rating_count integer not null default 0,
  search_text text generated always as
    (name || ' ' || description || ' ' || coalesce(address, '')) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, kind),
  check ((lat is null) = (lng is null))
);

-- Listings ------------------------------------------------------------------
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  provider_id uuid references public.providers (id) on delete set null,
  purpose public.listing_purpose not null,
  type public.property_type not null,
  title text not null check (char_length(btrim(title)) between 5 and 140),
  description text not null default '' check (char_length(description) <= 5000),
  price numeric(14, 2) not null check (price > 0),
  currency public.currency_code not null default 'DJF',
  rent_period public.rent_period,
  bedrooms smallint check (bedrooms between 0 and 100),
  bathrooms smallint check (bathrooms between 0 and 100),
  area_m2 numeric(10, 2) check (area_m2 > 0),
  furnished boolean not null default false,
  amenities text[] not null default '{}' check (amenities <@ array[
    'air_conditioning', 'parking', 'garden', 'pool', 'elevator', 'generator',
    'water_tank', 'security', 'balcony', 'sea_view', 'internet', 'kitchen']),
  region_id text not null references public.regions (id),
  neighborhood text check (char_length(neighborhood) <= 120),
  address text check (char_length(address) <= 300),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  contact_phone text check (contact_phone ~ '^\+?[0-9 ()-]{6,20}$'),
  status public.listing_status not null default 'published',
  rating_avg numeric(3, 2) not null default 0,
  rating_count integer not null default 0,
  search_text text generated always as
    (title || ' ' || description || ' ' || coalesce(neighborhood, '') || ' ' || coalesce(address, '')) stored,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rent_period_matches_purpose check ((purpose = 'rent') = (rent_period is not null))
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers (id) on delete cascade,
  category_id text not null references public.service_categories (id),
  title text not null check (char_length(btrim(title)) between 5 and 140),
  description text not null default '' check (char_length(description) <= 5000),
  price_type public.service_price_type not null default 'quote',
  price numeric(14, 2) check (price > 0),
  currency public.currency_code not null default 'DJF',
  region_id text not null references public.regions (id),
  address text check (char_length(address) <= 300),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  status public.listing_status not null default 'published',
  rating_avg numeric(3, 2) not null default 0,
  rating_count integer not null default 0,
  search_text text generated always as
    (title || ' ' || description || ' ' || coalesce(address, '')) stored,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint price_matches_type check ((price_type = 'quote') = (price is null)),
  check ((lat is null) = (lng is null))
);

-- Files ---------------------------------------------------------------------
-- Rows describe objects in the public "listing-images" bucket.
create table public.media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  property_id uuid references public.properties (id) on delete cascade,
  service_id uuid references public.services (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 6291456),
  position smallint not null default 0 check (position between 0 and 100),
  created_at timestamptz not null default now(),
  check (num_nonnulls(property_id, service_id) = 1)
);

-- Rows describe objects in the private "provider-documents" bucket.
create table public.provider_documents (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now()
);

-- Interactions --------------------------------------------------------------
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  property_id uuid references public.properties (id) on delete cascade,
  service_id uuid references public.services (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, property_id),
  unique (user_id, service_id),
  check (num_nonnulls(property_id, service_id) = 1)
);

-- recipient_id, subject and status are filled by a trigger, never by the client.
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  property_id uuid references public.properties (id) on delete set null,
  service_id uuid references public.services (id) on delete set null,
  subject text not null,
  kind public.request_kind not null,
  message text not null default '' check (char_length(message) <= 2000),
  contact_phone text not null check (contact_phone ~ '^\+?[0-9 ()-]{6,20}$'),
  preferred_at timestamptz,
  address text check (char_length(address) <= 300),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  status public.request_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> recipient_id),
  check ((lat is null) = (lng is null))
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  initiator_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  property_id uuid references public.properties (id) on delete set null,
  service_id uuid references public.services (id) on delete set null,
  provider_id uuid references public.providers (id) on delete set null,
  subject text not null,
  last_message text,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (initiator_id <> recipient_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- One review per completed request, so every rating comes from a real customer.
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.requests (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  property_id uuid references public.properties (id) on delete set null,
  service_id uuid references public.services (id) on delete set null,
  provider_id uuid references public.providers (id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes -------------------------------------------------------------------
create index properties_browse_idx on public.properties (status, purpose, published_at desc);
create index properties_geo_idx on public.properties (lat, lng) where status = 'published';
create index properties_price_idx on public.properties (price) where status = 'published';
create index properties_owner_idx on public.properties (owner_id);
create index properties_provider_idx on public.properties (provider_id);
create index properties_region_idx on public.properties (region_id);
create index properties_search_idx on public.properties using gin (search_text extensions.gin_trgm_ops);

create index services_browse_idx on public.services (status, category_id, published_at desc);
create index services_geo_idx on public.services (lat, lng) where status = 'published';
create index services_provider_idx on public.services (provider_id);
create index services_category_idx on public.services (category_id);
create index services_region_idx on public.services (region_id);
create index services_search_idx on public.services using gin (search_text extensions.gin_trgm_ops);

create index providers_region_idx on public.providers (region_id);
create index providers_search_idx on public.providers using gin (search_text extensions.gin_trgm_ops);
create index profile_details_region_idx on public.profile_details (region_id);

create index media_property_idx on public.media (property_id, position);
create index media_service_idx on public.media (service_id, position);
create index media_owner_idx on public.media (owner_id);
create index provider_documents_provider_idx on public.provider_documents (provider_id);
create index favorites_property_idx on public.favorites (property_id);
create index favorites_service_idx on public.favorites (service_id);

create index requests_requester_idx on public.requests (requester_id, created_at desc);
create index requests_recipient_idx on public.requests (recipient_id, created_at desc);
create index requests_property_idx on public.requests (property_id);
create index requests_service_idx on public.requests (service_id);
create unique index requests_one_open_property_idx
  on public.requests (requester_id, property_id, kind) where status = 'pending' and property_id is not null;
create unique index requests_one_open_service_idx
  on public.requests (requester_id, service_id) where status = 'pending' and service_id is not null;

create unique index conversations_property_idx
  on public.conversations (initiator_id, property_id) where property_id is not null;
create unique index conversations_service_idx
  on public.conversations (initiator_id, service_id) where service_id is not null;
create unique index conversations_provider_idx
  on public.conversations (initiator_id, provider_id) where provider_id is not null;
create index conversations_recipient_idx on public.conversations (recipient_id, last_message_at desc);
create index conversations_initiator_idx on public.conversations (initiator_id, last_message_at desc);
create index conversations_property_fk_idx on public.conversations (property_id);
create index conversations_service_fk_idx on public.conversations (service_id);
create index conversations_provider_fk_idx on public.conversations (provider_id);

create index messages_conversation_idx on public.messages (conversation_id, created_at);
create index messages_unread_idx on public.messages (conversation_id) where read_at is null;
create index messages_sender_idx on public.messages (sender_id);
create index reviews_author_idx on public.reviews (author_id);
create index reviews_property_idx on public.reviews (property_id);
create index reviews_service_idx on public.reviews (service_id);
create index reviews_provider_idx on public.reviews (provider_id);
