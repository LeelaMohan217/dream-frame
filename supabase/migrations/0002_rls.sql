-- Dream Frame -- row level security
--
-- Shape of the rules:
--   * everything is scoped to the caller's one active studio.
--   * the OWNER reads and writes everything in the studio.
--   * a SHOOTER reads only events they are assigned to (plus those events'
--     clients, team and shot lists).
--   * an EDITOR reads their assigned events plus every event in the
--     post-production queue (shot / editing / delivered).
--   * money (event_finances, payments) is owner-only. Full stop.
--   * the team changes events only through the narrow functions in 0003.

begin;

-- ---------------------------  helpers  ---------------------------
-- SECURITY DEFINER so they can read `members` without recursing into the
-- members policy that calls them.

create or replace function current_member() returns uuid
language sql stable security definer set search_path = public as $$
  select id from members where user_id = auth.uid() and left_at is null
$$;

create or replace function current_studio() returns uuid
language sql stable security definer set search_path = public as $$
  select studio_id from members where user_id = auth.uid() and left_at is null
$$;

create or replace function current_role_name() returns member_role
language sql stable security definer set search_path = public as $$
  select role from members where user_id = auth.uid() and left_at is null
$$;

create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_role_name() = 'owner', false)
$$;

create or replace function can_see_event(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from events e
    where e.id = p_event
      and e.studio_id = current_studio()
      and (
        is_owner()
        or exists (
          select 1 from event_assignments a
          where a.event_id = e.id and a.member_id = current_member()
        )
        or (current_role_name() = 'editor' and e.status in ('shot', 'editing', 'delivered'))
      )
  )
$$;

-- -----------------------------  RLS  -----------------------------

alter table studios           enable row level security;
alter table members           enable row level security;
alter table invites           enable row level security;
alter table join_requests     enable row level security;
alter table clients           enable row level security;
alter table events            enable row level security;
alter table event_finances    enable row level security;
alter table payments          enable row level security;
alter table event_assignments enable row level security;
alter table shot_list_items   enable row level security;

-- studio
create policy studios_read on studios for select
  using (id = current_studio());
create policy studios_owner_update on studios for update
  using (id = current_studio() and is_owner())
  with check (id = current_studio());

-- team: everyone sees the roster (names, roles, phones) to coordinate a shoot.
-- Membership changes go through functions only.
create policy members_read on members for select
  using (studio_id = current_studio());

-- invites: owner only. Joiners go through preview_invite()/request_join().
create policy invites_owner_all on invites for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

-- join requests: the requester watches their own row; the owner sees all.
create policy join_requests_read on join_requests for select
  using (user_id = auth.uid() or (studio_id = current_studio() and is_owner()));
create policy join_requests_cancel on join_requests for update
  using (user_id = auth.uid() and status = 'pending')
  with check (user_id = auth.uid() and status = 'cancelled');

-- clients: owner manages; team sees the clients of shoots they can see.
create policy clients_owner_all on clients for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());
create policy clients_team_read on clients for select
  using (
    studio_id = current_studio()
    and exists (select 1 from events e where e.client_id = clients.id and can_see_event(e.id))
  );

-- events
create policy events_read on events for select
  using (can_see_event(id));
create policy events_owner_insert on events for insert
  with check (studio_id = current_studio() and is_owner());
create policy events_owner_update on events for update
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio());
create policy events_owner_delete on events for delete
  using (studio_id = current_studio() and is_owner());

-- money: owner only
create policy finances_owner_all on event_finances for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());
create policy payments_owner_all on payments for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

-- assignments: visible with the event, owner writes
create policy assignments_read on event_assignments for select
  using (can_see_event(event_id));
create policy assignments_owner_write on event_assignments for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

-- shot list: visible with the event, owner writes; the team ticks items
-- through toggle_shot().
create policy shots_read on shot_list_items for select
  using (can_see_event(event_id));
create policy shots_owner_write on shot_list_items for all
  using (studio_id = current_studio() and is_owner())
  with check (studio_id = current_studio() and is_owner());

-- ---------------------------  views  ---------------------------
-- security_invoker, so the view is only as visible as the owner-only
-- tables underneath it: a shooter selecting from it gets no rows.

create view event_balances with (security_invoker = true) as
select
  f.event_id,
  f.studio_id,
  f.price_paise,
  coalesce(sum(p.amount_paise), 0)::bigint                          as paid_paise,
  greatest(f.price_paise - coalesce(sum(p.amount_paise), 0), 0)::bigint as balance_paise
from event_finances f
left join payments p on p.event_id = f.event_id
group by f.event_id, f.studio_id, f.price_paise;

commit;
