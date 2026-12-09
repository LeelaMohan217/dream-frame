-- Dream Frame -- the studio's own ledger, and crew who don't use the app.
--
-- What a booking costs the owner, next to what the client pays:
--   event_expenses  what was spent from a booking's money (travel, food, rent)
--   crew_fees       what each person earns for a booking
--   crew_payments   what the owner has actually paid each person
-- All three are owner-only, like the rest of the money.
--
-- And the team can now include people who never install the app: the owner
-- adds them by name and phone, assigns them and pays them. If one of them
-- installs it later, an invite made for that person links them to the same
-- row, so their shoots and pay history carry over.

begin;

-- ---------------------------  shared checks  ---------------------------

-- A crew row or payment must name a member of the same studio. Former
-- members are allowed: their history stays, and so can a late payment.
create or replace function member_matches_studio() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from members m where m.id = new.member_id and m.studio_id = new.studio_id) then
    raise exception 'That person is not on this studio''s team';
  end if;
  return new;
end;
$$;

-- ----------------------------  expenses  ----------------------------

create table event_expenses (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references events(id) on delete cascade,
  studio_id    uuid not null references studios(id) on delete cascade,
  category     text not null default 'other'
               check (category in ('travel', 'food', 'equipment', 'printing', 'crew', 'other')),
  label        text not null check (length(trim(label)) between 1 and 80),
  amount_paise bigint not null check (amount_paise > 0),
  spent_on     date not null default current_date,
  created_at   timestamptz not null default now()
);
create index expenses_event_idx on event_expenses (event_id);
create index expenses_studio_date_idx on event_expenses (studio_id, spent_on);
create trigger expenses_studio before insert or update on event_expenses
  for each row execute function child_matches_event_studio();

-- ----------------------------  crew pay  ----------------------------

-- One fee per person per booking: "Kiran, ₹6,000 for the Kapoor wedding".
create table crew_fees (
  event_id     uuid not null references events(id) on delete cascade,
  member_id    uuid not null references members(id),
  studio_id    uuid not null references studios(id) on delete cascade,
  amount_paise bigint not null check (amount_paise >= 0),
  updated_at   timestamptz not null default now(),
  primary key (event_id, member_id)
);
create index crew_fees_member_idx on crew_fees (member_id);
create trigger crew_fees_studio before insert or update on crew_fees
  for each row execute function child_matches_event_studio();
create trigger crew_fees_member before insert or update on crew_fees
  for each row execute function member_matches_studio();
create trigger crew_fees_touch before update on crew_fees
  for each row execute function touch_updated_at();

-- Money handed to a person. Usually against a booking; an advance or a
-- month's settlement can stand on its own (event_id null).
create table crew_payments (
  id           uuid primary key default gen_random_uuid(),
  studio_id    uuid not null references studios(id) on delete cascade,
  member_id    uuid not null references members(id),
  event_id     uuid references events(id) on delete set null,
  amount_paise bigint not null check (amount_paise > 0),
  paid_on      date not null default current_date,
  method       text check (method is null or length(trim(method)) between 1 and 30),
  note         text check (note is null or length(note) <= 200),
  created_at   timestamptz not null default now()
);
create index crew_payments_member_idx on crew_payments (member_id, paid_on);
create index crew_payments_event_idx on crew_payments (event_id);

create or replace function crew_payment_matches_event() returns trigger
language plpgsql as $$
begin
  if new.event_id is not null
     and not exists (select 1 from events e where e.id = new.event_id and e.studio_id = new.studio_id) then
    raise exception 'That event belongs to a different studio';
  end if;
  return new;
end;
$$;
create trigger crew_payments_event before insert or update on crew_payments
  for each row execute function crew_payment_matches_event();
create trigger crew_payments_member before insert or update on crew_payments
  for each row execute function member_matches_studio();

-- ------------------------------  RLS  ------------------------------

alter table event_expenses enable row level security;
alter table crew_fees      enable row level security;
alter table crew_payments  enable row level security;

create policy expenses_owner_all on event_expenses for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());
create policy crew_fees_owner_all on crew_fees for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());
create policy crew_payments_owner_all on crew_payments for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

grant select, insert, update, delete on event_expenses, crew_fees, crew_payments to authenticated;

-- ---------------------  crew without the app  ---------------------

-- The app picks the id, so a retry after a dropped connection is harmless.
create or replace function add_member(p_id uuid, p_name text, p_phone text, p_role member_role)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if not is_owner() then
    raise exception 'Only the studio owner can add people to the team';
  end if;
  if p_role = 'owner' then
    raise exception 'Add shooters and editors; there is one owner';
  end if;
  insert into members (id, studio_id, user_id, display_name, phone, role)
  values (v_id, current_studio(), null, trim(p_name), nullif(trim(coalesce(p_phone, '')), ''), p_role)
  on conflict (id) do nothing;
  return v_id;
end;
$$;

-- An owner can correct an app-less member's name and phone. People who use
-- the app keep editing their own (update_my_profile).
create or replace function update_member(p_member uuid, p_name text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then
    raise exception 'Only the studio owner can edit the team';
  end if;
  update members
  set display_name = trim(p_name), phone = nullif(trim(coalesce(p_phone, '')), '')
  where id = p_member and studio_id = current_studio() and user_id is null and left_at is null;
  if not found then
    raise exception 'Only people who don''t use the app can be edited here';
  end if;
end;
$$;

-- An invite can be made for one app-less person, so joining links to them.
alter table invites add column member_id uuid references members(id);

create or replace function invite_member(p_member uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_role member_role;
  v_code text;
begin
  if not is_owner() then
    raise exception 'Only the studio owner can invite people';
  end if;
  select role into v_role from members
  where id = p_member and studio_id = current_studio() and user_id is null and left_at is null;
  if not found then
    raise exception 'That person already uses the app, or has left the team';
  end if;

  for attempt in 1..10 loop
    v_code := gen_invite_code();
    begin
      insert into invites (code, studio_id, role, created_by, expires_at, max_uses, member_id)
      values (v_code, current_studio(), v_role, current_member(), now() + interval '7 days', 1, p_member);
      return v_code;
    exception when unique_violation then
      -- roll again
    end;
  end loop;
  raise exception 'Could not allocate an invite code. Try again.';
end;
$$;

-- Approving a request made with a person's own invite links that person
-- rather than adding someone new.
create or replace function review_join_request(p_request uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  r join_requests%rowtype;
  v_member uuid;
begin
  select * into r from join_requests where id = p_request for update;
  if not found or r.studio_id is distinct from current_studio() or not is_owner() then
    raise exception 'Only the studio owner can review join requests';
  end if;
  if r.status <> 'pending' then
    raise exception 'That request has already been handled';
  end if;

  if p_approve then
    if exists (select 1 from members where user_id = r.user_id and left_at is null) then
      update join_requests set status = 'rejected', reviewed_at = now(), reviewed_by = current_member()
      where id = r.id;
      raise exception 'That person has already joined another studio';
    end if;

    select m.id into v_member
    from invites i join members m on m.id = i.member_id
    where i.code = r.invite_code and m.studio_id = r.studio_id and m.user_id is null and m.left_at is null;

    if v_member is not null then
      update members
      set user_id = r.user_id, phone = coalesce(phone, auth_phone(r.user_id))
      where id = v_member;
    else
      insert into members (studio_id, user_id, display_name, phone, role)
      values (r.studio_id, r.user_id, r.display_name, auth_phone(r.user_id), r.role);
    end if;
  end if;

  update join_requests
  set status = case when p_approve then 'approved'::join_status else 'rejected'::join_status end,
      reviewed_at = now(),
      reviewed_by = current_member()
  where id = r.id;
end;
$$;

-- --------------------------  grants  --------------------------

revoke execute on function
  member_matches_studio(), crew_payment_matches_event(),
  add_member(uuid, text, text, member_role),
  update_member(uuid, text, text),
  invite_member(uuid)
from public, anon;
grant execute on function
  add_member(uuid, text, text, member_role),
  update_member(uuid, text, text),
  invite_member(uuid)
to authenticated;

commit;
