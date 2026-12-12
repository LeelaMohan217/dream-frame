import { useSyncExternalStore } from 'react';
import { Alert } from 'react-native';

import { mainContact, typeValue } from '@/data/remote';
import {
  activity,
  bookings,
  crewPayments,
  former,
  joinRequests,
  packages,
  STUDIO,
  team,
  today,
  type Booking,
  type BookingContact,
  type CrewPayment,
  type Expense,
  type Fn,
  type Milestone,
  type Package,
  type Role,
} from '@/data/sample';
import { humanError } from '@/lib/errors';
import { isUuid, newId } from '@/lib/id';
import { splitAmounts } from '@/lib/ledger';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { live, supabase } from '@/lib/supabase';

/**
 * The studio's data and every change to it.
 *
 * Screens read the arrays in `sample.ts` and re-render through `useStudio()`.
 * Each action below changes those arrays at once, so the screen answers the
 * tap immediately, and then, when the app is live, sends the matching call to
 * Supabase (the functions in supabase/migrations). After the call the studio
 * is re-fetched, which replaces the guess with what the database decided. A
 * call the database refuses shows why, and the re-fetch puts things back.
 *
 * Calls go one at a time, in the order they were made: "save the booking"
 * always reaches the server before "confirm it".

 *
 * The React Compiler must stay off (app.json experiments.reactCompiler). The
 * arrays here change in place, and the compiler caches anything computed from
 * them until a prop or state changes, so `bump()` re-rendered screens that
 * kept showing the old lists until the app was restarted.
 */

let version = 0;
const listeners = new Set<() => void>();
export const bump = () => {
  version++;
  listeners.forEach((l) => l());
};

/** Re-render when anything in the studio changes. */
export function useStudio() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version
  );
}

// ------------------------------------------------------------ sync

type Result = { error: unknown; data?: unknown };
/** Unwraps a supabase-js result, throwing its error. */
async function must<T = unknown>(p: PromiseLike<Result>): Promise<T> {
  const { error, data } = await p;
  if (error) throw error;
  return data as T;
}

let queue: Promise<unknown> = Promise.resolve();
let changes = 0;
let inflight = 0;

/** Queue a change for the server. Resolves true once it is saved. */
function send(what: string, task: () => Promise<unknown>): Promise<boolean> {
  if (!live) return Promise.resolve(true);
  changes++;
  inflight++;
  const run = queue.then(task).then(
    () => true,
    (e) => {
      Alert.alert(`Couldn't ${what}`, humanError(e));
      return false;
    },
  );
  queue = run.finally(() => {
    inflight--;
    scheduleRefresh();
  });
  return run;
}

/** Resolves once every queued change has reached the server (or failed). */
export async function whenSaved(): Promise<void> {
  while (inflight > 0) await queue.catch(() => {});
}

let fetcher: (() => Promise<() => void>) | null = null;
/** The session sets this once someone is signed in to a studio; null signs out. */
export function setFetcher(f: typeof fetcher) {
  fetcher = f;
  clearTimeout(timer);
  listen(!!f);
}

/**
 * Teammates' changes, live. Supabase Realtime tells us when a row we may read
 * changes (RLS decides, so a shooter hears only about their own shoots, and
 * nobody but the owner about money); we then fetch the studio again, debounced,
 * the same way our own saves do. Tables join the realtime publication in
 * migration 0010; until it runs this simply hears nothing.
 */
let channel: RealtimeChannel | null = null;
function listen(on: boolean) {
  if (!live) return;
  if (channel) {
    void supabase.removeChannel(channel);
    channel = null;
  }
  if (!on) return;
  channel = supabase
    .channel('studio')
    .on('postgres_changes', { event: '*', schema: 'public' }, () => scheduleRefresh(600))
    .subscribe();
}

let timer: ReturnType<typeof setTimeout> | undefined;
export function scheduleRefresh(delay = 400) {
  clearTimeout(timer);
  timer = setTimeout(() => void refresh(), delay);
}

/**
 * Re-fetch the studio. If anything changed while the fetch was in flight its
 * answer is already stale, so it is dropped and tried again.
 */
export async function refresh(): Promise<void> {
  if (!live || !fetcher) return;
  if (inflight) return scheduleRefresh();
  const seen = changes;
  const f = fetcher;
  let apply: () => void;
  try {
    apply = await f();
  } catch {
    // Offline or a blip: keep showing what we have. The next action,
    // reopening the app or the periodic refresh tries again.
    return;
  }
  if (f !== fetcher) return; // signed out meanwhile
  if (changes !== seen || inflight) return scheduleRefresh();
  apply();
  bump();
}

const rpc = (fn: string, args: Record<string, unknown>) => must(supabase.rpc(fn, args));

// ------------------------------------------------------------ helpers

const find = (id: string) => bookings.find((b) => b.id === id);
const fnById = (fnId: string) => bookings.flatMap((b) => b.functions).find((f) => f.id === fnId);

/** Next unpaid dated milestone becomes the booking's payment due date. */
function refreshDue(b: Booking) {
  b.paymentDue = b.milestones?.find((m) => !m.paidOn && m.due)?.due;
}

const functionArgs = (bookingId: string, fn: Fn) => ({
  p_id: fn.id,
  p_event: bookingId,
  p_name: fn.name,
  p_date: fn.date,
  p_start: fn.start,
  p_end: fn.end,
  p_call_time: fn.callTime ?? null,
  p_venue: fn.venue,
  p_address: fn.address ?? null,
  p_parking: fn.parking ?? null,
  p_dress: fn.dress ?? null,
  p_run_of_show: fn.runOfShow ?? [],
  p_contacts: fn.contacts ?? [],
  p_notes: fn.notes ?? [],
  p_gear: fn.gear ?? [],
});

// ------------------------------------------------------------ money

export function recordPayment(bookingId: string, o: { amountPaise: number; milestoneId?: string; method: NonNullable<Milestone['method']>; on?: string }) {
  const b = find(bookingId);
  if (!b) return;
  b.paidPaise = Math.min(b.pricePaise, b.paidPaise + o.amountPaise);
  const m = b.milestones?.find((x) => x.id === o.milestoneId);
  if (m && o.amountPaise >= m.amountPaise) {
    m.paidOn = o.on ?? today;
    m.method = o.method;
  } else if (m) {
    // A part payment: the milestone shrinks by what came in, and the paid part is its own line.
    m.amountPaise -= o.amountPaise;
    b.milestones!.splice(b.milestones!.indexOf(m), 0, { id: `${m.id}:paid`, label: `${m.label} (part)`, amountPaise: o.amountPaise, paidOn: o.on ?? today, method: o.method });
  }
  refreshDue(b);
  bump();
  void send('record the payment', () =>
    rpc('record_payment', {
      p_event: bookingId,
      p_amount_paise: o.amountPaise,
      p_milestone: o.milestoneId && isUuid(o.milestoneId) ? o.milestoneId : null,
      p_method: o.method,
      p_paid_on: o.on ?? null,
    }),
  );
}

export function confirmBooking(bookingId: string, o: { pricePaise: number; split: { label: string; pct: number }[]; advancePaise: number; method: NonNullable<Milestone['method']> }) {
  const b = find(bookingId);
  if (!b) return;
  b.status = 'booked';
  b.pricePaise = o.pricePaise;
  b.paidPaise = o.advancePaise;
  const amounts = splitAmounts(o.pricePaise, o.split);
  b.milestones = o.split.map((s, i) => {
    const amountPaise = amounts[i];
    return i === 0
      ? { id: `m${i}`, label: s.label, amountPaise, paidOn: today, method: o.method }
      : { id: `m${i}`, label: s.label, amountPaise, dueText: s.label === 'Delivery' ? 'With the photos' : undefined };
  });
  refreshDue(b);
  bump();
  void send('confirm the booking', () =>
    rpc('confirm_booking', { p_event: bookingId, p_price_paise: o.pricePaise, p_split: o.split, p_advance_paise: o.advancePaise, p_method: o.method }),
  );
}

export function addPackage(p: Package) {
  packages.push(p);
  bump();
  void send('save the package', () =>
    must(
      supabase.from('packages').insert({
        id: p.id,
        studio_id: STUDIO.id,
        name: p.name,
        price_paise: p.pricePaise,
        summary: p.summary || null,
        split: p.split,
        includes: p.includes,
      }),
    ),
  );
}

// ------------------------------------------------------------ bookings & functions

/** A new booking: its client, the booking with its quote, and its functions. `b.id` must be from newId(). */
/** Change who the booking is for: the client's name, and the city. Phones live in its contacts. */
export function updateBookingDetails(bookingId: string, o: { client: string; city: string }) {
  const b = find(bookingId);
  if (!b) return;
  const name = o.client.trim();
  const city = o.city.trim();
  if (!name) return;
  b.client = name;
  b.city = city;
  bump();
  void send('save the booking', async () => {
    const event = await must<{ client_id: string | null }>(supabase.from('events').select('client_id').eq('id', bookingId).single());
    let clientId = event.client_id;
    if (clientId) {
      await must(supabase.from('clients').update({ name }).eq('id', clientId));
    } else {
      clientId = newId();
      await must(supabase.from('clients').insert({ id: clientId, studio_id: STUDIO.id, name }));
    }
    await must(supabase.from('events').update({ client_id: clientId, title: `${name} · ${b.type}`, city: city || null }).eq('id', bookingId));
  });
}

/** Call and WhatsApp at the top of a booking follow its main contact. */
function syncMain(b: Booking) {
  const list = (b.contacts ?? []).sort((x, y) => Number(y.main) - Number(x.main));
  b.contacts = list.length ? list : undefined;
  b.clientContact = mainContact(b.contacts);
}

/**
 * Add or edit someone to reach about a booking. The first contact is the main
 * one; making another main takes it from whoever had it.
 */
export function saveContact(bookingId: string, c: BookingContact) {
  const b = find(bookingId);
  if (!b) return;
  const list = (b.contacts ?? []).filter((x) => x.id !== c.id);
  const next = { ...c, name: c.name.trim(), phone: c.phone.trim(), relation: c.relation.trim(), main: c.main || !list.some((x) => x.main) };
  if (next.main) for (const x of list) x.main = false;
  b.contacts = [...list, next];
  syncMain(b);
  bump();
  void send('save the contact', async () => {
    // One main per booking (a unique index): clear the old one first.
    if (next.main) await must(supabase.from('event_contacts').update({ is_main: false }).eq('event_id', bookingId).eq('is_main', true).neq('id', next.id));
    await must(
      supabase.from('event_contacts').upsert({
        id: next.id,
        studio_id: STUDIO.id,
        event_id: bookingId,
        name: next.name,
        phone: next.phone,
        relation: next.relation || null,
        is_main: next.main,
      }),
    );
  });
}

export function deleteContact(bookingId: string, contactId: string) {
  const b = find(bookingId);
  if (!b) return;
  const gone = b.contacts?.find((x) => x.id === contactId);
  const list = (b.contacts ?? []).filter((x) => x.id !== contactId);
  // Removing the main contact hands it to the next person on the list.
  const heir = gone?.main ? list[0] : undefined;
  if (heir) heir.main = true;
  b.contacts = list;
  syncMain(b);
  bump();
  void send('delete the contact', async () => {
    await must(supabase.from('event_contacts').delete().eq('id', contactId));
    if (heir) await must(supabase.from('event_contacts').update({ is_main: true }).eq('id', heir.id));
  });
}

export function addBooking(b: Booking) {
  // The phone typed for a new booking becomes its first, main contact.
  if (b.clientContact?.phone && !b.contacts) {
    b.contacts = [{ id: newId(), name: b.clientContact.name || b.client, phone: b.clientContact.phone, relation: b.clientContact.role || 'Client', main: true }];
  }
  bookings.push(b);
  bump();
  void send('save the booking', async () => {
    let clientId: string | null = null;
    if (b.client.trim()) {
      clientId = newId();
      await must(
        supabase.from('clients').insert({
          id: clientId,
          studio_id: STUDIO.id,
          name: b.client,
          phone: b.clientContact?.phone ?? null,
          contact_name: b.clientContact?.name ?? null,
          contact_role: b.clientContact?.role ?? null,
        }),
      );
    }
    await rpc('save_event', {
      p_id: b.id,
      p_title: `${b.client} · ${b.type}`,
      p_type: typeValue(b.type),
      p_status: b.status,
      p_city: b.city || null,
      p_client_id: clientId,
      p_delivery_due: b.deliveryDue ?? null,
      p_gallery_url: null,
      p_notes: b.notes ?? null,
      p_price_paise: b.pricePaise,
    });
    for (const fn of b.functions) await rpc('save_function', functionArgs(b.id, fn));
    for (const c of b.contacts ?? []) {
      // Before migration 0011 there is no contacts table; the client row above keeps the phone.
      await must(
        supabase.from('event_contacts').insert({ id: c.id, studio_id: STUDIO.id, event_id: b.id, name: c.name, phone: c.phone, relation: c.relation || null, is_main: c.main }),
      ).catch(() => {});
    }
  });
}

export function saveFunction(bookingId: string, fn: Fn) {
  const b = find(bookingId);
  if (!b) return;
  const i = b.functions.findIndex((f) => f.id === fn.id);
  if (i >= 0) b.functions[i] = fn;
  else b.functions.push(fn);
  b.functions.sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start));
  bump();
  void send('save the function', () => rpc('save_function', functionArgs(bookingId, fn)));
}

/**
 * Delete a booking and everything under it: functions, crew on them, shot
 * lists, deliverables, payments, expenses and crew fees (the database
 * cascades). Payouts already made to crew stay in their pay history.
 */
export function deleteBooking(bookingId: string) {
  const i = bookings.findIndex((b) => b.id === bookingId);
  if (i < 0) return;
  bookings.splice(i, 1);
  bump();
  void send('delete the booking', () => must(supabase.from('events').delete().eq('id', bookingId)));
}

/** Delete one function of a booking, with its crew and shot list. A booking keeps at least one. */
export function deleteFunction(bookingId: string, fnId: string) {
  const i = bookings.findIndex((x) => x.id === bookingId);
  const b = bookings[i];
  if (!b || b.functions.length < 2) return;
  // A new booking object, so screens holding the old one redraw.
  bookings[i] = { ...b, functions: b.functions.filter((f) => f.id !== fnId) };
  bump();
  void send('delete the function', () => must(supabase.from('event_functions').delete().eq('id', fnId)));
}

export function assignCrew(fnId: string, crew: string[], jobs: Record<string, string>, lead?: string) {
  const fn = fnById(fnId);
  if (!fn) return;
  fn.crew = crew;
  fn.jobs = { ...fn.jobs, ...jobs };
  fn.lead = lead ?? crew[0];
  bump();
  void send('save the crew', () =>
    rpc('assign_crew', {
      p_function: fnId,
      p_crew: crew.map((id) => ({ member_id: id, job: jobs[id] ?? fn.jobs?.[id] ?? null })),
      p_lead: lead ?? crew[0] ?? null,
    }),
  );
}

// ------------------------------------------------------------ on the day

/** Tick or untick a shot. Whoever ticks it is recorded, with the time. */
export function toggleShot(fnId: string, shotId: string, by: string, at: string) {
  const s = fnById(fnId)?.shots?.find((x) => x.id === shotId);
  if (!s) return;
  const done = !s.doneBy;
  if (done) {
    s.doneBy = by;
    s.doneAt = at;
  } else {
    s.doneBy = undefined;
    s.doneAt = undefined;
  }
  bump();
  void send('update the shot list', () => rpc('toggle_shot', { p_item: shotId, p_done: done }));
}

export function addShot(fnId: string, title: string) {
  const fn = fnById(fnId);
  if (!fn) return;
  const id = newId();
  (fn.shots ??= []).push({ id, title });
  bump();
  void send('add the shot', () => rpc('add_shot', { p_function: fnId, p_text: title, p_id: id }));
}

/** The crew finishes: cards used, whether they're backed up, and who edits. */
export function wrapFunction(fnId: string, w: NonNullable<Fn['wrap']>) {
  const fn = fnById(fnId);
  if (!fn) return;
  fn.wrap = { ...w, editor: fn.wrap?.editor ?? w.editor };
  bump();
  void send('wrap up', () => rpc('wrap_function', { p_function: fnId, p_cards: w.cards, p_backed_up: w.backedUp, p_editor: w.editor ?? null }));
}

/** The cards from a wrapped shoot are safely copied; they can be formatted now. */
export function markBackedUp(fnId: string) {
  const w = fnById(fnId)?.wrap;
  if (w) w.backedUp = true;
  bump();
  void send('mark the backup', () => rpc('mark_backed_up', { p_function: fnId }));
}

// ------------------------------------------------------------ editing & delivery

/** An editor picks up a shot function; the booking's first unstarted deliverable becomes their job. */
export function takeEditing(fnId: string, editor: string) {
  const b = bookings.find((x) => x.functions.some((f) => f.id === fnId));
  const fn = b?.functions.find((f) => f.id === fnId);
  if (!b || !fn?.wrap) return;
  fn.wrap.editor = editor;
  const d = b.deliverables?.find((x) => x.step === 'not_started' && !x.editor);
  if (d) {
    d.editor = editor;
    d.step = 'editing';
    d.progress ??= { done: 0, total: Number(d.detail.match(/\d+/)?.[0] ?? 0) || 100 };
  }
  bump();
  void send('take the job', () => rpc('take_editing', { p_function: fnId }));
}

export function setStep(bookingId: string, deliverableId: string, step: 'editing' | 'review', editor?: string) {
  const d = find(bookingId)?.deliverables?.find((x) => x.id === deliverableId);
  if (!d) return;
  d.step = step;
  if (editor) d.editor = editor;
  bump();
  void send('update the job', () => rpc('set_deliverable_step', { p_deliverable: deliverableId, p_step: step, p_editor: editor ?? null }));
}

export function setProgress(bookingId: string, deliverableId: string, done: number) {
  const d = find(bookingId)?.deliverables?.find((x) => x.id === deliverableId);
  if (!d?.progress) return;
  d.progress.done = Math.max(0, Math.min(d.progress.total, done));
  bump();
  void send('save progress', () => rpc('set_deliverable_progress', { p_deliverable: deliverableId, p_done: d.progress!.done }));
}

export function markDelivered(bookingId: string, deliverableId: string, balanceAsked: boolean) {
  const b = find(bookingId);
  const d = b?.deliverables?.find((x) => x.id === deliverableId);
  if (!b || !d) return;
  d.step = 'delivered';
  if (b.deliverables!.every((x) => x.step === 'delivered')) {
    b.status = 'delivered';
    b.deliveredOn = today;
    b.deliveryDue = undefined;
  }
  void balanceAsked;
  bump();
  void send('mark it delivered', () => rpc('mark_delivered', { p_deliverable: deliverableId, p_gallery_url: null }));
}

// ------------------------------------------------------------ team

export function answerJoin(requestId: string, approve: boolean) {
  const i = joinRequests.findIndex((r) => r.id === requestId);
  if (i < 0) return;
  const [r] = joinRequests.splice(i, 1);
  if (approve) team.push({ id: r.id, name: r.name, role: r.role, phone: '', joined: today, away: [], usesApp: true });
  bump();
  void send(approve ? 'approve the request' : 'decline the request', () => rpc('review_join_request', { p_request: requestId, p_approve: approve }));
}

export function setRole(memberId: string, role: Role) {
  const m = team.find((x) => x.id === memberId);
  if (m) m.role = role;
  bump();
  void send('change the role', () => rpc('set_member_role', { p_member: memberId, p_role: role }));
}

export function removeMember(memberId: string) {
  const i = team.findIndex((x) => x.id === memberId);
  // Their name stays on past shoots and pay history.
  if (i >= 0) former.push({ id: memberId, name: team.splice(i, 1)[0].name });
  for (const b of bookings) for (const f of b.functions) f.crew = f.crew.filter((c) => c !== memberId);
  bump();
  void send('remove them', () => rpc('remove_member', { p_member: memberId }));
}

export function addAway(memberId: string, from: string, to: string, reason: string) {
  team.find((x) => x.id === memberId)?.away.push({ from, to, reason });
  bump();
  void send('save the days away', () =>
    must(supabase.from('member_away').insert({ member_id: memberId, studio_id: STUDIO.id, from_date: from, to_date: to, reason: reason.trim() || null })),
  );
}

/** Everything in Alerts has been seen. */
export function markAlertsRead() {
  for (const a of activity) a.unread = false;
  bump();
  void send('mark alerts read', () => rpc('mark_alerts_read', {}));
}

// ------------------------------------------------------------ the owner's ledger

/** Something spent from a booking's money. `e.id` must be from newId(). */
export function addExpense(bookingId: string, e: Expense) {
  const b = bookings.find((x) => x.id === bookingId);
  if (!b) return;
  b.expenses = [...(b.expenses ?? []), e];
  bump();
  void send('save the expense', () =>
    must(
      supabase.from('event_expenses').insert({
        id: e.id,
        event_id: bookingId,
        studio_id: STUDIO.id,
        category: e.category,
        label: e.label.trim(),
        amount_paise: e.amountPaise,
        spent_on: e.spent,
      }),
    ),
  );
}

export function removeExpense(bookingId: string, expenseId: string) {
  const i = bookings.findIndex((x) => x.id === bookingId);
  const b = bookings[i];
  if (!b?.expenses) return;
  // A new booking object, so screens holding the old one redraw.
  bookings[i] = { ...b, expenses: b.expenses.filter((x) => x.id !== expenseId) };
  bump();
  void send('delete the expense', () => must(supabase.from('event_expenses').delete().eq('id', expenseId)));
}

/** What a person earns for a booking. Zero or less clears it. */
export function setCrewFee(bookingId: string, memberId: string, amountPaise: number) {
  const b = bookings.find((x) => x.id === bookingId);
  if (!b) return;
  const fees = { ...(b.crewFees ?? {}) };
  if (amountPaise > 0) fees[memberId] = amountPaise;
  else delete fees[memberId];
  b.crewFees = Object.keys(fees).length ? fees : undefined;
  bump();
  void send('save the fee', () =>
    amountPaise > 0
      ? must(
          supabase
            .from('crew_fees')
            .upsert({ event_id: bookingId, member_id: memberId, studio_id: STUDIO.id, amount_paise: amountPaise }, { onConflict: 'event_id,member_id' }),
        )
      : must(supabase.from('crew_fees').delete().eq('event_id', bookingId).eq('member_id', memberId)),
  );
}

/** Money handed to a team member. `p.id` must be from newId(). */
export function payCrew(p: CrewPayment) {
  crewPayments.push(p);
  bump();
  void send('save the payment', () =>
    must(
      supabase.from('crew_payments').insert({
        id: p.id,
        studio_id: STUDIO.id,
        member_id: p.member,
        event_id: p.booking ?? null,
        amount_paise: p.amountPaise,
        paid_on: p.paidOn,
        method: p.method ?? null,
        note: p.note?.trim() || null,
      }),
    ),
  );
}

export function removeCrewPayment(paymentId: string) {
  const i = crewPayments.findIndex((x) => x.id === paymentId);
  if (i >= 0) crewPayments.splice(i, 1);
  bump();
  void send('delete the payment', () => must(supabase.from('crew_payments').delete().eq('id', paymentId)));
}

// ------------------------------------------------------------ crew without the app

/** Someone the owner assigns and pays who doesn't use the app. `id` must be from newId(). */
export function addMember(o: { id: string; name: string; phone: string; role: Exclude<Role, 'owner'> }) {
  team.push({ id: o.id, name: o.name.trim(), role: o.role, phone: o.phone.trim(), joined: today, away: [], usesApp: false });
  bump();
  void send('add them to the team', () => rpc('add_member', { p_id: o.id, p_name: o.name, p_phone: o.phone, p_role: o.role }));
}

export function updateMember(memberId: string, name: string, phone: string) {
  const m = team.find((x) => x.id === memberId);
  if (!m) return;
  m.name = name.trim();
  m.phone = phone.trim();
  bump();
  void send('save their details', () => rpc('update_member', { p_member: memberId, p_name: name, p_phone: phone }));
}
