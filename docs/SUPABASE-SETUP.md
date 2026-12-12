# Connecting Dream Frame to Supabase

Without a `.env` the app runs on the built-in sample studio. These steps make
it live.

## 1. Create the project

A new project, separate from Roomly's. In the creation form:

- **Enable Data API**: on.
- **Grant API access to new tables automatically**: off. Migration 0006
  grants signed-in users access explicitly, and anonymous callers none.
- **Enable RLS on new tables automatically**: on (a safety net; every
  migration enables RLS itself).
- **Postgres type**: Postgres (not OrioleDB).

## 2. Apply the migrations, in order

`supabase/migrations/0001` to `0011`. Either paste each file into the SQL
Editor and run it, or with the Supabase CLI:

```
supabase link --project-ref <your-project-ref>
supabase db push
```

Before applying, `npm run test:db` runs the same files against a throwaway
local Postgres and checks every access rule.

## 3. Turn on phone sign-in

Authentication → Sign In / Providers → **Phone**: enable it and pick an SMS
provider (Twilio, MessageBird, Vonage or Textlocal). Sending SMS to Indian
numbers needs the sender and template registered on DLT with that provider.

To try the app before SMS is set up, add **test phone numbers** with fixed
codes on the same screen; they sign in without sending a message.

### Or: email and password (what the Android build uses)

With `EXPO_PUBLIC_SIGN_IN=email` the app opens on Get started, then
Register (name, email, password) or Log in. As in Roomly, every email is
Supabase's default template with a link: confirm account, Forgot password,
Save your account. Opening the link on the phone opens Dream Frame signed in
(and asks for a new password after a reset). So:

- Sign In / Providers → **Email**: enabled, with **Confirm email** on.
- Authentication → URL Configuration: add `dreamframe://**` to **Redirect
  URLs**, and set **Site URL** to `dreamframe://`. Without the redirect entry
  Supabase sends people to the Site URL, which defaults to localhost.
- Leave the email templates as they are: they must keep the link.
- The built-in mailer sends only to your Supabase team's addresses, a few an
  hour. Before crew outside the team register, add your own SMTP
  (Authentication → Emails → SMTP Settings).
- Log in also takes a **mobile number**, as in Roomly: migration 0009 adds
  `phone_sign_in_email`, which checks the password in the database and only
  then gives the app the account's email. Nothing else to deploy.
- Keep **Allow anonymous sign-ins** on while any phone still has an account
  from the earlier anonymous builds: it shows **Save your account** in
  Profile, which adds an email and password to it.

## 4. Point the app at it

Copy `.env.example` to `.env` and fill in the project URL and the
**publishable** key (Settings → API Keys). Never the secret key. Restart
`npx expo start` so the new values are bundled.

## How the app uses it

- `src/lib/supabase.ts`: `live` is true once `.env` is filled in.
- `src/data/session.ts`: SMS sign-in, then the member's row decides the
  phase: in, waiting for approval, or new (start or join a studio).
- `src/data/remote.ts`: fetches what RLS lets this member see and fills the
  arrays the screens read. The last copy is cached on the phone so the app
  opens offline; sign-out clears it.
- `src/data/store.ts`: every action updates the screen at once, then calls the
  matching database function, one at a time and in order, and re-fetches. A
  refused call shows why and the re-fetch puts things back.
- Updates from the rest of the team arrive every minute, on reopening the
  app, and after your own changes.
