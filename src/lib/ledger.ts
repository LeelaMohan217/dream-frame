/**
 * Owner-only money sums, computed from booking milestones. Pure, so the
 * Revenue screen, the Still-due list and Profile all agree, and Node can test it.
 * In the database this is a view over `payments` that RLS limits to the owner.
 */
import type { Booking, CrewPayment, ExpenseCategory, Milestone } from '../data/sample';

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

// ------------------------------------------------------------ costs and pay

export const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  travel: 'Travel',
  food: 'Food',
  equipment: 'Equipment rent',
  printing: 'Printing & album',
  crew: 'Outside crew',
  other: 'Other',
};

/**
 * One booking's money, both ways. "Left for you now" is what is actually in
 * hand: received, less what was spent and what the team has been paid for
 * it. "Profit when settled" assumes the client pays in full and every fee is
 * paid.
 */
export function bookingMoney(b: Booking, pays: CrewPayment[]) {
  const spent = (b.expenses ?? []).reduce((t, e) => t + e.amountPaise, 0);
  const fees = Object.values(b.crewFees ?? {}).reduce((t, f) => t + f, 0);
  const paidToTeam = pays.filter((p) => p.booking === b.id).reduce((t, p) => t + p.amountPaise, 0);
  return {
    price: b.pricePaise,
    received: b.paidPaise,
    spent,
    fees,
    paidToTeam,
    owedToTeam: Math.max(fees - paidToTeam, 0),
    inHand: b.paidPaise - spent - paidToTeam,
    profit: b.pricePaise - spent - fees,
  };
}

/** What one person has earned across bookings, what they were paid, and what is still owed. */
export function memberPay(memberId: string, bookings: Booking[], pays: CrewPayment[]) {
  const jobs = bookings
    .filter((b) => b.crewFees?.[memberId] !== undefined)
    .map((b) => ({ booking: b, feePaise: b.crewFees![memberId], paidPaise: pays.filter((p) => p.member === memberId && p.booking === b.id).reduce((t, p) => t + p.amountPaise, 0) }));
  const mine = pays.filter((p) => p.member === memberId).sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  const earned = jobs.reduce((t, j) => t + j.feePaise, 0);
  const paid = mine.reduce((t, p) => t + p.amountPaise, 0);
  return { jobs, payments: mine, earned, paid, owed: earned - paid };
}

/** Spent on bookings and paid to the team between two dates, inclusive. */
export function outgoings(bookings: Booking[], pays: CrewPayment[], from: string, to: string) {
  const spent = bookings.flatMap((b) => b.expenses ?? []).filter((e) => e.spent >= from && e.spent <= to).reduce((t, e) => t + e.amountPaise, 0);
  const team = pays.filter((p) => p.paidOn >= from && p.paidOn <= to).reduce((t, p) => t + p.amountPaise, 0);
  return { spent, team };
}

/**
 * A price split into milestone amounts, exactly as `confirm_booking` saves
 * them: each part rounds to whole rupees and the last takes the remainder,
 * so the parts always add up to the price.
 */
export function splitAmounts(pricePaise: number, split: { pct: number }[]): number[] {
  let left = pricePaise;
  return split.map((s, i) => {
    const amount = i === split.length - 1 ? left : Math.round((pricePaise * s.pct) / 100 / 100) * 100;
    left -= amount;
    return amount;
  });
}
