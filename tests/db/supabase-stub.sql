-- Just enough of Supabase to run the migrations on plain Postgres:
-- the auth schema, auth.uid(), and the anon/authenticated roles.
--
-- No default table grants: the project is created with "Grant API access to
-- new tables automatically" off, so the migrations must grant what the app
-- needs themselves, and these tests prove they do.
create extension if not exists pgcrypto;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users (id uuid primary key, email text, phone text, raw_user_meta_data jsonb default '{}', encrypted_password text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
