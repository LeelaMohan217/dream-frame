-- Contacts for a booking: the couple, parents, siblings, a planner... One of
-- them is the main contact, whom the Call and WhatsApp buttons at the top of
-- the booking reach.
--
-- The owner manages them. The team reads the contacts of the shoots they can
-- see (as with clients), so the crew can reach the family on the day.

create table event_contacts (
  id          uuid primary key default gen_random_uuid(),
  studio_id   uuid not null references studios(id) on delete cascade,
  event_id    uuid not null references events(id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 120),
  phone       text not null check (length(trim(phone)) between 3 and 20),
  relation    text check (relation is null or length(relation) <= 40),
  is_main     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index event_contacts_event_idx on event_contacts (event_id);
-- At most one main contact per booking.
create unique index event_contacts_one_main on event_contacts (event_id) where is_main;

alter table event_contacts enable row level security;

create policy event_contacts_owner_all on event_contacts for all
  using (studio_id = current_studio() and is_owner())
  with check (
    studio_id = current_studio() and is_owner()
    and exists (select 1 from events e where e.id = event_id and e.studio_id = current_studio())
  );
create policy event_contacts_team_read on event_contacts for select
  using (studio_id = current_studio() and can_see_event(event_id));

grant select, insert, update, delete on event_contacts to authenticated;

-- Every booking's client phone becomes its first, main contact.
insert into event_contacts (studio_id, event_id, name, phone, relation, is_main)
select e.studio_id, e.id,
       coalesce(nullif(trim(c.contact_name), ''), c.name),
       trim(c.phone),
       coalesce(nullif(trim(c.contact_role), ''), 'Client'),
       true
from events e
join clients c on c.id = e.client_id
where length(trim(coalesce(c.phone, ''))) >= 3
  and not exists (select 1 from event_contacts x where x.event_id = e.id);

-- Live updates (see 0010).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'event_contacts'
  ) then
    alter publication supabase_realtime add table public.event_contacts;
  end if;
end $$;
