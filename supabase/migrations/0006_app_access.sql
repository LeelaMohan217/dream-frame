-- Dream Frame -- what the app needs to talk to the database.
--
-- The Supabase project is created with "Grant API access to new tables
-- automatically" OFF, so nothing here relies on default grants: signed-in
-- users get table access explicitly, and anonymous callers get none. RLS
-- still decides which rows each of them sees.

begin;

-- ---------------------------  table access  ---------------------------

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------------------  phone numbers from sign-in  ---------------------
-- Everyone signs in with an SMS code, so auth.users.phone is their number
-- (stored as digits, e.g. 919845000000). Members start with it.

create or replace function auth_phone(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when nullif(u.phone, '') is null then null else '+' || ltrim(u.phone, '+') end
  from auth.users u where u.id = p_user
$$;

create or replace function create_studio(p_name text, p_display_name text, p_city text default null)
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

  insert into studios (name, city) values (trim(p_name), nullif(trim(coalesce(p_city, '')), ''))
  returning id into v_studio;
  insert into members (studio_id, user_id, display_name, phone, role)
  values (v_studio, auth.uid(), trim(p_display_name), auth_phone(auth.uid()), 'owner');

  return v_studio;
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
    insert into members (studio_id, user_id, display_name, phone, role)
    values (r.studio_id, r.user_id, r.display_name, auth_phone(r.user_id), r.role);
  end if;

  update join_requests
  set status = case when p_approve then 'approved'::join_status else 'rejected'::join_status end,
      reviewed_at = now(),
      reviewed_by = current_member()
  where id = r.id;
end;
$$;

-- ------------------------  waiting to join  ------------------------
-- The waiting screen names the studio and its owner, which RLS hides from
-- someone who is not a member yet. Only the caller's own pending request.

create or replace function my_join_request()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id,
    'name', r.display_name,
    'role', r.role,
    'studio_name', s.name,
    'owner_name', (select display_name from members m where m.studio_id = s.id and m.role = 'owner' and m.left_at is null limit 1)
  )
  from join_requests r join studios s on s.id = r.studio_id
  where r.user_id = auth.uid() and r.status = 'pending'
  order by r.requested_at desc
  limit 1
$$;

-- --------------------------  grants  --------------------------

revoke execute on all functions in schema public from public, anon;
grant execute on function
  current_member(), current_studio(), current_role_name(), is_owner(),
  can_see_event(uuid), can_see_function(uuid), can_see_deliverables(uuid), in_edit_queue(uuid), is_crew_on(uuid),
  split_is_valid(jsonb),
  create_studio(text, text, text),
  create_invite(member_role, int, smallint),
  preview_invite(text),
  request_join(text, text),
  review_join_request(uuid, boolean),
  set_member_role(uuid, member_role),
  remove_member(uuid),
  update_my_profile(text, text),
  set_event_progress(uuid, event_status, text),
  my_join_request(),
  mark_alerts_read(),
  save_event(uuid, text, event_type, event_status, text, uuid, date, text, text, bigint),
  confirm_booking(uuid, bigint, jsonb, bigint, text),
  record_payment(uuid, bigint, uuid, text, date),
  save_function(uuid, uuid, text, date, time, time, time, text, text, text, text, jsonb, jsonb, jsonb, text[]),
  assign_crew(uuid, jsonb, uuid),
  wrap_function(uuid, int, boolean, uuid),
  mark_backed_up(uuid),
  take_editing(uuid),
  toggle_shot(uuid, boolean),
  add_shot(uuid, text, uuid),
  set_deliverable_step(uuid, deliverable_step, uuid),
  set_deliverable_progress(uuid, int),
  mark_delivered(uuid, text)
to authenticated;

commit;
