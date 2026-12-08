# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# Conventions (shared with Roomly)

- Money is ALWAYS integer paise (`bigint` in SQL, `number` in TS). Never floats.
- Calendar dates are `YYYY-MM-DD` strings; times are `HH:MM` strings.
- Security lives in Postgres RLS (`supabase/migrations`), not in the UI.
  Hiding a button is a courtesy; the policy is the rule.
- Money (package prices, payments, balances) never reaches shooters or
  editors: it lives in owner-only tables (`event_finances`, `payments`), not
  in columns the UI merely hides.
- Shooters see only the shoots they are assigned to. Editors see their
  assigned shoots plus everything in the shot -> editing -> delivered queue.
