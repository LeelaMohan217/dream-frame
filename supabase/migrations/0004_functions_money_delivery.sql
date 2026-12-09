-- Dream Frame -- bring the schema up to what the app shows.
--
-- The screens grew past the first schema:
--   * a booking (`events`) is shot over several FUNCTIONS (Haldi, Sangeet,
--     Wedding), each with its own date, venue, call sheet, crew, lead, shot
--     list and wrap-up. Crew and shot lists move from the event to the function.
--   * money is split into payment MILESTONES, plus EXTRAS added later, and
--     PACKAGES the owner books from. All owner-only.
--   * delivery is a set of DELIVERABLES (photos, album, film) that editors
--     take, progress and deliver.
--   * days AWAY per member, an ACTIVITY feed, and the studio's city and UPI id.
--
-- Visibility follows src/lib/access.ts `scoped()`:
--   owner   everything in the studio.
--   shooter bookings they are crewed on (not inquiries or cancelled ones),
--           and only the functions they are crewed on. No money, no deliverables.
--   editor  their own functions, plus every booking in the editing queue
--           (shot / editing / delivered, any function wrapped, or a
--           deliverable assigned to them) with all its functions and
--           deliverables. No money.

begin;

-- -----------------------------  types  -----------------------------

alter type event_type add value if not exists 'reception' after 'engagement';

create type deliverable_kind as enum ('photos', 'album', 'film', 'highlights');
create type deliverable_step as enum ('not_started', 'editing', 'review', 'delivered');
create type activity_kind    as enum ('shot', 'editing', 'delivered', 'payment', 'shotlist', 'reminder', 'booking');

-- ---------------------  studio, members, clients  ---------------------

alter table studios
  add column city   text check (city is null or length(trim(city)) between 1 and 60),
  add column upi_id text check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,256}@[A-Za-z]{2,64}$');

-- When this member last opened Alerts; newer activity shows as unread.
alter table members add column alerts_read_at timestamptz not null default now();

-- The person to call about a booking: "Riya, Bride" for the client "Riya & Arjun".
alter table clients
  add column contact_name text check (contact_name is null or length(trim(contact_name)) between 1 and 60),
  add column contact_role text check (contact_role is null or length(trim(contact_role)) between 1 and 60);

-- ------------------------  bookings (events)  ------------------------

alter table events
  add column city         text check (city is null or length(trim(city)) between 1 and 60),
  add column delivered_on date;

-- --------------------------  functions  --------------------------

create table event_functions (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references events(id) on delete cascade,
  studio_id   uuid not null references studios(id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  fn_date     date not null,
  -- An end before the start means the function runs past midnight.
  start_time  time not null,
  end_time    time not null,
  call_time   time,
  venue       text not null default 'TBD' check (length(trim(venue)) between 1 and 120),
  address     text,
  parking     text,
  dress       text,
  -- Small ordered lists the call sheet edits as a whole.
  run_of_show jsonb not null default '[]' check (jsonb_typeof(run_of_show) = 'array'),  -- [{time, title}]
  contacts    jsonb not null default '[]' check (jsonb_typeof(contacts) = 'array'),     -- [{name, role, phone}]
  notes       jsonb not null default '[]' check (jsonb_typeof(notes) = 'array'),        -- [{text, important}]
  gear        text[] not null default '{}',
  lead_id     uuid references members(id),
  -- Wrap-up: set when the crew finishes. wrapped_at not null = shot.
  wrapped_at  timestamptz,
  wrap_cards  smallint check (wrap_cards is null or wrap_cards between 0 and 99),
  backed_up   boolean not null default false,
  editor_id   uuid references members(id),  -- the editor who took the footage
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (wrapped_at is not null or (wrap_cards is null and editor_id is null and not backed_up))
);
create index event_functions_event_idx on event_functions (event_id, fn_date, start_time);
create index event_functions_studio_date_idx on event_functions (studio_id, fn_date);

create trigger functions_touch before update on event_functions
  for each row execute function touch_updated_at();
create trigger functions_studio before insert or update on event_functions
  for each row execute function child_matches_event_studio();

create table function_crew (
  function_id uuid not null references event_functions(id) on delete cascade,
  member_id   uuid not null references members(id),
  studio_id   uuid not null references studios(id) on delete cascade,
  job         text check (job is null or length(trim(job)) between 1 and 80),  -- "Photo · candids"
  created_at  timestamptz not null default now(),
  primary key (function_id, member_id)
);
create index function_crew_member_idx on function_crew (member_id);

create or replace function child_matches_function_studio() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from event_functions f where f.id = new.function_id and f.studio_id = new.studio_id) then
    raise exception 'That function belongs to a different studio';
  end if;
  return new;
end;
$$;

create trigger crew_studio before insert or update on function_crew
  for each row execute function child_matches_function_studio();
create trigger crew_member before insert or update on function_crew
  for each row execute function assignee_in_studio();

-- Every existing event becomes a booking with one function on its old date,
-- and its assignments become that function's crew.
insert into event_functions (event_id, studio_id, name, fn_date, start_time, end_time, venue)
select id, studio_id,
       initcap(replace(type::text, '_', '-')),
       event_date,
       coalesce(start_time, '10:00'),
       coalesce(end_time, coalesce(start_time, '10:00') + interval '2 hours'),
       coalesce(nullif(trim(location), ''), 'TBD')
from events;

insert into function_crew (function_id, member_id, studio_id, job)
select f.id, a.member_id, a.studio_id, a.duty
from event_assignments a
join event_functions f on f.event_id = a.event_id;

-- Shot lists belong to a function now.
drop policy shots_read on shot_list_items;
drop policy shots_owner_write on shot_list_items;
drop trigger shots_studio on shot_list_items;
alter table shot_list_items add column function_id uuid references event_functions(id) on delete cascade;
update shot_list_items s set function_id = (
  select f.id from event_functions f where f.event_id = s.event_id order by f.fn_date, f.start_time limit 1
);
drop index shot_list_event_idx;
alter table shot_list_items drop column event_id;
alter table shot_list_items alter column function_id set not null;
create index shot_list_function_idx on shot_list_items (function_id, sort_order);
create trigger shots_studio before insert or update on shot_list_items
  for each row execute function child_matches_function_studio();

drop table event_assignments;

-- Date, time and place live on the functions now.
alter table events
  drop column event_date,
  drop column start_time,
  drop column end_time,
  drop column location;

-- -----------------------  money (owner only)  -----------------------

create table payment_milestones (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references events(id) on delete cascade,
  studio_id    uuid not null references studios(id) on delete cascade,
  label        text not null check (length(trim(label)) between 1 and 60),
  amount_paise bigint not null check (amount_paise > 0),
  due_on       date,  -- none = tied to something, such as delivery
  due_text     text,  -- "With the album"
  sort_order   smallint not null default 0,
  created_at   timestamptz not null default now()
);
create index milestones_event_idx on payment_milestones (event_id, sort_order);
create trigger milestones_studio before insert or update on payment_milestones
  for each row execute function child_matches_event_studio();

alter table payments
  add column milestone_id uuid references payment_milestones(id) on delete set null,
  add constraint payments_method_check check (method is null or method in ('UPI', 'Bank transfer', 'Cash', 'Card'));

create or replace function payment_matches_milestone() returns trigger
language plpgsql as $$
begin
  if new.milestone_id is not null and not exists (
    select 1 from payment_milestones m where m.id = new.milestone_id and m.event_id = new.event_id
  ) then
    raise exception 'That milestone belongs to a different booking';
  end if;
  return new;
end;
$$;
create trigger payments_milestone before insert or update on payments
  for each row execute function payment_matches_milestone();

create table event_extras (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references events(id) on delete cascade,
  studio_id    uuid not null references studios(id) on delete cascade,
  label        text not null check (length(trim(label)) between 1 and 80),
  amount_paise bigint not null check (amount_paise > 0),
  added_on     date not null default current_date,
  created_at   timestamptz not null default now()
);
create index extras_event_idx on event_extras (event_id);
create trigger extras_studio before insert or update on event_extras
  for each row execute function child_matches_event_studio();

-- A payment split: [{label, pct}], whole percentages adding up to 100.
create or replace function split_is_valid(p jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) between 1 and 6
     and not exists (
       select 1 from jsonb_array_elements(p) e
       where jsonb_typeof(e) <> 'object'
          or jsonb_typeof(e->'label') <> 'string'
          or length(trim(e->>'label')) not between 1 and 60
          or jsonb_typeof(e->'pct') <> 'number'
          or (e->>'pct') !~ '^[0-9]+$'
          or (e->>'pct')::int not between 1 and 100
     )
     and (select sum((e->>'pct')::int) from jsonb_array_elements(p) e) = 100
$$;

create table packages (
  id          uuid primary key default gen_random_uuid(),
  studio_id   uuid not null references studios(id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  price_paise bigint not null check (price_paise >= 0),
  summary     text,
  split       jsonb not null default '[{"label": "Full on booking", "pct": 100}]' check (split_is_valid(split)),
  includes    text[] not null default '{}',
  archived_at timestamptz,
  created_at  timestamptz not null default now()
);
create index packages_studio_idx on packages (studio_id);

-- -------------------------  deliverables  -------------------------

create table deliverables (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references events(id) on delete cascade,
  studio_id      uuid not null references studios(id) on delete cascade,
  kind           deliverable_kind not null,
  title          text not null check (length(trim(title)) between 1 and 80),
  detail         text,  -- "500 photos · 40 spreads"
  due_on         date not null,
  step           deliverable_step not null default 'not_started',
  editor_id      uuid references members(id),
  progress_done  integer not null default 0 check (progress_done >= 0),
  progress_total integer check (progress_total is null or progress_total > 0),
  delivered_on   date,
  sort_order     smallint not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (progress_total is null or progress_done <= progress_total),
  check ((step = 'delivered') = (delivered_on is not null))
);
create index deliverables_event_idx on deliverables (event_id, sort_order);
create index deliverables_editor_idx on deliverables (editor_id) where step <> 'delivered';
create trigger deliverables_touch before update on deliverables
  for each row execute function touch_updated_at();
create trigger deliverables_studio before insert or update on deliverables
  for each row execute function child_matches_event_studio();

-- ---------------------------  days away  ---------------------------

create table member_away (
  id         uuid primary key default gen_random_uuid(),
  member_id  uuid not null references members(id) on delete cascade,
  studio_id  uuid not null references studios(id) on delete cascade,
  from_date  date not null,
  to_date    date not null,
  reason     text check (reason is null or length(trim(reason)) <= 80),
  created_at timestamptz not null default now(),
  check (to_date >= from_date)
);
create index member_away_idx on member_away (studio_id, to_date);

create or replace function away_member_in_studio() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from members m where m.id = new.member_id and m.studio_id = new.studio_id) then
    raise exception 'That person is not on this studio''s team';
  end if;
  return new;
end;
$$;
create trigger away_member before insert or update on member_away
  for each row execute function away_member_in_studio();

-- ----------------------------  activity  ----------------------------
-- Written only by the functions below, never directly by the app.

create table activity_log (
  id          uuid primary key default gen_random_uuid(),
  studio_id   uuid not null references studios(id) on delete cascade,
  event_id    uuid references events(id) on delete cascade,
  function_id uuid references event_functions(id) on delete cascade,
  actor_id    uuid references members(id),  -- none for system reminders
  kind        activity_kind not null,
  text        text not null,                -- follows the actor's name
  at          timestamptz not null default now()
);
create index activity_studio_at_idx on activity_log (studio_id, at desc);

-- -----------------------------  visibility  -----------------------------

-- Is this booking in the editing queue, as the current member sees it?
create or replace function in_edit_queue(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from events e
    where e.id = p_event
      and (
        e.status in ('shot', 'editing', 'delivered')
        or exists (select 1 from event_functions f where f.event_id = e.id and f.wrapped_at is not null)
        or exists (select 1 from deliverables d where d.event_id = e.id and d.editor_id = current_member())
      )
  )
$$;

create or replace function is_crew_on(p_function uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from function_crew c where c.function_id = p_function and c.member_id = current_member())
$$;

create or replace function can_see_event(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from events e
    where e.id = p_event
      and e.studio_id = current_studio()
      and (
        is_owner()
        or (
          e.status not in ('inquiry', 'cancelled')
          and (
            exists (
              select 1 from event_functions f join function_crew c on c.function_id = f.id
              where f.event_id = e.id and c.member_id = current_member()
            )
            or (current_role_name() = 'editor' and in_edit_queue(e.id))
          )
        )
      )
  )
$$;

create or replace function can_see_function(p_function uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from event_functions f join events e on e.id = f.event_id
    where f.id = p_function
      and f.studio_id = current_studio()
      and (
        is_owner()
        or (
          e.status not in ('inquiry', 'cancelled')
          and (is_crew_on(f.id) or (current_role_name() = 'editor' and in_edit_queue(e.id)))
        )
      )
  )
$$;

-- Deliverables: the owner, and editors on queue bookings. Never shooters.
create or replace function can_see_deliverables(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_owner() and exists (select 1 from events e where e.id = p_event and e.studio_id = current_studio())
      or (current_role_name() = 'editor' and can_see_event(p_event) and in_edit_queue(p_event))
$$;

-- -----------------------------  RLS  -----------------------------

alter table event_functions    enable row level security;
alter table function_crew      enable row level security;
alter table payment_milestones enable row level security;
alter table event_extras       enable row level security;
alter table packages           enable row level security;
alter table deliverables       enable row level security;
alter table member_away        enable row level security;
alter table activity_log       enable row level security;

-- functions: visible per function; the owner writes, the crew go through
-- wrap_function() / mark_backed_up() / take_editing().
create policy functions_read on event_functions for select
  using (can_see_function(id));
create policy functions_owner_write on event_functions for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

create policy crew_read on function_crew for select
  using (can_see_function(function_id));
create policy crew_owner_write on function_crew for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

-- shot list: visible with its function; the owner writes; crew tick and add
-- through toggle_shot() / add_shot().
create policy shots_read on shot_list_items for select
  using (can_see_function(function_id));
create policy shots_owner_write on shot_list_items for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

-- money: owner only
create policy milestones_owner_all on payment_milestones for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());
create policy extras_owner_all on event_extras for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());
create policy packages_owner_all on packages for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

-- deliverables: owner writes; editors read the queue and move work along
-- through set_deliverable_step() / set_deliverable_progress() / mark_delivered().
create policy deliverables_read on deliverables for select
  using (can_see_deliverables(event_id));
create policy deliverables_owner_write on deliverables for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

-- days away: the whole team sees them (to staff shoots); you manage your own,
-- the owner manages anyone's.
create policy away_read on member_away for select
  using (studio_id = current_studio());
create policy away_insert on member_away for insert
  with check (studio_id = current_studio() and (member_id = current_member() or is_owner()));
create policy away_delete on member_away for delete
  using (studio_id = current_studio() and (member_id = current_member() or is_owner()));

-- activity: the owner sees all of it; the team sees what concerns bookings
-- they can see, and never payments (the text names amounts).
create policy activity_read on activity_log for select
  using (
    studio_id = current_studio()
    and (
      is_owner()
      or (kind <> 'payment' and (event_id is null or can_see_event(event_id)))
    )
  );

-- ---------------------------  views  ---------------------------

drop view event_balances;
create view event_balances with (security_invoker = true) as
select
  f.event_id,
  f.studio_id,
  f.price_paise,
  coalesce(x.extras_paise, 0)::bigint                                     as extras_paise,
  coalesce(p.paid_paise, 0)::bigint                                       as paid_paise,
  greatest(f.price_paise + coalesce(x.extras_paise, 0) - coalesce(p.paid_paise, 0), 0)::bigint as balance_paise
from event_finances f
left join (select event_id, sum(amount_paise) as extras_paise from event_extras group by event_id) x on x.event_id = f.event_id
left join (select event_id, sum(amount_paise) as paid_paise from payments group by event_id) p on p.event_id = f.event_id;

-- Each milestone with what has come in against it. A part payment leaves it
-- open with a smaller remainder; paid_on is set once it is fully paid.
create view milestone_status with (security_invoker = true) as
select
  m.id, m.event_id, m.studio_id, m.label, m.amount_paise, m.due_on, m.due_text, m.sort_order,
  coalesce(sum(p.amount_paise), 0)::bigint                               as paid_paise,
  greatest(m.amount_paise - coalesce(sum(p.amount_paise), 0), 0)::bigint as remaining_paise,
  case when coalesce(sum(p.amount_paise), 0) >= m.amount_paise then max(p.paid_on) end as paid_on
from payment_milestones m
left join payments p on p.milestone_id = m.id
group by m.id;

commit;
