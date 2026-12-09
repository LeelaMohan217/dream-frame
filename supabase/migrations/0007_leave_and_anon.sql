-- Dream Frame -- leaving a studio, and no table access for anonymous callers.

begin;

-- ---------------------------  leaving  ---------------------------
-- A shooter or editor leaves on their own. remove_member() is the owner's
-- tool; this is the member's. Same clean-up: upcoming crew spots and leads
-- go, unfinished edits return to the queue, history keeps their name.

create or replace function leave_studio()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := current_member();
begin
  if v_me is null then
    raise exception 'You are not on a studio team';
  end if;
  if is_owner() then
    raise exception 'The owner cannot leave the studio';
  end if;

  update members set left_at = now() where id = v_me;
  delete from function_crew c
  using event_functions f
  where c.function_id = f.id and c.member_id = v_me and f.fn_date >= current_date;
  update event_functions set lead_id = null where lead_id = v_me and fn_date >= current_date;
  update deliverables set editor_id = null, step = 'not_started'
  where editor_id = v_me and step in ('not_started', 'editing');
end;
$$;

revoke execute on function leave_studio() from public, anon;
grant execute on function leave_studio() to authenticated;

-- --------------------------  anonymous  --------------------------
-- 0006 revoked anon's table access, but tables can still pick up grants from
-- the project's default privileges. Revoke again, and stop future tables
-- from getting any. ("Anonymous sign-ins" are different: those users are
-- `authenticated`, and RLS treats them like anyone else signed in.)

revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon;

commit;
