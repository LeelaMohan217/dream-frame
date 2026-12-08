-- Access-control tests. Each block runs as a real signed-in user (role
-- `authenticated` with auth.uid() set), so RLS and the function checks are
-- exercised exactly as the app hits them.

\set QUIET on
set client_min_messages = warning;

create schema t;
grant usage on schema t to authenticated;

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

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@x'),
  ('00000000-0000-0000-0000-00000000000b', 'shooter@x'),
  ('00000000-0000-0000-0000-00000000000c', 'editor@x'),
  ('00000000-0000-0000-0000-00000000000d', 'rival@x'),
  ('00000000-0000-0000-0000-00000000000e', 'stranger@x');

set role authenticated;

-- ------------------------------------------------ owner sets up a studio
select t.as_user('00000000-0000-0000-0000-00000000000a');
insert into t.ids values ('studio', create_studio('Dream Frame Studio', 'Asha'));
select t.ok('owner is owner', is_owner());
select t.fails('cannot create a second studio', $$select create_studio('Again', 'Asha')$$, 'already belong');

insert into t.ids values ('client', (select id from (
  select gen_random_uuid() as id) s));
insert into clients (id, studio_id, name, phone) values (t.id('client'), t.id('studio'), 'Riya & Arjun', '98450 00000');

insert into t.ids values ('wedding', save_event(null, 'Riya & Arjun Wedding', 'wedding', 'booked',
  current_date + 10, '16:00', '23:00', 'Bengaluru Palace', t.id('client'), current_date + 40, null, 'Muhurtham 7:12pm', 4500000));
insert into t.ids values ('gala', save_event(null, 'Corporate Gala', 'corporate', 'shot',
  current_date - 3, '18:00', '22:00', 'Taj', null, current_date + 7, null, null, 1500000));
insert into t.ids values ('portrait', save_event(null, 'Solo portrait', 'portrait', 'booked',
  current_date + 2, null, null, null, null, null, null, null, 500000));

insert into payments (studio_id, event_id, amount_paise, note) values (t.id('studio'), t.id('wedding'), 1500000, 'Advance');
select t.ok('balance view computes balance',
  (select balance_paise from event_balances where event_id = t.id('wedding')) = 3000000);

insert into shot_list_items (event_id, studio_id, text) values (t.id('wedding'), t.id('studio'), 'Varmala');
insert into t.ids values ('shot', (select id from shot_list_items where text = 'Varmala'));

select t.fails('end before start is rejected', $$select save_event(null, 'Bad', 'other', 'inquiry',
  current_date, '18:00', '17:00', null, null, null, null, null, 0)$$);
select t.fails('negative price is rejected', $$select save_event(null, 'Bad', 'other', 'inquiry',
  current_date, null, null, null, null, null, null, null, -1)$$, 'negative');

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
insert into event_assignments (event_id, member_id, studio_id, duty)
values (t.id('wedding'), t.id('m_shooter'), t.id('studio'), 'Second shooter');

-- ------------------------------------------------ a rival studio
select t.as_user('00000000-0000-0000-0000-00000000000d');
insert into t.ids values ('rival_studio', create_studio('Rival Clicks', 'Vik'));
select t.ok('rival sees none of our events', (select count(*) from events) = 0);
select t.ok('rival sees none of our clients', (select count(*) from clients) = 0);
select t.ok('rival sees none of our team', (select count(*) from members) = 1);
select t.fails('rival cannot attach a payment to our event',
  $$insert into payments (studio_id, event_id, amount_paise) values (t.id('rival_studio'), t.id('wedding'), 100)$$);
select t.fails('rival cannot assign themselves to our shoot',
  $$insert into event_assignments (event_id, member_id, studio_id) values (t.id('wedding'), current_member(), t.id('rival_studio'))$$);
select t.fails('rival cannot move our event', $$select set_event_progress(t.id('wedding'), 'cancelled')$$, 'not one of yours');

-- ------------------------------------------------ shooter
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('shooter sees only the assigned shoot',
  (select array_agg(title) from events) = array['Riya & Arjun Wedding']);
select t.ok('shooter sees that shoot''s client', (select count(*) from clients) = 1);
select t.ok('shooter sees no prices', (select count(*) from event_finances) = 0);
select t.ok('shooter sees no payments', (select count(*) from payments) = 0);
select t.ok('shooter sees no balances', (select count(*) from event_balances) = 0);
select t.ok('shooter sees the shot list', (select count(*) from shot_list_items) = 1);
select toggle_shot(t.id('shot'), true);
select t.ok('shooter can tick a shot', (select done from shot_list_items where id = t.id('shot')));
select t.fails('shooter cannot rename a shot (RLS)',
  $q$do $x$ begin update shot_list_items set text = 'x'; if not found then raise exception 'blocked'; end if; end $x$$q$);
select t.fails('shooter cannot edit the event directly',
  $q$do $x$ begin update events set title = 'x'; if not found then raise exception 'blocked'; end if; end $x$$q$);
select t.fails('shooter cannot use save_event',
  $$select save_event(t.id('wedding'), 'x', 'wedding', 'booked', current_date, null, null, null, null, null, null, null, 0)$$, 'Only the studio owner');
select t.fails('shooter cannot cancel a shoot', $$select set_event_progress(t.id('wedding'), 'cancelled')$$, 'Shooters can only');
select t.fails('shooter cannot touch an unassigned shoot', $$select set_event_progress(t.id('portrait'), 'shot')$$, 'not one of yours');
select t.fails('shooter cannot invite', $$select create_invite('shooter')$$, 'Only the studio owner');
select set_event_progress(t.id('wedding'), 'shot');
select t.ok('shooter marked the shoot as shot', (select status from events where id = t.id('wedding')) = 'shot');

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

-- ------------------------------------------------ owner manages the team
select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.fails('owner cannot demote themselves', $$select set_member_role(current_member(), 'editor')$$, 'own role');
select set_member_role(t.id('m_shooter'), 'editor');
select set_member_role(t.id('m_shooter'), 'shooter');
select remove_member(t.id('m_shooter'));
select t.ok('removal clears upcoming assignments', (select count(*) from event_assignments) = 0);

select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('removed member sees nothing', (select count(*) from events) = 0 and current_member() is null);

-- ------------------------------------------------ signed out
select t.as_user(null);
select t.ok('anonymous sees nothing', (select count(*) from events) = 0 and (select count(*) from studios) = 0);

reset role;
\echo 'All database tests passed.'
