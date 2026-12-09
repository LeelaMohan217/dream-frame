-- Wipes every studio, booking, payment and account, so Dream Frame starts
-- fresh. Keeps the schema, policies and functions (the migrations stay
-- applied). THIS CANNOT BE UNDONE.
--
-- Run it in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Everyone is signed out on their next request; phones that still show a
-- studio clear it when they reopen the app.

begin;

-- Every table the app owns, emptied in one go (cascade follows the foreign keys).
do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('truncate table public.%I restart identity cascade', t.tablename);
  end loop;
end $$;

-- Every sign-in: email, mobile and anonymous accounts, with their sessions.
delete from auth.users;

commit;

-- Check: every count should be 0.
select 'accounts' as what, count(*) from auth.users
union all select 'studios', count(*) from public.studios
union all select 'members', count(*) from public.members
union all select 'bookings', count(*) from public.events;
