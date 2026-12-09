/**
 * What each role may see, as a pure function over the studio's bookings.
 * This mirrors the RLS policies the database will enforce; the app uses it so
 * the sample behaves the same way. Hiding here is a courtesy: RLS is the rule.
 *
 * - Owner: everything.
 * - Shooter: only the functions they're crewed on. No money, no deliverables.
 * - Editor: their own functions, plus every booking in the shot → editing →
 *   delivered queue with its deliverables. No money.
 */
import type { Booking, Role } from '../data/sample';

export type Viewer = { id: string; role: Role };

const QUEUE: Booking['status'][] = ['shot', 'editing', 'delivered'];

/** A booking with every money field removed. Money lives in owner-only tables. */
function withoutMoney(b: Booking): Booking {
  return { ...b, pricePaise: 0, paidPaise: 0, paymentDue: undefined, milestones: undefined, extras: undefined };
}

export function scoped(all: Booking[], me: Viewer): Booking[] {
  if (me.role === 'owner') return all;
  const out: Booking[] = [];
  for (const b of all) {
    if (b.status === 'inquiry' || b.status === 'cancelled') continue;
    const mine = b.functions.filter((f) => f.crew.includes(me.id));
    if (me.role === 'shooter') {
      if (mine.length) out.push({ ...withoutMoney(b), functions: mine, deliverables: undefined });
      continue;
    }
    const inQueue = QUEUE.includes(b.status) || b.functions.some((f) => f.wrap) || (b.deliverables ?? []).some((d) => d.editor === me.id);
    if (!mine.length && !inQueue) continue;
    out.push({ ...withoutMoney(b), functions: inQueue ? b.functions : mine, deliverables: inQueue ? b.deliverables : undefined });
  }
  return out;
}

/** Invite codes name the role the newcomer joins as. */
export const INVITE_CODES: Record<string, Exclude<Role, 'owner'>> = { DF7K2Q: 'shooter', DF7M4E: 'editor' };

/** The last ten digits, so "+91 98450 00000" and "9845000000" match. */
export const sameNumber = (a: string, b: string) => {
  const d = (s: string) => s.replace(/\D/g, '').slice(-10);
  return d(a).length === 10 && d(a) === d(b);
};
