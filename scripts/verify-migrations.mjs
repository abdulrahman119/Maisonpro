// Rebuilds the schema from supabase/migrations in a throwaway in-memory Postgres, then runs the
// security test on it. This proves the migrations can recreate the database from nothing.
// It never connects to the real project and the app never uses it.
import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'

const root = new URL('../supabase/', import.meta.url)

// The parts of a hosted Supabase project that the migrations depend on.
const platform = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema extensions; create schema auth; create schema storage;
  grant usage on schema extensions, auth, storage to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key, email text unique, raw_user_meta_data jsonb, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  create table storage.buckets (
    id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (
    id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, owner_id text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
  create publication supabase_realtime;
`

export async function buildDatabase() {
  const db = new PGlite({ extensions: { pg_trgm } })
  await db.exec(platform)
  const files = (await readdir(new URL('migrations/', root))).filter((f) => f.endsWith('.sql')).sort()
  for (const file of files) {
    try {
      await db.exec(await readFile(new URL(`migrations/${file}`, root), 'utf8'))
    } catch (error) {
      throw new Error(`${file}: ${error.message}`, { cause: error })
    }
  }
  return { db, files }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const { db, files } = await buildDatabase()
  console.log(`✓ ${files.length} migrations applied to an empty database`)
  const outcome = await db
    .exec(await readFile(new URL('tests/security.test.sql', root), 'utf8'))
    .then(() => 'the test did not finish', (error) => error.message)
  if (!outcome.startsWith('SECURITY_TEST_PASSED')) {
    console.error(`✗ ${outcome}`)
    process.exit(1)
  }
  console.log(`✓ ${outcome}`)
}
