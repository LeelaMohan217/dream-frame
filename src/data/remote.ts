/**
 * Supabase -> the shapes the screens already use.
 *
 * The screens read the arrays in `sample.ts` (bookings, team, packages...).
 * When the app is live those arrays are a mirror of the database: `loadStudio`
 * fetches every table RLS lets this member see and refills them in place, so
 * no screen changes. Money tables are only fetched for the owner (RLS would
 * return nothing to anyone else anyway).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { activity, bookings, collectedByMonth, crewPayments, former, joinRequests, packages, STUDIO, team, type Activity, type ActivityKind, type Booking, type CrewPayment, type Expense, type ExpenseCategory, type Deliverable, type Fn, type JoinRequest, type Member, type Milestone, type Package, type Role, type Status, type BookingContact, type Contact } from '@/data/sample';
import { supabase } from '@/lib/supabase';

// ------------------------------------------------------------ labels

const TYPE_LABELS: Record<string, string> = {
  wedding: 'Wedding',
  pre_wedding: 'Pre-wedding',
  engagement: 'Engagement',
  reception: 'Reception',
  portrait: 'Portrait',
  maternity: 'Maternity',
  newborn: 'Newborn',
  family: 'Family',
  birthday: 'Birthday',
  corporate: 'Corporate',
  product: 'Product',
  other: 'Other',
};

export const typeLabel = (t: string) => TYPE_LABELS[t] ?? 'Other';
/** "Pre-wedding" -> "pre_wedding"; anything unknown is "other". */
export const typeValue = (label: string) => Object.keys(TYPE_LABELS).find((k) => TYPE_LABELS[k] === label) ?? 'other';

const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : undefined);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ------------------------------------------------------------ rows

type Row = Record<string, any>;

async function rows(table: string, build?: (q: any) => any): Promise<Row[]> {
  let q = supabase.from(table).select('*');
  if (build) q = build(q);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Row[];
}

const none = Promise.resolve([] as Row[]);

/** The main contact as the old single client contact, for Call and WhatsApp at the top. */
export function mainContact(list?: BookingContact[]): Contact | undefined {
  const m = list?.find((c) => c.main) ?? list?.[0];
  return m ? { name: m.name, role: m.relation || 'Client', phone: m.phone } : undefined;
}

export type Me = { memberId: string; role: Role; alertsReadAt: string };

/**
 * Fetch everything this member may see. Returns a function that refills the
 * mirror, so the caller can drop the result if the member changed something
 * while it was in flight.
 */
export async function fetchStudio(me: Me): Promise<() => void> {
  const owner = me.role === 'owner';
  const [
    studios, members, away, requests, clients, events, functions, crew, shots, deliverables, log,
    finances, milestones, payments, extras, pkgs, expenses, fees, crewPays, contactRows,
  ] = await Promise.all([
    rows('studios'),
    rows('members'),
    rows('member_away'),
    owner ? rows('join_requests', (q) => q.eq('status', 'pending')) : none,
    rows('clients'),
    rows('events'),
    rows('event_functions'),
    rows('function_crew', (q) => q.order('created_at')),
    rows('shot_list_items', (q) => q.order('sort_order')),
    rows('deliverables', (q) => q.order('sort_order')),
    rows('activity_log', (q) => q.order('at', { ascending: false }).limit(150)),
    owner ? rows('event_finances') : none,
    owner ? rows('milestone_status', (q) => q.order('sort_order')) : none,
    owner ? rows('payments', (q) => q.order('paid_on')) : none,
    owner ? rows('event_extras', (q) => q.order('added_on')) : none,
    owner ? rows('packages', (q) => q.is('archived_at', null).order('created_at')) : none,
    owner ? rows('event_expenses', (q) => q.order('spent_on')) : none,
    owner ? rows('crew_fees') : none,
    owner ? rows('crew_payments', (q) => q.order('paid_on')) : none,
    // Until migration 0011 runs the table is missing: no contacts beyond the client's phone.
    rows('event_contacts', (q) => q.order('created_at')).catch(() => [] as Row[]),
  ]);

  // ---- studio and team
  const studio = studios[0];
  const active = members.filter((m) => !m.left_at);
  const ownerRow = active.find((m) => m.role === 'owner');
  const nextStudio = {
    id: studio?.id ?? '',
    name: studio?.name ?? '',
    city: studio?.city ?? '',
    upi: studio?.upi_id ?? '',
    owner: ownerRow?.display_name.split(' ')[0] ?? '',
  };

  const nextTeam: Member[] = active
    .sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : a.joined_at.localeCompare(b.joined_at)))
    .map((m) => ({
      id: m.id,
      name: m.display_name,
      role: m.role,
      phone: m.phone ?? '',
      joined: localDate(new Date(m.joined_at)),
      away: away
        .filter((a) => a.member_id === m.id)
        .sort((a, b) => a.from_date.localeCompare(b.from_date))
        .map((a) => ({ from: a.from_date, to: a.to_date, reason: a.reason ?? '' })),
      usesApp: !!m.user_id,
    }));
  const nextFormer = members.filter((m) => m.left_at).map((m) => ({ id: m.id, name: m.display_name }));

  const nextRequests: JoinRequest[] = requests.map((r) => ({
    id: r.id,
    name: r.display_name,
    role: r.role,
    requestedOn: localDate(new Date(r.requested_at)),
  }));

  // ---- money, grouped by booking (owner only)
  const byEvent = <T extends Row>(list: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of list) m.set(x.event_id, [...(m.get(x.event_id) ?? []), x]);
    return m;
  };
  const priceOf = new Map(finances.map((f) => [f.event_id, Number(f.price_paise)]));
  const milestonesOf = byEvent(milestones);
  const paymentsOf = byEvent(payments);
  const extrasOf = byEvent(extras);
  const deliverablesOf = byEvent(deliverables);
  const expensesOf = byEvent(expenses);
  const feesOf = byEvent(fees);

  // ---- functions
  const crewOf = new Map<string, Row[]>();
  for (const c of crew) crewOf.set(c.function_id, [...(crewOf.get(c.function_id) ?? []), c]);
  const shotsOf = new Map<string, Row[]>();
  for (const s of shots) shotsOf.set(s.function_id, [...(shotsOf.get(s.function_id) ?? []), s]);

  const toFn = (f: Row): Fn => {
    const people = crewOf.get(f.id) ?? [];
    // The lead first, as the crew sheet lists them.
    people.sort((a, b) => (a.member_id === f.lead_id ? -1 : b.member_id === f.lead_id ? 1 : 0));
    return {
      id: f.id,
      name: f.name,
      date: f.fn_date,
      start: hhmm(f.start_time)!,
      end: hhmm(f.end_time)!,
      venue: f.venue,
      crew: people.map((c) => c.member_id),
      jobs: Object.fromEntries(people.filter((c) => c.job).map((c) => [c.member_id, c.job])),
      lead: f.lead_id ?? undefined,
      callTime: hhmm(f.call_time),
      address: f.address ?? undefined,
      parking: f.parking ?? undefined,
      dress: f.dress ?? undefined,
      runOfShow: f.run_of_show?.length ? f.run_of_show : undefined,
      contacts: f.contacts?.length ? f.contacts : undefined,
      gear: f.gear?.length ? f.gear : undefined,
      notes: f.notes?.length ? f.notes : undefined,
      shots: (shotsOf.get(f.id) ?? []).map((s) => ({
        id: s.id,
        title: s.text,
        doneBy: s.done ? (s.done_by ?? undefined) : undefined,
        doneAt: s.done && s.done_at ? localTime(new Date(s.done_at)) : undefined,
      })),
      wrap: f.wrapped_at ? { cards: f.wrap_cards ?? 0, backedUp: f.backed_up, editor: f.editor_id ?? undefined } : undefined,
    };
  };
  const functionsOf = new Map<string, Fn[]>();
  for (const f of functions) functionsOf.set(f.event_id, [...(functionsOf.get(f.event_id) ?? []), toFn(f)]);

  const clientOf = new Map(clients.map((c) => [c.id, c]));
  const contactsOf = new Map<string, BookingContact[]>();
  for (const c of contactRows) {
    const list = contactsOf.get(c.event_id) ?? [];
    list.push({ id: c.id, name: c.name, phone: c.phone, relation: c.relation ?? '', main: !!c.is_main });
    contactsOf.set(c.event_id, list);
  }
  for (const list of contactsOf.values()) list.sort((a, b) => Number(b.main) - Number(a.main));

  // ---- bookings
  const nextBookings: Booking[] = events.map((e): Booking => {
    const client = e.client_id ? clientOf.get(e.client_id) : undefined;
    const fns = (functionsOf.get(e.id) ?? []).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const pays = paymentsOf.get(e.id) ?? [];
    const extra = (extrasOf.get(e.id) ?? []).map((x) => ({ label: x.label, amountPaise: Number(x.amount_paise), added: x.added_on }));
    const dels: Deliverable[] = (deliverablesOf.get(e.id) ?? []).map((d) => ({
      id: d.id,
      kind: d.kind,
      title: d.title,
      detail: d.detail ?? '',
      due: d.due_on,
      step: d.step,
      editor: d.editor_id ?? undefined,
      progress: d.progress_total ? { done: d.progress_done, total: d.progress_total } : undefined,
    }));
    const open = dels.filter((d) => d.step !== 'delivered').sort((a, b) => a.due.localeCompare(b.due));
    const ms = owner ? milestoneLines(milestonesOf.get(e.id) ?? [], pays) : undefined;
    const spent: Expense[] = (expensesOf.get(e.id) ?? []).map((x) => ({
      id: x.id,
      category: x.category as ExpenseCategory,
      label: x.label,
      amountPaise: Number(x.amount_paise),
      spent: x.spent_on,
    }));
    const feeRows = feesOf.get(e.id) ?? [];
    return {
      id: e.id,
      client: client?.name ?? e.title,
      type: typeLabel(e.type),
      city: e.city ?? '',
      status: e.status as Status,
      functions: fns,
      // The balance the database keeps is price + extras - payments.
      pricePaise: (priceOf.get(e.id) ?? 0) + extra.reduce((t, x) => t + x.amountPaise, 0),
      paidPaise: pays.reduce((t, p) => t + Number(p.amount_paise), 0),
      paymentDue: ms?.find((m) => !m.paidOn && m.due)?.due,
      deliveryDue: e.delivery_due ?? open[0]?.due,
      deliverable: open[0] ? [open[0].title, open[0].detail].filter(Boolean).join(' · ') : undefined,
      deliveredOn: e.delivered_on ?? undefined,
      contacts: contactsOf.get(e.id),
      clientContact: mainContact(contactsOf.get(e.id)) ??
        (client?.phone ? { name: client.contact_name ?? client.name, role: client.contact_role ?? 'Client', phone: client.phone } : undefined),
      milestones: ms?.length ? ms : undefined,
      extras: extra.length ? extra : undefined,
      deliverables: dels.length ? dels : undefined,
      notes: e.notes ?? undefined,
      expenses: spent.length ? spent : undefined,
      crewFees: feeRows.length ? Object.fromEntries(feeRows.map((f) => [f.member_id, Number(f.amount_paise)])) : undefined,
    };
  });
  nextBookings.sort((a, b) => (a.functions[0]?.date ?? '9').localeCompare(b.functions[0]?.date ?? '9'));

  // ---- packages, activity, revenue
  const nextPackages: Package[] = pkgs.map((p) => ({
    id: p.id,
    name: p.name,
    pricePaise: Number(p.price_paise),
    summary: p.summary ?? '',
    split: p.split,
    includes: p.includes ?? [],
  }));

  const readAt = new Date(me.alertsReadAt).getTime();
  const nextActivity: Activity[] = log.map((a) => {
    const at = new Date(a.at);
    return {
      id: a.id,
      at: `${localDate(at)}T${localTime(at)}`,
      kind: a.kind as ActivityKind,
      actor: a.actor_id ?? undefined,
      text: a.text,
      unread: at.getTime() > readAt && a.actor_id !== me.memberId,
    };
  });

  const nextCrewPayments: CrewPayment[] = crewPays.map((p) => ({
    id: p.id,
    member: p.member_id,
    booking: p.event_id ?? undefined,
    amountPaise: Number(p.amount_paise),
    paidOn: p.paid_on,
    method: p.method ?? undefined,
    note: p.note ?? undefined,
  }));

  // The five months before this one; this month is computed live on Revenue.
  const now = new Date();
  const nextMonths = [5, 4, 3, 2, 1].map((back) => {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    return {
      month: MONTHS[d.getMonth()],
      paise: payments.filter((p) => p.paid_on.startsWith(key)).reduce((t, p) => t + Number(p.amount_paise), 0),
    };
  });

  return () => {
    Object.assign(STUDIO, nextStudio);
    replace(team, nextTeam);
    replace(former, nextFormer);
    replace(joinRequests, nextRequests);
    replace(bookings, nextBookings);
    replace(packages, nextPackages);
    replace(activity, nextActivity);
    replace(collectedByMonth, nextMonths);
    replace(crewPayments, nextCrewPayments);
    void AsyncStorage.setItem(CACHE, JSON.stringify(snapshot())).catch(() => {});
  };
}

/**
 * Milestones as the screens show them. A milestone that is partly paid splits
 * in two: the part paid (its own line, paid) and what is still to come, which
 * keeps the milestone's id so a payment against it is recorded against it.
 * Payments not tied to a milestone show as their own paid lines.
 */
function milestoneLines(list: Row[], pays: Row[]): Milestone[] {
  const last = (id: string | null) => pays.filter((p) => p.milestone_id === id).at(-1);
  const out: Milestone[] = pays
    .filter((p) => !p.milestone_id)
    .map((p) => ({ id: `pay:${p.id}`, label: p.note ?? 'Payment', amountPaise: Number(p.amount_paise), paidOn: p.paid_on, method: p.method ?? undefined }));
  for (const m of list) {
    const paid = Number(m.paid_paise);
    const amount = Number(m.amount_paise);
    const lp = last(m.id);
    const base = { label: m.label, due: m.due_on ?? undefined, dueText: m.due_text ?? undefined };
    if (paid >= amount) out.push({ id: m.id, ...base, amountPaise: amount, paidOn: m.paid_on, method: lp?.method ?? undefined });
    else if (paid > 0) {
      out.push({ id: `${m.id}:paid`, label: `${m.label} (part)`, amountPaise: paid, paidOn: lp?.paid_on, method: lp?.method ?? undefined });
      out.push({ id: m.id, ...base, amountPaise: amount - paid });
    } else out.push({ id: m.id, ...base, amountPaise: amount });
  }
  return out;
}

// ------------------------------------------------------------ cache
// The last studio this phone saw, so the app opens on data even offline. It
// holds what this member could already see; it is cleared on sign-out.

const CACHE = 'dreamframe.studio.v1';

const snapshot = () => ({ STUDIO, team, former, joinRequests, bookings, packages, activity, collectedByMonth, crewPayments });

export async function restoreCache(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(CACHE);
    if (!raw) return false;
    const s = JSON.parse(raw) as ReturnType<typeof snapshot>;
    Object.assign(STUDIO, s.STUDIO);
    replace(team, s.team);
    replace(former, s.former);
    replace(joinRequests, s.joinRequests);
    replace(bookings, s.bookings);
    replace(packages, s.packages);
    replace(activity, s.activity);
    replace(collectedByMonth, s.collectedByMonth);
    // Older caches have no usesApp or crew payments.
    for (const m of team) m.usesApp ??= true;
    replace(crewPayments, s.crewPayments ?? []);
    return true;
  } catch {
    return false;
  }
}

/** Empties the mirror: the live app must never show the sample studio. */
export function emptyMirror() {
  Object.assign(STUDIO, { id: '', name: '', owner: '', city: '', upi: '' });
  for (const list of [team, former, joinRequests, bookings, packages, activity, collectedByMonth, crewPayments] as unknown[][]) list.length = 0;
}

/** Sign-out: nothing of this studio stays on the phone. */
export async function clearStudio() {
  emptyMirror();
  await AsyncStorage.removeItem(CACHE).catch(() => {});
}

function replace<T>(target: T[], next: T[]) {
  target.splice(0, target.length, ...next);
}
