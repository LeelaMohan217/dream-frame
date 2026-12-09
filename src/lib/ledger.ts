/**
 * Owner-only money sums, computed from booking milestones. Pure, so the
 * Revenue screen, the Still-due list and Profile all agree, and Node can test it.
 * In the database this is a view over `payments` that RLS limits to the owner.
 */
import type { Booking, Milestone } from '../data/sample';

export type DueKind = 'overdue' | 'upcoming' | 'delivery';
export type Due = { booking: Booking; milestone: Milestone; kind: DueKind };

/** Every unpaid milestone on a live booking: overdue first, then by date, then the ones tied to delivery. */
export function dues(bookings: Booking[], today: string): Due[] {
  const rank = { overdue: 0, upcoming: 1, delivery: 2 } as const;
  return bookings
    .filter((b) => b.status !== 'cancelled' && b.status !== 'inquiry')
    .flatMap((b) =>
      (b.milestones ?? [])
        .filter((m) => !m.paidOn)
        .map((m): Due => ({ booking: b, milestone: m, kind: !m.due ? 'delivery' : m.due < today ? 'overdue' : 'upcoming' })),
    )
    .sort((x, y) => rank[x.kind] - rank[y.kind] || (x.milestone.due ?? '').localeCompare(y.milestone.due ?? ''));
}

export const sum = (list: { milestone: Milestone }[]) => list.reduce((t, d) => t + d.milestone.amountPaise, 0);

/** Payments received between two dates, inclusive. */
export function collected(bookings: Booking[], from: string, to: string) {
  const paid = bookings.flatMap((b) => (b.milestones ?? []).filter((m) => m.paidOn && m.paidOn >= from && m.paidOn <= to));
  return { paise: paid.reduce((t, m) => t + m.amountPaise, 0), count: paid.length };
}

/** The first and last day of the month holding `iso`. */
export function monthRange(iso: string): [string, string] {
  const [y, m] = iso.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  return [`${y}-${mm}-01`, `${y}-${mm}-${String(last).padStart(2, '0')}`];
}

/** Indian financial year (April to March) holding `iso`, as "26–27". */
export function fyLabel(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${String(start).slice(2)}–${String(start + 1).slice(2)}`;
}
