import type { Booking, Fn, Member } from '@/data/sample';

/**
 * Calendar maths. Pure functions over YYYY-MM-DD strings so they are easy to
 * test and never trip over time zones.
 */

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
export const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function addDays(iso: string, n: number): string {
  const d = parse(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
}

/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  const dow = (parse(iso).getDay() + 6) % 7; // Mon = 0
  return addDays(iso, -dow);
}

export const weekOf = (iso: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(iso), i));

/** Six rows of seven days covering the month of `iso`, starting on a Monday. */
export function monthGrid(iso: string): string[] {
  const first = `${iso.slice(0, 7)}-01`;
  const start = weekStart(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export const sameMonth = (a: string, b: string) => a.slice(0, 7) === b.slice(0, 7);

export function addMonths(iso: string, n: number): string {
  const d = parse(`${iso.slice(0, 7)}-01`);
  d.setMonth(d.getMonth() + n);
  return toIso(d);
}

export const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export type Shoot = { booking: Booking; fn: Fn; tentative: boolean };

/** Every function of every live booking, in time order. Inquiries are tentative. */
export function allShoots(bookings: Booking[]): Shoot[] {
  return bookings
    .filter((b) => b.status !== 'cancelled')
    .flatMap((b) => b.functions.map((fn) => ({ booking: b, fn, tentative: b.status === 'inquiry' })))
    .sort((x, y) => (x.fn.date + x.fn.start).localeCompare(y.fn.date + y.fn.start));
}

export const shootsOn = (shoots: Shoot[], iso: string) => shoots.filter((s) => s.fn.date === iso);

/** Free stretches of at least `min` minutes between 8 AM and 11 PM. */
export function freeGaps(dayShoots: Shoot[], min = 120, from = '08:00', to = '23:00'): { start: string; end: string; mins: number }[] {
  const busy = dayShoots
    .filter((s) => !s.tentative)
    .map((s) => [minutes(s.fn.start), minutes(s.fn.end)] as const)
    .sort((a, b) => a[0] - b[0]);
  const gaps: { start: string; end: string; mins: number }[] = [];
  let cursor = minutes(from);
  const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  for (const [s, e] of [...busy, [minutes(to), minutes(to)] as const]) {
    if (s - cursor >= min) gaps.push({ start: fmt(cursor), end: fmt(s), mins: s - cursor });
    cursor = Math.max(cursor, e);
  }
  return gaps;
}

/** Crew booked on two overlapping functions. One entry per pair. */
export function clashes(shoots: Shoot[]): { member: string; a: Shoot; b: Shoot }[] {
  const out: { member: string; a: Shoot; b: Shoot }[] = [];
  const live = shoots.filter((s) => !s.tentative);
  for (let i = 0; i < live.length; i++)
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      if (a.fn.date !== b.fn.date) continue;
      if (minutes(a.fn.end) <= minutes(b.fn.start) || minutes(b.fn.end) <= minutes(a.fn.start)) continue;
      for (const m of a.fn.crew) if (b.fn.crew.includes(m)) out.push({ member: m, a, b });
    }
  return out;
}

export const isAway = (m: Member, iso: string) => m.away.some((a) => a.from <= iso && iso <= a.to);

/** What a member is doing on a day: away, shooting, or free. */
export function dayState(m: Member, iso: string, shoots: Shoot[]): 'away' | 'busy' | 'free' {
  if (isAway(m, iso)) return 'away';
  return shoots.some((s) => !s.tentative && s.fn.date === iso && s.fn.crew.includes(m.id)) ? 'busy' : 'free';
}
