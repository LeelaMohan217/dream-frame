-- Dream Frame -- core schema
--
-- A studio is the tenant: one photographer (the owner) and their team.
-- Money is always integer paise, and lives only in owner-only tables.

begin;

-- -----------------------------  types  -----------------------------

create type member_role  as enum ('owner', 'shooter', 'editor');
create type join_status  as enum ('pending', 'approved', 'rejected', 'cancelled');
create type event_status as enum ('inquiry', 'booked', 'shot', 'editing', 'delivered', 'cancelled');
create type event_type   as enum (
  'wedding', 'pre_wedding', 'engagement', 'portrait', 'maternity', 'newborn',
  'family', 'birthday', 'corporate', 'product', 'other'
);

-- --------------------------  studio & team  -------------------------

create table studios (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 80),
  currency   char(3) not null default 'INR',
  created_at timestamptz not null default now()
);

create table members (
  id           uuid primary key default gen_random_uuid(),
  studio_id    uuid not null references studios(id) on delete cascade,
  user_id      uuid references auth.users(id) on delete set null,
  display_name text not null check (length(trim(display_name)) between 1 and 60),
  phone        text,
  role         member_role not null,
  joined_at    timestamptz not null default now(),
  -- Soft removal: assignments and history keep pointing at the row.
  left_at      timestamptz
);
create index members_studio_idx on members (studio_id);
-- One active studio per account.
create unique index members_one_active_studio on members (user_id) where left_at is null;

create table invites (
  code       text primary key,
  studio_id  uuid not null references studios(id) on delete cascade,
  role       member_role not null check (role <> 'owner'),
  created_by uuid not null references members(id),
  expires_at timestamptz not null,
  max_uses   smallint not null default 1 check (max_uses > 0),
  uses       smallint not null default 0,
  created_at timestamptz not null default now()
);

create table join_requests (
  id           uuid primary key default gen_random_uuid(),
  studio_id    uuid not null references studios(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  invite_code  text references invites(code) on delete set null,
  display_name text not null check (length(trim(display_name)) between 1 and 60),
  role         member_role not null check (role <> 'owner'),
  status       join_status not null default 'pending',
  requested_at timestamptz not null default now(),
  reviewed_at  timestamptz,
  reviewed_by  uuid references members(id)
);
create unique index join_requests_one_pending
  on join_requests (studio_id, user_id) where status = 'pending';

-- ------------------------------  clients  ----------------------------

create table clients (
  id         uuid primary key default gen_random_uuid(),
  studio_id  uuid not null references studios(id) on delete cascade,
  name       text not null check (length(trim(name)) between 1 and 120),
  phone      text,
  email      text,
  notes      text,
  created_at timestamptz not null default now()
);
create index clients_studio_idx on clients (studio_id, name);

-- ------------------------------  events  -----------------------------

create table events (
  id           uuid primary key default gen_random_uuid(),
  studio_id    uuid not null references studios(id) on delete cascade,
  client_id    uuid references clients(id) on delete set null,
  title        text not null check (length(trim(title)) between 1 and 120),
  type         event_type not null default 'other',
  status       event_status not null default 'inquiry',
  event_date   date not null,
  start_time   time,
  end_time     time,
  location     text,
  delivery_due date,
  gallery_url  text,
  notes        text,
  created_by   uuid references members(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (start_time is null or end_time is null or end_time > start_time),
  check (delivery_due is null or delivery_due >= event_date)
);
create index events_studio_date_idx on events (studio_id, event_date);
create index events_client_idx on events (client_id);

-- Owner-only. Kept out of `events` so that a policy, not a hidden column,
-- is what keeps prices away from the team.
create table event_finances (
  event_id    uuid primary key references events(id) on delete cascade,
  studio_id   uuid not null references studios(id) on delete cascade,
  price_paise bigint not null default 0 check (price_paise >= 0),
  updated_at  timestamptz not null default now()
);

create table payments (
  id           uuid primary key default gen_random_uuid(),
  studio_id    uuid not null references studios(id) on delete cascade,
  event_id     uuid not null references events(id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  paid_on      date not null default current_date,
  method       text,
  note         text,
  created_at   timestamptz not null default now()
);
create index payments_event_idx on payments (event_id);

create table event_assignments (
  event_id   uuid not null references events(id) on delete cascade,
  member_id  uuid not null references members(id),
  studio_id  uuid not null references studios(id) on delete cascade,
  duty       text,  -- "Second shooter", "Candid", "Drone"...
  created_at timestamptz not null default now(),
  primary key (event_id, member_id)
);
create index assignments_member_idx on event_assignments (member_id);

create table shot_list_items (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references events(id) on delete cascade,
  studio_id  uuid not null references studios(id) on delete cascade,
  text       text not null check (length(trim(text)) between 1 and 200),
  sort_order integer not null default 0,
  done       boolean not null default false,
  done_by    uuid references members(id),
  done_at    timestamptz,
  created_at timestamptz not null default now()
);
create index shot_list_event_idx on shot_list_items (event_id, sort_order);

-- ---------------------------  invariants  ----------------------------

create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger events_touch before update on events
  for each row execute function touch_updated_at();
create trigger finances_touch before update on event_finances
  for each row execute function touch_updated_at();

-- Child rows carry studio_id for cheap RLS; it must match the parent event,
-- or a crafted insert could attach a row to another studio's event.
create or replace function child_matches_event_studio() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from events e where e.id = new.event_id and e.studio_id = new.studio_id) then
    raise exception 'That event belongs to a different studio';
  end if;
  return new;
end;
$$;

create trigger finances_studio  before insert or update on event_finances
  for each row execute function child_matches_event_studio();
create trigger payments_studio  before insert or update on payments
  for each row execute function child_matches_event_studio();
create trigger assignments_studio before insert or update on event_assignments
  for each row execute function child_matches_event_studio();
create trigger shots_studio     before insert or update on shot_list_items
  for each row execute function child_matches_event_studio();

-- An assignee must be an active member of the same studio.
create or replace function assignee_in_studio() returns trigger
language plpgsql as $$
begin
  if not exists (
    select 1 from members m
    where m.id = new.member_id and m.studio_id = new.studio_id and m.left_at is null
  ) then
    raise exception 'Only current team members can be assigned to a shoot';
  end if;
  return new;
end;
$$;

create trigger assignments_member before insert or update on event_assignments
  for each row execute function assignee_in_studio();

-- A client on an event must belong to the same studio.
create or replace function event_client_in_studio() returns trigger
language plpgsql as $$
begin
  if new.client_id is not null and not exists (
    select 1 from clients c where c.id = new.client_id and c.studio_id = new.studio_id
  ) then
    raise exception 'That client belongs to a different studio';
  end if;
  return new;
end;
$$;

create trigger events_client before insert or update on events
  for each row execute function event_client_in_studio();

commit;
