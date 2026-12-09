-- ---------------------  phone numbers from Register  ---------------------
-- Email accounts have no auth.users.phone: Register asks for the number and
-- keeps it in the account's metadata ({"phone": "+919845000000"}). Members
-- start with it, as they do with an SMS sign-in's number. create_studio and
-- review_join_request already call auth_phone(), so they pick this up.

create or replace function auth_phone(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    case when nullif(u.phone, '') is null then null else '+' || ltrim(u.phone, '+') end,
    nullif(trim(u.raw_user_meta_data ->> 'phone'), '')
  )
  from auth.users u where u.id = p_user
$$;

revoke execute on function auth_phone(uuid) from public, anon;

-- ---------------------  one account per mobile number  ---------------------
-- Log in takes a mobile number as well as an email, so a number may belong to
-- one account only. Checked when an account is made or its details change;
-- Register shows "That mobile number already has an account".

create or replace function auth_users_phone_unique() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_phone text := nullif(trim(new.raw_user_meta_data ->> 'phone'), '');
begin
  if v_phone is not null and exists (
    select 1 from auth.users u
    where u.id <> new.id
      and (nullif(trim(u.raw_user_meta_data ->> 'phone'), '') = v_phone
           or (nullif(u.phone, '') is not null and '+' || ltrim(u.phone, '+') = v_phone))
  ) then
    raise exception 'phone_taken: that mobile number already has an account';
  end if;
  return new;
end $$;

drop trigger if exists auth_users_phone_unique on auth.users;
create trigger auth_users_phone_unique
  before insert or update of raw_user_meta_data on auth.users
  for each row execute function auth_users_phone_unique();

revoke execute on function auth_users_phone_unique() from public, anon, authenticated;

-- ---------------------  log in with a mobile number  ---------------------
-- As in Roomly (its migration 0035). Supabase's password sign-in takes an
-- email, so Login sends the number and password here first.
--
-- The password is checked HERE, against the stored hash, and only then is the
-- account's email returned; the app then signs in with it as usual. A plain
-- "email for this number" lookup would let anyone with the APK walk through
-- numbers and collect every member's email.
--
-- These calls reach the database directly, past Supabase Auth's own rate
-- limits, so five wrong passwords lock a number for fifteen minutes. A wrong
-- password and an unknown number get the same answer.

create extension if not exists pgcrypto with schema extensions;

drop function if exists email_for_phone(text);

create table if not exists phone_login_attempts (
  phone        text primary key,
  failures     smallint not null default 0,
  locked_until timestamptz
);
alter table phone_login_attempts enable row level security;
-- No policies and no grants: only the function below touches it.

create or replace function phone_sign_in_email(p_phone text, p_password text)
returns text language plpgsql volatile security definer
set search_path = public, extensions as $$
declare
  v_locked timestamptz;
  v_email  text;
  v_hash   text;
begin
  if p_phone is null or p_phone !~ '^\+91[6-9][0-9]{9}$' or coalesce(length(p_password), 0) = 0 then
    return null;
  end if;

  select locked_until into v_locked from phone_login_attempts where phone = p_phone;
  if v_locked is not null and v_locked > now() then
    raise exception 'Too many wrong attempts. Try again in 15 minutes.';
  end if;
  -- A lock that has run out starts the count again.
  if v_locked is not null then
    delete from phone_login_attempts where phone = p_phone;
  end if;

  select u.email, u.encrypted_password into v_email, v_hash
  from auth.users u
  where nullif(u.email, '') is not null
    and (nullif(trim(u.raw_user_meta_data ->> 'phone'), '') = p_phone
         or (nullif(u.phone, '') is not null and '+' || ltrim(u.phone, '+') = p_phone))
  limit 1;

  if v_hash is not null and v_hash = crypt(p_password, v_hash) then
    delete from phone_login_attempts where phone = p_phone;
    return v_email;
  end if;

  insert into phone_login_attempts (phone, failures, locked_until)
  values (p_phone, 1, null)
  on conflict (phone) do update
    set failures     = phone_login_attempts.failures + 1,
        locked_until = case when phone_login_attempts.failures + 1 >= 5 then now() + interval '15 minutes' end;
  return null;
end $$;

-- Login runs before anyone is signed in, so anon may call this one function.
revoke execute on function phone_sign_in_email(text, text) from public, anon, authenticated;
grant execute on function phone_sign_in_email(text, text) to anon, authenticated;
