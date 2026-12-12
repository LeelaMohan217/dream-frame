-- Live updates: the app listens for changes to these tables and fetches the
-- studio again, so teammates' work shows up without reopening the app.
--
-- Realtime checks each change against the row's RLS select policy for every
-- listener, so a shooter hears only about shoots they can see, and only the
-- owner hears about money (event_finances, payments, crew pay). A delete sends
-- only the row's id.
--
-- Phone login attempts, invites and maintenance are left out on purpose.

do $$
declare
  t text;
begin
  foreach t in array array[
    'studios', 'members', 'join_requests', 'clients',
    'events', 'event_finances', 'payments', 'payment_milestones', 'event_extras',
    'event_functions', 'function_crew', 'event_assignments', 'shot_list_items',
    'deliverables', 'packages', 'member_away', 'activity_log',
    'event_expenses', 'crew_fees', 'crew_payments'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
