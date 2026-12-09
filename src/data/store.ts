import { useSyncExternalStore } from 'react';

import { bookings, joinRequests, packages, team, today, type Booking, type Fn, type Milestone, type Package, type Role } from '@/data/sample';

/**
 * Until Supabase is wired up, the sample data is the database: actions change
 * it in place and every screen that calls `useStudio()` re-renders. Each
 * action mirrors an RPC the real backend will have, so screens won't change
 * when the data source does.
 */

let version = 0;
const listeners = new Set<() => void>();
const bump = () => {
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

const find = (id: string) => bookings.find((b) => b.id === id);
const fnById = (fnId: string) => bookings.flatMap((b) => b.functions).find((f) => f.id === fnId);

/** Next unpaid dated milestone becomes the booking's payment due date. */
function refreshDue(b: Booking) {
  b.paymentDue = b.milestones?.find((m) => !m.paidOn && m.due)?.due;
}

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
    b.milestones!.splice(b.milestones!.indexOf(m), 0, { id: `p${Date.now()}`, label: `${m.label} (part)`, amountPaise: o.amountPaise, paidOn: o.on ?? today, method: o.method });
  }
  refreshDue(b);
  bump();
}

export function assignCrew(fnId: string, crew: string[], jobs: Record<string, string>, lead?: string) {
  const fn = fnById(fnId);
  if (!fn) return;
  fn.crew = crew;
  fn.jobs = { ...fn.jobs, ...jobs };
  fn.lead = lead ?? crew[0];
  bump();
}

export function saveFunction(bookingId: string, fn: Fn) {
  const b = find(bookingId);
  if (!b) return;
  const i = b.functions.findIndex((f) => f.id === fn.id);
  if (i >= 0) b.functions[i] = fn;
  else b.functions.push(fn);
  b.functions.sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start));
  bump();
}

export function confirmBooking(bookingId: string, o: { pricePaise: number; split: { label: string; pct: number }[]; advancePaise: number; method: NonNullable<Milestone['method']> }) {
  const b = find(bookingId);
  if (!b) return;
  b.status = 'booked';
  b.pricePaise = o.pricePaise;
  b.paidPaise = o.advancePaise;
  b.milestones = o.split.map((s, i) => {
    const amountPaise = Math.round((o.pricePaise * s.pct) / 100 / 100) * 100;
    return i === 0
      ? { id: `m${i}`, label: s.label, amountPaise, paidOn: today, method: o.method }
      : { id: `m${i}`, label: s.label, amountPaise, dueText: s.label === 'Delivery' ? 'With the photos' : undefined };
  });
  refreshDue(b);
  bump();
}

export function addBooking(b: Booking) {
  bookings.push(b);
  bump();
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
}

export function setStep(bookingId: string, deliverableId: string, step: 'editing' | 'review', editor?: string) {
  const d = find(bookingId)?.deliverables?.find((x) => x.id === deliverableId);
  if (!d) return;
  d.step = step;
  if (editor) d.editor = editor;
  bump();
}

export function answerJoin(requestId: string, approve: boolean) {
  const i = joinRequests.findIndex((r) => r.id === requestId);
  if (i < 0) return;
  const [r] = joinRequests.splice(i, 1);
  if (approve) team.push({ id: r.id, name: r.name, role: r.role, phone: '', joined: today, away: [] });
  bump();
}

export function setRole(memberId: string, role: Role) {
  const m = team.find((x) => x.id === memberId);
  if (m) m.role = role;
  bump();
}

export function removeMember(memberId: string) {
  const i = team.findIndex((x) => x.id === memberId);
  if (i >= 0) team.splice(i, 1);
  for (const b of bookings) for (const f of b.functions) f.crew = f.crew.filter((c) => c !== memberId);
  bump();
}

export function addAway(memberId: string, from: string, to: string, reason: string) {
  team.find((x) => x.id === memberId)?.away.push({ from, to, reason });
  bump();
}

/** Tick or untick a shot. Whoever ticks it is recorded, with the time. */
export function toggleShot(fnId: string, shotId: string, by: string, at: string) {
  const s = fnById(fnId)?.shots?.find((x) => x.id === shotId);
  if (!s) return;
  if (s.doneBy) {
    s.doneBy = undefined;
    s.doneAt = undefined;
  } else {
    s.doneBy = by;
    s.doneAt = at;
  }
  bump();
}

export function addShot(fnId: string, title: string) {
  const fn = fnById(fnId);
  if (!fn) return;
  (fn.shots ??= []).push({ id: `n${Date.now()}`, title });
  bump();
}

/** The cards from a wrapped shoot are safely copied; they can be formatted now. */
export function markBackedUp(fnId: string) {
  const w = fnById(fnId)?.wrap;
  if (w) w.backedUp = true;
  bump();
}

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
}

export function setProgress(bookingId: string, deliverableId: string, done: number) {
  const d = find(bookingId)?.deliverables?.find((x) => x.id === deliverableId);
  if (!d?.progress) return;
  d.progress.done = Math.max(0, Math.min(d.progress.total, done));
  bump();
}

export function addPackage(p: Package) {
  packages.push(p);
  bump();
}
