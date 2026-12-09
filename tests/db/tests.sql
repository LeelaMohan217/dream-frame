-- Access-control tests. Each block runs as a real signed-in user (role
-- `authenticated` with auth.uid() set), so RLS and the function checks are
-- exercised exactly as the app hits them.

\set QUIET on
set client_min_messages = warning;

create schema t;
grant usage on schema t to authenticated, anon;

create function t.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
end;
$$;

create function t.ok(p_name text, p_cond boolean) returns void language plpgsql as $$
begin
  if p_cond is not true then
    raise exception 'FAIL: %', p_name;
  end if;
  raise notice 'PASS  %', p_name;
end;
$$;

-- Runs a statement that must fail, optionally with a given message fragment.
create function t.fails(p_name text, p_sql text, p_fragment text default null) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if p_fragment is null or sqlerrm ilike '%' || p_fragment || '%' then
      raise notice 'PASS  %', p_name;
      return;
    end if;
    raise exception 'FAIL: % (wrong error: %)', p_name, sqlerrm;
  end;
  raise exception 'FAIL: % (no error)', p_name;
end;
$$;

create table t.ids (k text primary key, v uuid);
grant all on all functions in schema t to authenticated;
grant all on t.ids to authenticated;
create function t.id(k text) returns uuid language sql stable as $$ select v from t.ids where ids.k = $1 $$;
grant execute on function t.id(text) to authenticated;

set client_min_messages = notice;

insert into auth.users (id, email, phone) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@x', '919845000000'),
  ('00000000-0000-0000-0000-00000000000b', 'shooter@x', '919900011111'),
  ('00000000-0000-0000-0000-00000000000c', 'editor@x', null),
  ('00000000-0000-0000-0000-00000000000d', 'rival@x', null),
  ('00000000-0000-0000-0000-00000000000e', 'stranger@x', null);

set role authenticated;

-- ------------------------------------------------ owner sets up a studio
select t.as_user('00000000-0000-0000-0000-00000000000a');
insert into t.ids values ('studio', create_studio('Dream Frame Studio', 'Asha'));
select t.ok('owner is owner', is_owner());
select t.ok('the owner starts with their sign-in phone',
  (select phone from members where id = current_member()) = '+919845000000');
select t.fails('cannot create a second studio', $$select create_studio('Again', 'Asha')$$, 'already belong');

insert into t.ids values ('client', (select id from (
  select gen_random_uuid() as id) s));
insert into clients (id, studio_id, name, phone) values (t.id('client'), t.id('studio'), 'Riya & Arjun', '98450 00000');

insert into t.ids values ('wedding', save_event(null, 'Riya & Arjun Wedding', 'wedding', 'booked',
  'Bengaluru', t.id('client'), current_date + 40, null, 'Muhurtham 7:12pm', 4500000));
insert into t.ids values ('gala', save_event(null, 'Corporate Gala', 'corporate', 'shot',
  'Bengaluru', null, current_date + 7, null, null, 1500000));
insert into t.ids values ('portrait', save_event(null, 'Solo portrait', 'portrait', 'booked',
  null, null, null, null, null, 500000));

-- A wedding over two functions; the gala and portrait over one each.
insert into t.ids values ('haldi', save_function(null, t.id('wedding'), 'Haldi', current_date + 9, '09:00', '12:00', '08:15',
  'Prestige Villa', null, null, 'Yellow', '[]', '[]', '[]', '{}'));
insert into t.ids values ('ceremony', save_function(null, t.id('wedding'), 'Wedding', current_date + 10, '18:00', '01:00', '17:00',
  'Bengaluru Palace', 'Grand Ballroom', 'Gate 3', null,
  '[{"time": "19:12", "title": "Muhurtham"}]', '[{"name": "Nisha", "role": "Planner", "phone": "+91 90080 55555"}]',
  '[{"text": "No flash during the pheras", "important": true}]', '{"2 bodies", "70-200"}'));
insert into t.ids values ('gala_fn', save_function(null, t.id('gala'), 'Annual gala', current_date - 3, '18:00', '22:00', null,
  'Taj', null, null, null, null, null, null, null));
insert into t.ids values ('portrait_fn', save_function(null, t.id('portrait'), 'Portraits', current_date + 2, '08:00', '10:00', null,
  'Lalbagh', null, null, null, null, null, null, null));
insert into t.ids values ('picked', '11111111-2222-4333-8444-555555555555');
select save_event(t.id('picked'), 'Picked id', 'family', 'inquiry', null, null, null, null, null, 0);
select t.ok('a new booking keeps the id the app chose', exists (select 1 from events where id = t.id('picked')));
select save_event(t.id('picked'), 'Picked id, renamed', 'family', 'inquiry', null, null, null, null, null, 0);
select t.ok('saving the same id again updates it',
  (select count(*) = 1 and min(title) = 'Picked id, renamed' from events where id = t.id('picked')));
select t.ok('a function may run past midnight',
  (select end_time < start_time from event_functions where id = t.id('ceremony')));
select t.fails('a call sheet list must be a list', $$select save_function(null, t.id('wedding'), 'Bad', current_date, '09:00', '10:00',
  null, null, null, null, null, '{}', null, null, null)$$);

insert into payments (studio_id, event_id, amount_paise, note) values (t.id('studio'), t.id('wedding'), 1500000, 'Advance');
select t.ok('balance view computes balance',
  (select balance_paise from event_balances where event_id = t.id('wedding')) = 3000000);

insert into shot_list_items (function_id, studio_id, text) values (t.id('ceremony'), t.id('studio'), 'Varmala');
insert into t.ids values ('shot', (select id from shot_list_items where text = 'Varmala'));
insert into t.ids values ('haldi_shot', add_shot(t.id('haldi'), 'Haldi bowls'));

select t.fails('negative price is rejected', $$select save_event(null, 'Bad', 'other', 'inquiry',
  null, null, null, null, null, -1)$$, 'negative');

-- money: confirm an inquiry with a split, take part payments, add an extra
insert into t.ids values ('inquiry', save_event(null, 'Aarav turns 1', 'birthday', 'inquiry',
  'Bengaluru', null, null, null, null, 0));
select t.fails('a split must add up to 100',
  $$select confirm_booking(t.id('inquiry'), 4500000, '[{"label": "Advance", "pct": 50}, {"label": "Delivery", "pct": 40}]', 0, 'UPI')$$, '100%');
select confirm_booking(t.id('inquiry'), 4500001,
  '[{"label": "Advance", "pct": 33}, {"label": "Party day", "pct": 45}, {"label": "Delivery", "pct": 22}]', 1485000, 'UPI');
select t.ok('confirming books the inquiry', (select status from events where id = t.id('inquiry')) = 'booked');
select t.ok('milestones add up to the price exactly',
  (select sum(amount_paise) from payment_milestones where event_id = t.id('inquiry')) = 4500001);
select t.ok('milestones round to whole rupees except the last',
  (select array_agg(amount_paise order by sort_order) from payment_milestones where event_id = t.id('inquiry'))
    = array[1485000, 2025000, 990001]::bigint[]);
select t.ok('the advance pays the first milestone',
  (select paid_on = current_date from milestone_status where event_id = t.id('inquiry') and sort_order = 1));
select t.fails('only an inquiry can be confirmed',
  $$select confirm_booking(t.id('inquiry'), 100, '[{"label": "All", "pct": 100}]', 0, 'UPI')$$, 'Only an inquiry');

insert into t.ids values ('m_day', (select id from payment_milestones where event_id = t.id('inquiry') and sort_order = 2));
select t.ok('owner records a payment', record_payment(t.id('inquiry'), 1000000, t.id('m_day'), 'Cash') is not null);
select t.ok('a part payment leaves the milestone open',
  (select remaining_paise = 1025000 and paid_on is null from milestone_status where id = t.id('m_day')));
select t.ok('the payment is logged in rupees',
  exists (select 1 from activity_log where kind = 'payment' and text = 'recorded ₹10,000 from Aarav turns 1'));
select t.fails('cannot take more than is due',
  $$select record_payment(t.id('inquiry'), 9999999, null, 'Cash')$$, 'more than the ₹20,150');
select t.fails('an unknown payment method is rejected',
  $$select record_payment(t.id('inquiry'), 100, null, 'Cheque')$$, 'method');
select t.fails('a milestone from another booking is rejected',
  $$select record_payment(t.id('wedding'), 100, t.id('m_day'), 'UPI')$$, 'different booking');
insert into event_extras (event_id, studio_id, label, amount_paise) values (t.id('inquiry'), t.id('studio'), 'Extra album copy', 1200000);
select t.ok('extras raise the balance',
  (select balance_paise from event_balances where event_id = t.id('inquiry')) = 4500001 - 2485000 + 1200000);

insert into packages (studio_id, name, price_paise, split, includes) values
  (t.id('studio'), 'Wedding · Full', 45000000, '[{"label": "Advance", "pct": 33}, {"label": "Wedding day", "pct": 45}, {"label": "Delivery", "pct": 22}]', '{"500 edited photos"}');
select t.ok('owner keeps packages', (select count(*) from packages) = 1);
select t.fails('a package split must add up to 100',
  $$insert into packages (studio_id, name, price_paise, split) values (t.id('studio'), 'Bad', 1, '[{"label": "Advance", "pct": 30}]')$$);

-- deliverables on the wedding
insert into deliverables (event_id, studio_id, kind, title, detail, due_on, sort_order) values
  (t.id('wedding'), t.id('studio'), 'photos', 'Edited photos', '500 photos', current_date + 34, 1),
  (t.id('wedding'), t.id('studio'), 'film', 'Highlight film', '4 min', current_date + 48, 2);
insert into t.ids select 'photos', id from deliverables where title = 'Edited photos';
insert into t.ids select 'film', id from deliverables where title = 'Highlight film';

-- invites
insert into t.ids values ('inv_shooter', null), ('inv_editor', null);
create temp table codes (role text, code text);
insert into codes values ('shooter', create_invite('shooter')), ('editor', create_invite('editor', 7, 2::smallint));
select t.fails('cannot invite an owner', $$select create_invite('owner')$$, 'shooters and editors');

-- ------------------------------------------------ team members join
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('preview shows studio + role',
  (select preview_invite(lower(replace(code, '-', ''))) from codes where role = 'shooter')
    = '{"role": "shooter", "studio_name": "Dream Frame Studio"}'::jsonb);
select request_join((select code from codes where role = 'shooter'), 'Kiran');
select t.ok('pending member sees no events yet', (select count(*) from events) = 0);
select t.ok('requester sees own request', (select count(*) from join_requests) = 1);
select t.ok('the waiting screen learns the studio and owner',
  (select my_join_request() ->> 'studio_name' = 'Dream Frame Studio' and my_join_request() ->> 'owner_name' = 'Asha'));
select t.fails('used-up code is refused', $$select preview_invite((select code from codes where role = 'shooter'))$$, 'not valid');

select t.as_user('00000000-0000-0000-0000-00000000000c');
select request_join((select code from codes where role = 'editor'), 'Meera');

select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.fails('a requester cannot approve themselves',
  $$select review_join_request((select id from join_requests limit 1), true)$$, 'Only the studio owner');

select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.ok('owner sees both requests', (select count(*) from join_requests where status = 'pending') = 2);
select review_join_request(id, true) from join_requests where status = 'pending';
insert into t.ids select 'm_shooter', id from members where display_name = 'Kiran';
insert into t.ids select 'm_editor', id from members where display_name = 'Meera';
select t.ok('an approved member gets their sign-in phone',
  (select phone from members where id = t.id('m_shooter')) = '+919900011111');

-- The gala crew wraps up and hands the footage straight to the editor.
select wrap_function(t.id('gala_fn'), 2, true, t.id('m_editor'));
select t.ok('wrapping with an editor hands the footage over',
  (select editor_id from event_functions where id = t.id('gala_fn')) = t.id('m_editor')
  and (select status from events where id = t.id('gala')) = 'editing');
select t.fails('only an editor can take the footage',
  $$select wrap_function(t.id('portrait_fn'), 1, true, t.id('m_shooter'))$$, 'current editor');

-- The shooter works the ceremony only, not the Haldi.
select assign_crew(t.id('ceremony'), jsonb_build_array(
  jsonb_build_object('member_id', current_member(), 'job', 'Photo · rituals'),
  jsonb_build_object('member_id', t.id('m_shooter'), 'job', 'Photo · candids')));
select assign_crew(t.id('haldi'), jsonb_build_array(jsonb_build_object('member_id', current_member())));
select t.ok('lead defaults to the first crew member',
  (select lead_id from event_functions where id = t.id('ceremony')) = current_member());
select t.fails('the lead must be on the crew',
  $$select assign_crew(t.id('haldi'), '[]', t.id('m_shooter'))$$, 'lead must be on the crew');
-- Crewed on an inquiry: still hidden until it is booked.
insert into t.ids values ('maybe', save_event(null, 'Maybe wedding', 'wedding', 'inquiry', null, null, null, null, null, 0));
insert into t.ids values ('maybe_fn', save_function(null, t.id('maybe'), 'Wedding', current_date + 60, '10:00', '14:00', null,
  null, null, null, null, null, null, null, null));
select assign_crew(t.id('maybe_fn'), jsonb_build_array(jsonb_build_object('member_id', t.id('m_shooter'))));
select t.fails('an outsider cannot be crewed',
  $$select assign_crew(t.id('haldi'), jsonb_build_array(jsonb_build_object('member_id', gen_random_uuid())))$$, 'current team members');

-- ------------------------------------------------ a rival studio
select t.as_user('00000000-0000-0000-0000-00000000000d');
insert into t.ids values ('rival_studio', create_studio('Rival Clicks', 'Vik'));
select t.ok('rival sees none of our events', (select count(*) from events) = 0);
select t.ok('rival sees none of our clients', (select count(*) from clients) = 0);
select t.ok('rival sees none of our team', (select count(*) from members) = 1);
select t.fails('rival cannot attach a payment to our event',
  $$insert into payments (studio_id, event_id, amount_paise) values (t.id('rival_studio'), t.id('wedding'), 100)$$);
select t.fails('rival cannot assign themselves to our shoot',
  $$insert into function_crew (function_id, member_id, studio_id) values (t.id('ceremony'), current_member(), t.id('rival_studio'))$$);
select t.fails('rival cannot use assign_crew on our function',
  $$select assign_crew(t.id('ceremony'), jsonb_build_array(jsonb_build_object('member_id', current_member())))$$, 'no longer exists');
select t.fails('rival cannot wrap our function', $$select wrap_function(t.id('ceremony'), 4)$$, 'Only the crew');
select t.ok('rival sees none of our functions', (select count(*) from event_functions) = 0);
select t.ok('rival sees none of our activity', (select count(*) from activity_log) = 0);
select t.fails('rival cannot move our event', $$select set_event_progress(t.id('wedding'), 'cancelled')$$, 'not one of yours');

-- ------------------------------------------------ shooter
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('shooter sees only the assigned shoot',
  (select array_agg(title) from events) = array['Riya & Arjun Wedding']);
select t.ok('shooter sees that shoot''s client', (select count(*) from clients) = 1);
select t.ok('shooter sees no prices', (select count(*) from event_finances) = 0);
select t.ok('shooter sees no payments', (select count(*) from payments) = 0);
select t.ok('shooter sees no balances', (select count(*) from event_balances) = 0);
select t.ok('shooter sees only their own function',
  (select array_agg(name) from event_functions) = array['Wedding']);
select t.ok('shooter sees that function''s crew', (select count(*) from function_crew) = 2);
select t.ok('shooter sees only their function''s shot list', (select count(*) from shot_list_items) = 1);
select t.fails('shooter cannot tick a shot on another function', $$select toggle_shot(t.id('haldi_shot'), true)$$, 'not one of yours');
select t.fails('shooter cannot wrap a function they are not on', $$select wrap_function(t.id('haldi'), 2)$$, 'Only the crew');
select t.fails('shooter cannot mark backups on a function they are not on', $$select mark_backed_up(t.id('haldi'))$$, 'not one of yours');
select t.fails('shooter cannot reassign crew', $$select assign_crew(t.id('ceremony'), '[]')$$, 'Only the studio owner');
select t.ok('shooter sees no milestones', (select count(*) from payment_milestones) = 0);
select t.ok('shooter sees no milestone status', (select count(*) from milestone_status) = 0);
select t.ok('shooter sees no extras', (select count(*) from event_extras) = 0);
select t.ok('shooter sees no packages', (select count(*) from packages) = 0);
select t.ok('shooter sees no deliverables', (select count(*) from deliverables) = 0);
select t.ok('shooter sees no payment activity', not exists (select 1 from activity_log where kind = 'payment'));
select toggle_shot(t.id('shot'), true);
select t.ok('shooter can tick a shot', (select done from shot_list_items where id = t.id('shot')));
select t.fails('shooter cannot rename a shot (RLS)',
  $q$do $x$ begin update shot_list_items set text = 'x'; if not found then raise exception 'blocked'; end if; end $x$$q$);
select t.fails('shooter cannot edit the event directly',
  $q$do $x$ begin update events set title = 'x'; if not found then raise exception 'blocked'; end if; end $x$$q$);
select t.fails('shooter cannot use save_event',
  $$select save_event(t.id('wedding'), 'x', 'wedding', 'booked', null, null, null, null, null, 0)$$, 'Only the studio owner');
select t.fails('shooter cannot record a payment', $$select record_payment(t.id('wedding'), 100, null, 'Cash')$$, 'Only the studio owner');
select t.fails('shooter cannot cancel a shoot', $$select set_event_progress(t.id('wedding'), 'cancelled')$$, 'Shooters can only');
select t.fails('shooter cannot touch an unassigned shoot', $$select set_event_progress(t.id('portrait'), 'shot')$$, 'not one of yours');
select t.fails('shooter cannot invite', $$select create_invite('shooter')$$, 'Only the studio owner');
select wrap_function(t.id('ceremony'), 6);
select t.ok('wrapping one of two functions keeps the booking booked',
  (select status from events where id = t.id('wedding')) = 'booked');
select t.ok('the wrap is logged', exists (select 1 from activity_log where kind = 'shot' and text like '%Wedding as shot'));
select mark_backed_up(t.id('ceremony'));
select t.ok('shooter backed up the cards', (select backed_up from event_functions where id = t.id('ceremony')));

-- The owner wraps the Haldi; now every function is shot.
select t.as_user('00000000-0000-0000-0000-00000000000a');
select wrap_function(t.id('haldi'), 3, true);
select t.ok('the last wrap makes the booking shot', (select status from events where id = t.id('wedding')) = 'shot');

select t.as_user('00000000-0000-0000-0000-00000000000b');

-- ------------------------------------------------ editor
select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('editor sees the post-production queue only',
  (select array_agg(title order by title) from events) = array['Corporate Gala', 'Riya & Arjun Wedding']);
select t.ok('editor sees no prices', (select count(*) from event_finances) = 0);
select set_event_progress(t.id('gala'), 'editing');
select set_event_progress(t.id('gala'), 'delivered', 'https://gallery.example/gala');
select t.ok('editor delivered with a gallery link',
  (select gallery_url from events where id = t.id('gala')) = 'https://gallery.example/gala');
select t.fails('editor cannot cancel', $$select set_event_progress(t.id('gala'), 'cancelled')$$, 'Editors can');
select t.ok('editor sees every function of a queue booking',
  (select count(*) from event_functions where event_id = t.id('wedding')) = 2);
select t.ok('editor sees the queue''s deliverables', (select count(*) from deliverables where event_id = t.id('wedding')) = 2);
select t.ok('editor sees no milestones', (select count(*) from payment_milestones) = 0);
select t.ok('editor sees no payment activity', not exists (select 1 from activity_log where kind = 'payment'));
select t.fails('editor cannot tick shots', $$select toggle_shot(t.id('shot'), false)$$, 'not one of yours');

select take_editing(t.id('ceremony'));
select t.ok('taking a function claims the first deliverable',
  (select step = 'editing' and editor_id = current_member() and progress_total = 500
   from deliverables where id = t.id('photos')));
select t.ok('taking editing moves the booking to editing', (select status from events where id = t.id('wedding')) = 'editing');
select set_deliverable_progress(t.id('photos'), 9999);
select t.ok('progress is clamped to the total', (select progress_done from deliverables where id = t.id('photos')) = 500);
select set_deliverable_step(t.id('photos'), 'review');
select t.fails('editor cannot hand work to someone else',
  $$select set_deliverable_step(t.id('film'), 'editing', t.id('m_shooter'))$$, 'Only the owner');
select t.fails('editor cannot deliver someone else''s work', $$select mark_delivered(t.id('film'))$$, 'not one of yours');
select mark_delivered(t.id('photos'), 'https://gallery.example/riya');
select t.ok('one of two delivered keeps the booking in editing',
  (select status from events where id = t.id('wedding')) = 'editing');
select set_deliverable_step(t.id('film'), 'editing');
select mark_delivered(t.id('film'));
select t.ok('the last delivery delivers the booking',
  (select status = 'delivered' and delivered_on = current_date and gallery_url = 'https://gallery.example/riya'
   from events where id = t.id('wedding')));

select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('shooter still sees no deliverables after delivery', (select count(*) from deliverables) = 0);

-- ------------------------------------------------ days away
select t.as_user('00000000-0000-0000-0000-00000000000c');
insert into member_away (member_id, studio_id, from_date, to_date, reason)
values (current_member(), current_studio(), current_date + 2, current_date + 3, 'Family function');
select t.fails('cannot add days away for someone else',
  $$insert into member_away (member_id, studio_id, from_date, to_date) values (t.id('m_shooter'), current_studio(), current_date, current_date)$$);
select t.fails('days away cannot end before they start',
  $$insert into member_away (member_id, studio_id, from_date, to_date) values (current_member(), current_studio(), current_date, current_date - 1)$$);
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('the team sees days away', (select count(*) from member_away) = 1);

-- ------------------------------------------------ the owner's ledger
select t.as_user('00000000-0000-0000-0000-00000000000d');
insert into t.ids values ('m_rival', current_member());

select t.as_user('00000000-0000-0000-0000-00000000000a');
insert into event_expenses (event_id, studio_id, category, label, amount_paise)
values (t.id('wedding'), current_studio(), 'travel', 'Cab to Prestige Villa', 180000);
insert into crew_fees (event_id, member_id, studio_id, amount_paise)
values (t.id('wedding'), t.id('m_shooter'), current_studio(), 600000);
insert into crew_payments (studio_id, member_id, event_id, amount_paise, method)
values (current_studio(), t.id('m_shooter'), t.id('wedding'), 250000, 'UPI');
insert into crew_payments (studio_id, member_id, amount_paise, note)
values (current_studio(), t.id('m_shooter'), 50000, 'Advance');
select t.ok('owner sees the booking''s expenses', (select sum(amount_paise) from event_expenses where event_id = t.id('wedding')) = 180000);
select t.ok('owner sees what is still owed to a person',
  (select sum(amount_paise) from crew_fees where member_id = t.id('m_shooter'))
  - (select sum(amount_paise) from crew_payments where member_id = t.id('m_shooter')) = 300000);
select t.fails('a fee cannot go to someone from another studio',
  $$insert into crew_fees (event_id, member_id, studio_id, amount_paise) values (t.id('gala'), t.id('m_rival'), current_studio(), 1000)$$,
  'not on this studio');
select t.fails('a crew payment cannot point at another studio''s event',
  $$insert into crew_payments (studio_id, member_id, event_id, amount_paise) values (current_studio(), t.id('m_shooter'), gen_random_uuid(), 1000)$$,
  'different studio');
select t.fails('an expense must be more than zero',
  $$insert into event_expenses (event_id, studio_id, label, amount_paise) values (t.id('wedding'), current_studio(), 'Nothing', 0)$$);

select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('shooter sees no expenses, fees or crew payments, not even their own',
  (select count(*) from event_expenses) = 0 and (select count(*) from crew_fees) = 0 and (select count(*) from crew_payments) = 0);
select t.fails('shooter cannot record an expense',
  $$insert into event_expenses (event_id, studio_id, label, amount_paise) values (t.id('wedding'), current_studio(), 'Snacks', 100)$$);
select t.fails('shooter cannot pay themselves',
  $$insert into crew_payments (studio_id, member_id, amount_paise) values (current_studio(), current_member(), 100)$$);

select t.as_user('00000000-0000-0000-0000-00000000000d');
select t.ok('rival sees none of our ledger',
  (select count(*) from event_expenses) = 0 and (select count(*) from crew_fees) = 0 and (select count(*) from crew_payments) = 0);

-- ------------------------------------------------ crew without the app
select t.as_user('00000000-0000-0000-0000-00000000000a');
insert into t.ids values ('m_ravi', add_member('00000000-0000-0000-0000-0000000000f1', 'Ravi Kumar', '98860 12345', 'shooter'));
select add_member('00000000-0000-0000-0000-0000000000f1', 'Ravi Kumar', '98860 12345', 'shooter');
select t.ok('an app-less member is on the team once, even after a retry',
  (select count(*) from members where display_name = 'Ravi Kumar' and user_id is null) = 1);
select t.fails('cannot add a second owner', $$select add_member(null, 'Boss', null, 'owner')$$, 'one owner');
insert into t.ids values ('reception', save_event(null, 'Reception', 'wedding', 'booked', null, null, null, null, null, 0));
insert into t.ids values ('reception_fn', save_function(null, t.id('reception'), 'Reception', current_date + 70, '18:00', '23:00', null,
  null, null, null, null, null, null, null, null));
select assign_crew(t.id('reception_fn'), jsonb_build_array(jsonb_build_object('member_id', t.id('m_ravi'))));
insert into crew_fees (event_id, member_id, studio_id, amount_paise) values (t.id('reception'), t.id('m_ravi'), current_studio(), 400000);
select update_member(t.id('m_ravi'), 'Ravi K', '98860 12345');
select t.ok('owner can rename an app-less member', (select display_name from members where id = t.id('m_ravi')) = 'Ravi K');
select t.fails('owner cannot rename someone who uses the app',
  $$select update_member(t.id('m_editor'), 'Someone', null)$$, 'don''t use the app');

create temp table ravi_code as select invite_member(t.id('m_ravi')) as code;
grant select on ravi_code to authenticated;
select t.fails('no personal invite for someone already on the app',
  $$select invite_member(t.id('m_editor'))$$, 'already uses the app');

select t.as_user('00000000-0000-0000-0000-00000000000e');
select request_join((select code from ravi_code), 'Ravi');
select t.as_user('00000000-0000-0000-0000-00000000000a');
select review_join_request(id, true) from join_requests where status = 'pending';
select t.ok('joining with a personal invite links the existing member, not a new one',
  (select user_id from members where id = t.id('m_ravi')) = '00000000-0000-0000-0000-00000000000e'
  and (select count(*) from members where display_name in ('Ravi', 'Ravi K')) = 1);
select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.ok('the linked member keeps their shoots', current_member() = t.id('m_ravi')
  and exists (select 1 from event_functions where id = t.id('reception_fn')));

-- ------------------------------------------------ owner manages the team
select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails('owner cannot demote themselves', $$select set_member_role(current_member(), 'editor')$$, 'own role');
select set_member_role(t.id('m_shooter'), 'editor');
select set_member_role(t.id('m_shooter'), 'shooter');
select remove_member(t.id('m_shooter'));
select t.ok('removal clears upcoming crew spots',
  not exists (select 1 from function_crew where member_id = t.id('m_shooter')));
select mark_alerts_read();
select t.ok('owner can mark alerts read', (select alerts_read_at > now() - interval '1 minute' from members where id = current_member()));

-- The editor leaves on their own; the owner cannot.
select t.fails('the owner cannot leave', $$select leave_studio()$$, 'owner cannot leave');
select t.as_user('00000000-0000-0000-0000-00000000000c');
select leave_studio();
select t.ok('a member who leaves is off the team', current_member() is null);
select t.fails('leaving twice is refused', $$select leave_studio()$$, 'not on a studio team');

select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('removed member sees nothing', (select count(*) from events) = 0 and current_member() is null);

-- ------------------------------------------------ phone from Register
reset role;
update auth.users set raw_user_meta_data = '{"phone": "+919800022222"}' where id = '00000000-0000-0000-0000-00000000000c';
update auth.users set raw_user_meta_data = '{"phone": "+919800033333"}' where id = '00000000-0000-0000-0000-00000000000a';
select t.ok('an email account gives the phone it registered with', auth_phone('00000000-0000-0000-0000-00000000000c') = '+919800022222');
select t.ok('an SMS sign-in number still wins', auth_phone('00000000-0000-0000-0000-00000000000a') = '+919845000000');
select t.ok('no number anywhere gives none', auth_phone('00000000-0000-0000-0000-00000000000d') is null);
select t.fails('a mobile number already registered cannot register again',
  $$insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f1', 'copy@x', '{"phone": "+919800022222"}')$$, 'phone_taken');
select t.fails('nor one already used for SMS sign-in',
  $$insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f2', 'copy2@x', '{"phone": "+919845000000"}')$$, 'phone_taken');
select t.fails('nor taken over by changing details',
  $$update auth.users set raw_user_meta_data = '{"phone": "+919800022222"}' where id = '00000000-0000-0000-0000-00000000000d'$$, 'phone_taken');
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f3', 'fresh@x', '{"phone": "+919811144444"}');
update auth.users set encrypted_password = crypt('right-pass', gen_salt('bf')) where id in ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a');
set role anon;
select t.ok('the right password gives the email for a number', phone_sign_in_email('+919800022222', 'right-pass') = 'editor@x');
select t.ok('an SMS sign-in number works too', phone_sign_in_email('+919845000000', 'right-pass') = 'owner@x');
select t.ok('a wrong password gives nothing', phone_sign_in_email('+919800022222', 'wrong') is null);
select t.ok('an unknown number gives nothing', phone_sign_in_email('+919999999999', 'right-pass') is null);
select t.ok('a malformed number gives nothing', phone_sign_in_email('12345', 'right-pass') is null);
select phone_sign_in_email('+919800022222', 'wrong') from generate_series(1, 4);
select t.fails('five wrong passwords lock the number', $$select phone_sign_in_email('+919800022222', 'right-pass')$$, 'Too many wrong attempts');
select t.fails('nobody signed out can read the attempts', $$select count(*) from phone_login_attempts$$, 'permission denied');
reset role;
update phone_login_attempts set locked_until = now() - interval '1 minute' where phone = '+919800022222';
set role anon;
select t.ok('the lock runs out', phone_sign_in_email('+919800022222', 'right-pass') = 'editor@x');
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000f3';

-- ------------------------------------------------ deleting
-- A throwaway booking with two functions, an expense and a payout.
set role authenticated;
select t.as_user('00000000-0000-0000-0000-00000000000a');
insert into t.ids values ('doomed', '22222222-3333-4444-8555-666666666666');
select save_event(t.id('doomed'), 'Doomed · Wedding', 'wedding', 'booked', null, null, null, null, null, 9000000);
insert into t.ids values ('doomed_a', save_function(null, t.id('doomed'), 'Haldi', current_date + 20, '09:00', '12:00', null,
  'Somewhere', null, null, null, null, null, null, null));
insert into t.ids values ('doomed_b', save_function(null, t.id('doomed'), 'Wedding', current_date + 21, '18:00', '22:00', null,
  'Somewhere', null, null, null, null, null, null, null));
insert into function_crew (function_id, member_id, studio_id) values (t.id('doomed_a'), t.id('m_ravi'), current_studio());
insert into event_expenses (event_id, studio_id, category, label, amount_paise)
values (t.id('doomed'), current_studio(), 'travel', 'Cab', 50000);
insert into crew_payments (studio_id, member_id, event_id, amount_paise)
values (current_studio(), current_member(), t.id('doomed'), 70000);

select t.as_user('00000000-0000-0000-0000-00000000000e');
delete from event_functions where id = t.id('doomed_a');
delete from events where id = t.id('doomed');
select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.ok('a shooter cannot delete a function, even one they are on', exists (select 1 from event_functions where id = t.id('doomed_a')));
select t.ok('a shooter cannot delete a booking', exists (select 1 from events where id = t.id('doomed')));

select t.as_user('00000000-0000-0000-0000-00000000000d');
delete from events where id = t.id('doomed');
select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.ok('another studio cannot delete our booking', exists (select 1 from events where id = t.id('doomed')));

delete from event_functions where id = t.id('doomed_a');
select t.ok('owner deletes one function; its crew go with it',
  not exists (select 1 from event_functions where id = t.id('doomed_a'))
  and not exists (select 1 from function_crew where function_id = t.id('doomed_a'))
  and exists (select 1 from event_functions where id = t.id('doomed_b')));

delete from events where id = t.id('doomed');
select t.ok('owner deletes the booking; functions and expenses go with it',
  not exists (select 1 from events where id = t.id('doomed'))
  and not exists (select 1 from event_functions where event_id = t.id('doomed'))
  and not exists (select 1 from event_expenses where label = 'Cab' and amount_paise = 50000));
select t.ok('a payout already made stays in the crew''s pay history',
  exists (select 1 from crew_payments where amount_paise = 70000 and event_id is null));

-- ------------------------------------------------ signed out
reset role;
set role anon;
select t.fails('anonymous callers have no table access', $$select count(*) from events$$, 'permission denied');
reset role;
set role authenticated;
select t.as_user(null);
select t.ok('anonymous sees nothing', (select count(*) from events) = 0 and (select count(*) from studios) = 0);

reset role;
\echo 'All database tests passed.'
