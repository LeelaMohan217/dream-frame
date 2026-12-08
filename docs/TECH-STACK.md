# Dream Frame — Tech Stack (proposal)

Dream Frame is an installable mobile app that a photographer and their team use
to manage shoots: inquiries, bookings, schedules, shot lists, payments and
gallery delivery.

It deliberately reuses the stack, conventions and build pipeline of
**Roomly**, so the code, tooling and release process are already familiar.

## Decisions

| Area | Choice | Same as Roomly? |
|---|---|---|
| App framework | Expo SDK 57, React Native 0.86, React 19, TypeScript | ✅ |
| Navigation | Expo Router (file-based, typed routes) | ✅ |
| Backend | Supabase: Postgres + Auth + Realtime + **Storage** | ✅ (+ Storage) |
| Security | Postgres Row Level Security, scoped per studio | ✅ |
| Server data | `@supabase/supabase-js` + TanStack Query (persisted cache) | ✅ |
| Offline writes | Outbox queue replayed idempotently | ✅ |
| Local state / forms | Zustand, React Hook Form, Zod | ✅ |
| Local storage | `expo-sqlite`, AsyncStorage | ✅ |
| Dates | `date-fns` | ✅ |
| Notifications | `expo-notifications` (Expo push + FCM/APNs) | ✅ |
| Images | `expo-image`, `expo-image-picker` (mood boards, location scouting photos) | partly |
| Calendar | `expo-calendar` (optional sync of shoots to the device calendar) | new |
| Builds / install | EAS Build: `preview` = internal APK, `production` = AAB / App Store | ✅ |
| Updates | EAS Update (OTA) on the `production` channel | ✅ |
| Platforms | Android, iOS, web (via `react-native-web`) | ✅ |
| Tests | Node domain tests + structure/security tests, like Roomly | ✅ |

## Users and access (photographer + team)

- A **studio** is the tenant (like Roomly's household). Every row belongs to one studio.
- Roles:
  - **Owner** — the photographer: everything, including pricing, payments and team management.
  - **Shooter** — second shooters and assistants: see assigned shoots, call sheets and shot lists, and tick off shots. No payment data.
  - **Editor** — sees the editing and delivery queue, updates status and gallery links. No payment data.
- Team members join with an invite code that the owner approves (Roomly's join flow).
- RLS enforces both the studio scoping and the role restrictions in the database, not just in the UI.

## Core data model (first pass)

- `studios`, `studio_members (role)`
- `clients` — name, email, phone, notes
- `events` — title, type (wedding, portrait…), status
  (`inquiry → booked → shot → editing → delivered`, or `cancelled`), date, start/end,
  location, package price, delivery due date, gallery URL, notes
- `event_assignments` — which team members work which shoot, and in what role
- `shot_list_items` — per event, with done/not done
- `payments` — per event; amounts stored as **integer minor units** (as in Roomly);
  balances are computed in SQL views, never stored
- `activity_log` — audit trail of changes

## MVP screens

1. **Today / Dashboard** — next shoots, the delivery queue with overdue flags, outstanding balance (owner only)
2. **Calendar** — month view, with double-booking warnings
3. **Pipeline** — events grouped by status
4. **Event detail** — call sheet, team, shot list, payments, delivery
5. **Clients** — contact details and booking history
6. **Team & settings** — invites, roles, export

## Open questions

1. **Currency** — INR (paise, as in Roomly) or USD/other? Is multi-currency needed?
2. **Bundle ID / app name** — e.g. `com.dreamframe.app`?
3. **Supabase project** — a new project, separate from Roomly's? (recommended)
4. **Client-facing features** later (booking form, invoice links, galleries)? They would change the RLS design, so it's better to know now.
