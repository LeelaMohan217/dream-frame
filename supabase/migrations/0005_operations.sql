-- Dream Frame -- operations for functions, money and delivery.
--
-- One function per action in src/data/store.ts, so the screens keep the same
-- calls when the sample store is swapped for Supabase. Like 0003, each is
-- SECURITY DEFINER and checks its own caller.

begin;

-- -------------------------  helpers  -------------------------

-- Internal: not granted to anyone. Called from the functions below.
create or replace function log_activity(p_kind activity_kind, p_event uuid, p_function uuid, p_text text)
returns void language sql security definer set search_path = public as $$
  insert into activity_log (studio_id, event_id, function_id, actor_id, kind, text)
  values (current_studio(), p_event, p_function, current_member(), p_kind, p_text)
$$;

-- "Riya & Arjun · Haldi"
create or replace function function_label(p_function uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(c.name, e.title) || ' · ' || f.name
  from event_functions f join events e on e.id = f.event_id left join clients c on c.id = e.client_id
  where f.id = p_function
$$;

create or replace function event_label(p_event uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(c.name, e.title) from events e left join clients c on c.id = e.client_id where e.id = p_event
$$;

-- "₹1,50,000" -- Indian digit grouping, whole rupees.
create or replace function format_inr(p_paise bigint) returns text
language plpgsql immutable as $$
declare
  r text := (p_paise / 100)::text;
  head text;
  tail text;
begin
  if length(r) <= 3 then
    return '₹' || r;
  end if;
  tail := right(r, 3);
  head := left(r, length(r) - 3);
  head := regexp_replace(head, '(\d)(?=(\d\d)+$)', '\1,', 'g');
  return '₹' || head || ',' || tail;
end;
$$;

-- ----------------------------  studio  ----------------------------

drop function create_studio(text, text);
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
  insert into members (studio_id, user_id, display_name, role)
  values (v_studio, auth.uid(), trim(p_display_name), 'owner');

  return v_studio;
end;
$$;

create or replace function mark_alerts_read()
returns void language plpgsql security definer set search_path = public as $$
begin
  update members set alerts_read_at = now() where id = current_member();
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
  -- Past functions keep their crew; upcoming ones need re-staffing.
  delete from function_crew c
  using event_functions f
  where c.function_id = f.id and c.member_id = p_member and f.fn_date >= current_date;
  update event_functions set lead_id = null
  where lead_id = p_member and fn_date >= current_date;
  -- Unfinished edits go back in the queue.
  update deliverables set editor_id = null, step = 'not_started'
  where editor_id = p_member and step in ('not_started', 'editing');
end;
$$;

-- ---------------------------  bookings  ---------------------------

-- Owner only: the booking and its price in one transaction, so there is never
-- a booking without a finances row. Dates live on its functions.
drop function save_event(uuid, text, event_type, event_status, date, time, time, text, uuid, date, text, text, bigint);
create or replace function save_event(
  p_id           uuid,
  p_title        text,
  p_type         event_type,
  p_status       event_status,
  p_city         text,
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
    raise exception 'Only the studio owner can create or edit bookings';
  end if;
  if coalesce(p_price_paise, 0) < 0 then
    raise exception 'The price cannot be negative';
  end if;

  -- The app picks the id of a new booking itself (so it can open it at once,
  -- and so a retried save is harmless): an id we have not seen is an insert.
  if v_id is null or not exists (select 1 from events where id = v_id) then
    insert into events (id, studio_id, client_id, title, type, status, city, delivery_due, gallery_url, notes, created_by)
    values (coalesce(v_id, gen_random_uuid()), current_studio(), p_client_id, trim(p_title), p_type, p_status, nullif(trim(p_city), ''),
            p_delivery_due, nullif(trim(p_gallery_url), ''), nullif(trim(p_notes), ''), current_member())
    returning id into v_id;
    perform log_activity('booking', v_id, null, 'added ' || event_label(v_id) || case when p_status = 'inquiry' then ' as an inquiry' else '' end);
  else
    update events set
      client_id = p_client_id, title = trim(p_title), type = p_type, status = p_status,
      city = nullif(trim(p_city), ''), delivery_due = p_delivery_due,
      gallery_url = nullif(trim(p_gallery_url), ''), notes = nullif(trim(p_notes), '')
    where id = v_id and studio_id = current_studio();
    if not found then
      raise exception 'That booking no longer exists';
    end if;
  end if;

  insert into event_finances (event_id, studio_id, price_paise)
  values (v_id, current_studio(), coalesce(p_price_paise, 0))
  on conflict (event_id) do update set price_paise = excluded.price_paise;

  return v_id;
end;
$$;

-- An inquiry becomes a booking: the price, its split into milestones, and the
-- advance received against the first one. Amounts round to whole rupees and
-- the last milestone takes the remainder, so they always add up to the price.
create or replace function confirm_booking(p_event uuid, p_price_paise bigint, p_split jsonb, p_advance_paise bigint, p_method text)
returns void language plpgsql security definer set search_path = public as $$
declare
  e events%rowtype;
  v_n int;
  v_left bigint := p_price_paise;
  v_amount bigint;
  v_first uuid;
  v_id uuid;
  s record;
begin
  if not is_owner() then
    raise exception 'Only the studio owner can confirm bookings';
  end if;
  select * into e from events where id = p_event and studio_id = current_studio() for update;
  if not found then
    raise exception 'That booking no longer exists';
  end if;
  if e.status <> 'inquiry' then
    raise exception 'Only an inquiry can be confirmed';
  end if;
  if coalesce(p_price_paise, 0) <= 0 then
    raise exception 'Enter the price';
  end if;
  if not split_is_valid(p_split) then
    raise exception 'The payment split must add up to 100%%';
  end if;
  if coalesce(p_advance_paise, 0) < 0 or p_advance_paise > p_price_paise then
    raise exception 'The advance must be between zero and the price';
  end if;

  update events set status = 'booked' where id = p_event;
  insert into event_finances (event_id, studio_id, price_paise) values (p_event, e.studio_id, p_price_paise)
  on conflict (event_id) do update set price_paise = excluded.price_paise;

  delete from payment_milestones m
  where m.event_id = p_event and not exists (select 1 from payments p where p.milestone_id = m.id);

  v_n := jsonb_array_length(p_split);
  for s in select value, ordinality from jsonb_array_elements(p_split) with ordinality loop
    if s.ordinality = v_n then
      v_amount := v_left;
    else
      v_amount := round(p_price_paise * (s.value->>'pct')::int / 100.0 / 100) * 100;
    end if;
    v_left := v_left - v_amount;
    if v_amount > 0 then
      insert into payment_milestones (event_id, studio_id, label, amount_paise, due_text, sort_order)
      values (p_event, e.studio_id, trim(s.value->>'label'), v_amount,
              case when s.value->>'label' ilike '%deliver%' then 'With the photos' end, s.ordinality)
      returning id into v_id;
      v_first := coalesce(v_first, v_id);
    end if;
  end loop;

  if coalesce(p_advance_paise, 0) > 0 then
    insert into payments (studio_id, event_id, milestone_id, amount_paise, method, note)
    values (e.studio_id, p_event, v_first, p_advance_paise, p_method, 'Advance');
  end if;

  perform log_activity('booking', p_event, null, 'booked ' || event_label(p_event));
end;
$$;

create or replace function record_payment(p_event uuid, p_amount_paise bigint, p_milestone uuid, p_method text, p_paid_on date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_balance bigint;
  v_id uuid;
begin
  if not is_owner() then
    raise exception 'Only the studio owner can record payments';
  end if;
  if coalesce(p_amount_paise, 0) <= 0 then
    raise exception 'Enter the amount received';
  end if;
  select balance_paise into v_balance from event_balances where event_id = p_event and studio_id = current_studio();
  if v_balance is null then
    raise exception 'That booking no longer exists';
  end if;
  if p_amount_paise > v_balance then
    raise exception 'That is more than the % still due', format_inr(v_balance);
  end if;
  if coalesce(p_paid_on, current_date) > current_date then
    raise exception 'A payment cannot be in the future';
  end if;

  insert into payments (studio_id, event_id, milestone_id, amount_paise, method, paid_on)
  values (current_studio(), p_event, p_milestone, p_amount_paise, p_method, coalesce(p_paid_on, current_date))
  returning id into v_id;

  perform log_activity('payment', p_event, null, 'recorded ' || format_inr(p_amount_paise) || ' from ' || event_label(p_event));
  return v_id;
end;
$$;

-- ---------------------------  functions  ---------------------------

create or replace function save_function(
  p_id          uuid,
  p_event       uuid,
  p_name        text,
  p_date        date,
  p_start       time,
  p_end         time,
  p_call_time   time,
  p_venue       text,
  p_address     text,
  p_parking     text,
  p_dress       text,
  p_run_of_show jsonb,
  p_contacts    jsonb,
  p_notes       jsonb,
  p_gear        text[]
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := p_id;
begin
  if not is_owner() then
    raise exception 'Only the studio owner can plan functions';
  end if;

  if v_id is null or not exists (select 1 from event_functions where id = v_id) then
    insert into event_functions (id, event_id, studio_id, name, fn_date, start_time, end_time, call_time, venue,
                                 address, parking, dress, run_of_show, contacts, notes, gear)
    values (coalesce(v_id, gen_random_uuid()), p_event, current_studio(), trim(p_name), p_date, p_start, p_end, p_call_time,
            coalesce(nullif(trim(p_venue), ''), 'TBD'), nullif(trim(p_address), ''), nullif(trim(p_parking), ''),
            nullif(trim(p_dress), ''), coalesce(p_run_of_show, '[]'), coalesce(p_contacts, '[]'),
            coalesce(p_notes, '[]'), coalesce(p_gear, '{}'))
    returning id into v_id;
  else
    update event_functions set
      name = trim(p_name), fn_date = p_date, start_time = p_start, end_time = p_end, call_time = p_call_time,
      venue = coalesce(nullif(trim(p_venue), ''), 'TBD'), address = nullif(trim(p_address), ''),
      parking = nullif(trim(p_parking), ''), dress = nullif(trim(p_dress), ''),
      run_of_show = coalesce(p_run_of_show, '[]'), contacts = coalesce(p_contacts, '[]'),
      notes = coalesce(p_notes, '[]'), gear = coalesce(p_gear, '{}')
    where id = v_id and event_id = p_event and studio_id = current_studio();
    if not found then
      raise exception 'That function no longer exists';
    end if;
  end if;
  return v_id;
end;
$$;

-- Replaces a function's crew. p_crew: [{"member_id": uuid, "job": text}].
-- The lead must be on the crew; it defaults to the first person.
create or replace function assign_crew(p_function uuid, p_crew jsonb, p_lead uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  f event_functions%rowtype;
  v_lead uuid;
begin
  if not is_owner() then
    raise exception 'Only the studio owner can assign crew';
  end if;
  select * into f from event_functions where id = p_function and studio_id = current_studio() for update;
  if not found then
    raise exception 'That function no longer exists';
  end if;
  if jsonb_typeof(p_crew) <> 'array' then
    raise exception 'Crew must be a list';
  end if;

  delete from function_crew where function_id = p_function;
  insert into function_crew (function_id, member_id, studio_id, job)
  select p_function, (c->>'member_id')::uuid, f.studio_id, nullif(trim(c->>'job'), '')
  from jsonb_array_elements(p_crew) c;

  v_lead := coalesce(p_lead, (select (p_crew->0->>'member_id')::uuid));
  if v_lead is not null and not exists (select 1 from function_crew where function_id = p_function and member_id = v_lead) then
    raise exception 'The lead must be on the crew';
  end if;
  update event_functions set lead_id = v_lead where id = p_function;
end;
$$;

-- Internal: a wrapped function goes to an editor. The booking's first
-- unstarted, unassigned deliverable becomes their job, and the booking moves
-- to editing.
create or replace function hand_to_editor(p_function uuid, p_editor uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_event uuid;
  d deliverables%rowtype;
begin
  update event_functions set editor_id = p_editor where id = p_function returning event_id into v_event;

  select * into d from deliverables
  where event_id = v_event and step = 'not_started' and editor_id is null
  order by sort_order, due_on limit 1 for update;
  if found then
    update deliverables set
      editor_id = p_editor,
      step = 'editing',
      progress_done = 0,
      progress_total = coalesce(progress_total, nullif(substring(coalesce(detail, '') from '\d+'), '')::int, 100)
    where id = d.id;
  end if;

  update events set status = 'editing' where id = v_event and status = 'shot';
end;
$$;

-- The crew finishes a function: how many cards, whether they are already
-- backed up, and optionally which editor gets the footage. When every
-- function of a booked booking is wrapped, the booking becomes shot.
create or replace function wrap_function(p_function uuid, p_cards int, p_backed_up boolean default false, p_editor uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  f event_functions%rowtype;
begin
  select * into f from event_functions where id = p_function for update;
  if not found or f.studio_id is distinct from current_studio() or not (is_owner() or is_crew_on(p_function)) then
    raise exception 'Only the crew on this function can wrap it';
  end if;
  if exists (select 1 from events where id = f.event_id and status in ('inquiry', 'cancelled')) then
    raise exception 'This booking is not confirmed';
  end if;

  update event_functions
  set wrapped_at = coalesce(wrapped_at, now()), wrap_cards = p_cards, backed_up = backed_up or p_backed_up
  where id = p_function;

  if f.wrapped_at is null then
    perform log_activity('shot', f.event_id, p_function, 'marked ' || function_label(p_function) || ' as shot');
  end if;

  update events e set status = 'shot'
  where e.id = f.event_id and e.status = 'booked'
    and not exists (select 1 from event_functions x where x.event_id = e.id and x.wrapped_at is null);

  if p_editor is not null and f.editor_id is null then
    if not exists (select 1 from members where id = p_editor and studio_id = f.studio_id and role = 'editor' and left_at is null) then
      raise exception 'Only a current editor can take the footage';
    end if;
    perform hand_to_editor(p_function, p_editor);
  end if;
end;
$$;

-- The cards from a wrapped function are safely copied; they can be formatted.
create or replace function mark_backed_up(p_function uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  f event_functions%rowtype;
begin
  select * into f from event_functions where id = p_function for update;
  if not found or f.studio_id is distinct from current_studio()
     or not (is_owner() or is_crew_on(p_function) or coalesce(f.editor_id = current_member(), false)) then
    raise exception 'That function is not one of yours';
  end if;
  if f.wrapped_at is null then
    raise exception 'Wrap the function first';
  end if;
  update event_functions set backed_up = true where id = p_function;
end;
$$;

-- An editor picks up a wrapped function nobody has taken.
create or replace function take_editing(p_function uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  f event_functions%rowtype;
begin
  if current_role_name() is distinct from 'editor' then
    raise exception 'Only editors can take editing work';
  end if;
  select * into f from event_functions where id = p_function for update;
  if not found or not can_see_function(p_function) then
    raise exception 'That function is not one of yours';
  end if;
  if f.wrapped_at is null then
    raise exception 'That function has not been shot yet';
  end if;
  if f.editor_id is not null and f.editor_id <> current_member() then
    raise exception 'Someone else is already editing this';
  end if;

  perform hand_to_editor(p_function, current_member());
  perform log_activity('editing', f.event_id, p_function, 'started editing ' || function_label(p_function));
end;
$$;

-- --------------------------  shot lists  --------------------------

drop function toggle_shot(uuid, boolean);
create or replace function toggle_shot(p_item uuid, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_function uuid;
begin
  select function_id into v_function from shot_list_items where id = p_item;
  if v_function is null or not can_see_function(v_function) or not (is_owner() or is_crew_on(v_function)) then
    raise exception 'That shot list is not one of yours';
  end if;
  update shot_list_items
  set done = p_done,
      done_by = case when p_done then current_member() end,
      done_at = case when p_done then now() end
  where id = p_item;
end;
$$;

-- p_id: the app may pick the new item's id, so it can be ticked at once.
create or replace function add_shot(p_function uuid, p_text text, p_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not can_see_function(p_function) or not (is_owner() or is_crew_on(p_function)) then
    raise exception 'That shot list is not one of yours';
  end if;
  insert into shot_list_items (id, function_id, studio_id, text, sort_order)
  select coalesce(p_id, gen_random_uuid()), p_function, current_studio(), trim(p_text), coalesce(max(sort_order), 0) + 1
  from shot_list_items where function_id = p_function
  returning id into v_id;
  return v_id;
end;
$$;

-- -------------------------  deliverables  -------------------------

-- owner:  any step, and can hand the work to any editor.
-- editor: start (claims it if nobody has), send for review, only their own.
create or replace function set_deliverable_step(p_deliverable uuid, p_step deliverable_step, p_editor uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  d deliverables%rowtype;
begin
  select * into d from deliverables where id = p_deliverable for update;
  if not found or not can_see_deliverables(d.event_id) then
    raise exception 'That work is not one of yours';
  end if;
  if p_step = 'delivered' then
    raise exception 'Use mark_delivered to deliver';
  end if;

  if is_owner() then
    if p_editor is not null and not exists (
      select 1 from members where id = p_editor and studio_id = d.studio_id and role = 'editor' and left_at is null
    ) then
      raise exception 'Only a current editor can take this work';
    end if;
    update deliverables
    set step = p_step, editor_id = coalesce(p_editor, editor_id), delivered_on = null
    where id = p_deliverable;
    return;
  end if;

  if d.editor_id is not null and d.editor_id <> current_member() then
    raise exception 'Someone else is editing this';
  end if;
  if p_editor is not null and p_editor <> current_member() then
    raise exception 'Only the owner can hand work to someone else';
  end if;
  if p_step not in ('editing', 'review') or d.step = 'delivered' then
    raise exception 'Editors can start work and send it for review';
  end if;

  update deliverables
  set step = p_step,
      editor_id = current_member(),
      progress_total = coalesce(progress_total, nullif(substring(coalesce(detail, '') from '\d+'), '')::int, 100)
  where id = p_deliverable;

  if d.step = 'not_started' and p_step = 'editing' then
    update events set status = 'editing' where id = d.event_id and status = 'shot';
    perform log_activity('editing', d.event_id, null, 'started editing ' || event_label(d.event_id) || ' · ' || d.title);
  end if;
end;
$$;

create or replace function set_deliverable_progress(p_deliverable uuid, p_done int)
returns void language plpgsql security definer set search_path = public as $$
declare
  d deliverables%rowtype;
begin
  select * into d from deliverables where id = p_deliverable for update;
  if not found or not can_see_deliverables(d.event_id) or not (is_owner() or coalesce(d.editor_id = current_member(), false)) then
    raise exception 'That work is not one of yours';
  end if;
  update deliverables
  set progress_done = greatest(0, least(coalesce(progress_total, p_done), p_done))
  where id = p_deliverable;
end;
$$;

-- Hands one deliverable to the client. When the last one goes, the booking is
-- delivered. The gallery link, if given, goes on the booking.
create or replace function mark_delivered(p_deliverable uuid, p_gallery_url text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  d deliverables%rowtype;
begin
  select * into d from deliverables where id = p_deliverable for update;
  if not found or not can_see_deliverables(d.event_id) or not (is_owner() or coalesce(d.editor_id = current_member(), false)) then
    raise exception 'That work is not one of yours';
  end if;
  if d.step = 'delivered' then
    return;
  end if;

  update deliverables
  set step = 'delivered', delivered_on = current_date, progress_done = coalesce(progress_total, progress_done)
  where id = p_deliverable;

  update events
  set gallery_url = coalesce(nullif(trim(p_gallery_url), ''), gallery_url)
  where id = d.event_id;

  if not exists (select 1 from deliverables where event_id = d.event_id and step <> 'delivered') then
    update events set status = 'delivered', delivered_on = current_date, delivery_due = null
    where id = d.event_id and status <> 'cancelled';
  end if;

  perform log_activity('delivered', d.event_id, null, 'delivered ' || event_label(d.event_id) || ' · ' || d.title);
end;
$$;

-- --------------------------  grants  --------------------------

revoke execute on all functions in schema public from public, anon;
grant execute on function
  current_member(), current_studio(), current_role_name(), is_owner(),
  can_see_event(uuid), can_see_function(uuid), can_see_deliverables(uuid), in_edit_queue(uuid), is_crew_on(uuid),
  split_is_valid(jsonb),  -- the packages CHECK runs as the inserting user
  create_studio(text, text, text),
  mark_alerts_read(),
  remove_member(uuid),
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
