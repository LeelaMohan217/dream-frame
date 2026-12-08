-- Dream Frame -- the operations RLS deliberately cannot express.
--
-- Every function here is SECURITY DEFINER and checks its own caller: either
-- the caller has no studio yet (creating / joining), or the action is a narrow
-- one the team may take on an event they otherwise cannot write to.

begin;

-- --------------------------  first run  --------------------------

create or replace function create_studio(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_studio uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if current_member() is not null then
    raise exception 'You already belong to a studio';
  end if;

  insert into studios (name) values (trim(p_name)) returning id into v_studio;
  insert into members (studio_id, user_id, display_name, role)
  values (v_studio, auth.uid(), trim(p_display_name), 'owner');

  return v_studio;
end;
$$;

-- ----------------------------  invites  ----------------------------

create or replace function gen_invite_code()
returns text language plpgsql as $$
declare
  -- No I, L, O, 0 or 1: they get misread off a WhatsApp message.
  alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code     text := '';
begin
  for i in 1..6 loop
    code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return substr(code, 1, 3) || '-' || substr(code, 4, 3);
end;
$$;

create or replace function create_invite(p_role member_role, p_valid_days int default 7, p_max_uses smallint default 1)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text;
begin
  if not is_owner() then
    raise exception 'Only the studio owner can invite people';
  end if;
  if p_role = 'owner' then
    raise exception 'Invites are for shooters and editors';
  end if;

  for attempt in 1..10 loop
    v_code := gen_invite_code();
    begin
      insert into invites (code, studio_id, role, created_by, expires_at, max_uses)
      values (v_code, current_studio(), p_role, current_member(),
              now() + make_interval(days => greatest(p_valid_days, 1)), p_max_uses);
      return v_code;
    exception when unique_violation then
      -- vanishingly unlikely; roll again
    end;
  end loop;
  raise exception 'Could not allocate an invite code. Try again.';
end;
$$;

-- Normalises what people actually type: lower case, spaces, a missing dash.
create or replace function normalise_code(p_code text)
returns text language sql immutable as $$
  select case
    when length(c) = 6 then substr(c, 1, 3) || '-' || substr(c, 4, 3)
    else c
  end
  from (select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) as c) s
$$;

create or replace function preview_invite(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v invites%rowtype;
  v_name text;
begin
  select * into v from invites where code = normalise_code(p_code);
  if not found or v.expires_at < now() or v.uses >= v.max_uses then
    raise exception 'That code is not valid. Ask the studio owner for a new one.';
  end if;
  select name into v_name from studios where id = v.studio_id;
  return jsonb_build_object('studio_name', v_name, 'role', v.role);
end;
$$;

create or replace function request_join(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v invites%rowtype;
  v_request uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if current_member() is not null then
    raise exception 'You already belong to a studio';
  end if;

  select * into v from invites where code = normalise_code(p_code) for update;
  if not found or v.expires_at < now() or v.uses >= v.max_uses then
    raise exception 'That code is not valid. Ask the studio owner for a new one.';
  end if;

  -- One pending request at a time, wherever it was sent.
  update join_requests set status = 'cancelled'
  where user_id = auth.uid() and status = 'pending';

  insert into join_requests (studio_id, user_id, invite_code, display_name, role)
  values (v.studio_id, auth.uid(), v.code, trim(p_name), v.role)
  returning id into v_request;

  update invites set uses = uses + 1 where code = v.code;
  return v_request;
end;
$$;

create or replace function review_join_request(p_request uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  r join_requests%rowtype;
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
    insert into members (studio_id, user_id, display_name, role)
    values (r.studio_id, r.user_id, r.display_name, r.role);
  end if;

  update join_requests
  set status = case when p_approve then 'approved'::join_status else 'rejected'::join_status end,
      reviewed_at = now(),
      reviewed_by = current_member()
  where id = r.id;
end;
$$;

-- ---------------------------  the team  ---------------------------

create or replace function set_member_role(p_member uuid, p_role member_role)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then
    raise exception 'Only the studio owner can change roles';
  end if;
  if p_role = 'owner' then
    raise exception 'A studio has exactly one owner';
  end if;
  if p_member = current_member() then
    raise exception 'You cannot change your own role';
  end if;
  update members set role = p_role
  where id = p_member and studio_id = current_studio() and left_at is null;
  if not found then
    raise exception 'That person is not on your team';
  end if;
end;
$$;

create or replace function remove_member(p_member uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then
    raise exception 'Only the studio owner can remove people';
  end if;
  if p_member = current_member() then
    raise exception 'You cannot remove yourself';
  end if;
  update members set left_at = now()
  where id = p_member and studio_id = current_studio() and left_at is null;
  if not found then
    raise exception 'That person is not on your team';
  end if;
  -- Past shoots keep their crew; upcoming ones need re-staffing.
  delete from event_assignments a
  using events e
  where a.event_id = e.id and a.member_id = p_member and e.event_date >= current_date;
end;
$$;

create or replace function update_my_profile(p_display_name text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if current_member() is null then
    raise exception 'You are not on a studio team';
  end if;
  update members
  set display_name = trim(p_display_name),
      phone = nullif(trim(coalesce(p_phone, '')), '')
  where id = current_member();
end;
$$;

-- ----------------------------  events  ----------------------------

-- Owner only: the event and its price in one transaction, so there is never
-- an event without a finances row.
create or replace function save_event(
  p_id           uuid,
  p_title        text,
  p_type         event_type,
  p_status       event_status,
  p_event_date   date,
  p_start_time   time,
  p_end_time     time,
  p_location     text,
  p_client_id    uuid,
  p_delivery_due date,
  p_gallery_url  text,
  p_notes        text,
  p_price_paise  bigint
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := p_id;
begin
  if not is_owner() then
    raise exception 'Only the studio owner can create or edit events';
  end if;
  if coalesce(p_price_paise, 0) < 0 then
    raise exception 'The price cannot be negative';
  end if;

  if v_id is null then
    insert into events (studio_id, client_id, title, type, status, event_date, start_time, end_time,
                        location, delivery_due, gallery_url, notes, created_by)
    values (current_studio(), p_client_id, trim(p_title), p_type, p_status, p_event_date, p_start_time,
            p_end_time, nullif(trim(p_location), ''), p_delivery_due, nullif(trim(p_gallery_url), ''),
            nullif(trim(p_notes), ''), current_member())
    returning id into v_id;
  else
    update events set
      client_id = p_client_id, title = trim(p_title), type = p_type, status = p_status,
      event_date = p_event_date, start_time = p_start_time, end_time = p_end_time,
      location = nullif(trim(p_location), ''), delivery_due = p_delivery_due,
      gallery_url = nullif(trim(p_gallery_url), ''), notes = nullif(trim(p_notes), '')
    where id = v_id and studio_id = current_studio();
    if not found then
      raise exception 'That event no longer exists';
    end if;
  end if;

  insert into event_finances (event_id, studio_id, price_paise)
  values (v_id, current_studio(), coalesce(p_price_paise, 0))
  on conflict (event_id) do update set price_paise = excluded.price_paise;

  return v_id;
end;
$$;

-- The team's one way to move an event along.
--   shooter: booked -> shot, on a shoot they are assigned to
--   editor:  anywhere within shot / editing / delivered, and the gallery link
--   owner:   anything
create or replace function set_event_progress(p_event uuid, p_status event_status, p_gallery_url text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  e events%rowtype;
  v_role member_role := current_role_name();
begin
  select * into e from events where id = p_event for update;
  if not found or not can_see_event(p_event) then
    raise exception 'That event is not one of yours';
  end if;

  if v_role = 'shooter' then
    if not (e.status = 'booked' and p_status = 'shot') and p_status <> e.status then
      raise exception 'Shooters can only mark a booked shoot as shot';
    end if;
    if p_gallery_url is not null then
      raise exception 'Only editors and the owner can set the gallery link';
    end if;
  elsif v_role = 'editor' then
    if e.status not in ('shot', 'editing', 'delivered') or p_status not in ('shot', 'editing', 'delivered') then
      raise exception 'Editors can move an event between shot, editing and delivered';
    end if;
  end if;

  update events
  set status = p_status,
      gallery_url = coalesce(nullif(trim(p_gallery_url), ''), gallery_url)
  where id = p_event;
end;
$$;

create or replace function toggle_shot(p_item uuid, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_event uuid;
begin
  select event_id into v_event from shot_list_items where id = p_item;
  if v_event is null or not can_see_event(v_event) then
    raise exception 'That shot list is not one of yours';
  end if;
  update shot_list_items
  set done = p_done,
      done_by = case when p_done then current_member() end,
      done_at = case when p_done then now() end
  where id = p_item;
end;
$$;

-- --------------------------  grants  --------------------------
-- Supabase grants EXECUTE to PUBLIC by default; narrow every function to
-- signed-in users. Each one still checks its caller itself.

revoke execute on all functions in schema public from public, anon;
grant execute on function
  current_member(), current_studio(), current_role_name(), is_owner(), can_see_event(uuid),
  create_studio(text, text),
  create_invite(member_role, int, smallint),
  preview_invite(text),
  request_join(text, text),
  review_join_request(uuid, boolean),
  set_member_role(uuid, member_role),
  remove_member(uuid),
  update_my_profile(text, text),
  save_event(uuid, text, event_type, event_status, date, time, time, text, uuid, date, text, text, bigint),
  set_event_progress(uuid, event_status, text),
  toggle_shot(uuid, boolean)
to authenticated;

commit;
