import type { Href } from 'expo-router';

import type { Booking, JoinRequest } from '@/data/sample';

/**
 * Everything that needs someone to act, most urgent first. Derived from the
 * bookings rather than stored: an item disappears by itself once the thing
 * behind it is done (the balance paid, the crew assigned).
 *
 * Home shows the first few; the Alerts screen shows all of them.
 */

export type ActionKind = 'payment' | 'delivery' | 'join' | 'crew' | 'inquiry';

export type ActionItem = {
  id: string;
  kind: ActionKind;
  title: string;
  detail: string;
  /** Short and relative: "5d overdue", "Due today", "Sun". */
  when: string;
  urgent: boolean;
  /** The verb on the button. */
  action: string;
  /** The screen that deals with it. */
  href: Href;
};

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const days = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);
const weekday = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short' });
const inr = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(paise / 100);

function dueLabel(today: string, due: string): string {
  const d = days(today, due);
  if (d < 0) return `${-d}d overdue`;
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  return `Due ${weekday(due)}`;
}

export function actionItems(
  bookings: Booking[],
  joinRequests: JoinRequest[],
  today: string,
  /** Payments and deliveries due within this many days are listed too. */
  horizonDays = 7
): ActionItem[] {
  const items: (ActionItem & { rank: number })[] = [];

  for (const b of bookings) {
    if (b.status === 'cancelled') continue;
    const balance = b.pricePaise - b.paidPaise;

    if (b.paymentDue && balance > 0 && days(today, b.paymentDue) <= horizonDays) {
      const late = b.paymentDue < today;
      items.push({
        id: `pay-${b.id}`,
        kind: 'payment',
        title: `${b.client} balance`,
        detail: `${inr(balance)} pending`,
        when: dueLabel(today, b.paymentDue),
        urgent: late,
        action: 'Remind',
        href: { pathname: '/booking/[id]', params: { id: b.id, tab: 'payments' } },
        rank: late ? 0 : 50,
      });
    }

    if (b.deliveryDue && (b.status === 'shot' || b.status === 'editing') && days(today, b.deliveryDue) <= horizonDays) {
      const late = b.deliveryDue <= today;
      items.push({
        id: `del-${b.id}`,
        kind: 'delivery',
        title: `${b.client} delivery`,
        detail: b.deliverable ?? 'Gallery',
        when: dueLabel(today, b.deliveryDue),
        urgent: late,
        action: 'Open',
        href: { pathname: '/booking/[id]', params: { id: b.id } },
        rank: late ? 10 : 60,
      });
    }

    if (b.status === 'booked') {
      for (const f of b.functions) {
        if (f.crew.length === 0 && f.date >= today) {
          const soon = days(today, f.date) <= 3;
          items.push({
            id: `crew-${f.id}`,
            kind: 'crew',
            title: `${b.client} · ${f.name}`,
            detail: 'No crew assigned',
            when: days(today, f.date) === 0 ? 'Today' : days(today, f.date) === 1 ? 'Tomorrow' : weekday(f.date),
            urgent: soon,
            action: 'Assign',
            href: { pathname: '/function/[id]', params: { id: f.id, booking: b.id } },
            rank: soon ? 20 : 40,
          });
        }
      }
    }

    if (b.status === 'inquiry') {
      items.push({
        id: `inq-${b.id}`,
        kind: 'inquiry',
        title: `New inquiry · ${b.client}`,
        detail: `${b.type}${b.functions[0] ? ` on ${parse(b.functions[0].date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}`,
        when: 'Not replied',
        urgent: false,
        action: 'Reply',
        href: { pathname: '/booking/[id]', params: { id: b.id } },
        rank: 35,
      });
    }
  }

  for (const r of joinRequests) {
    items.push({
      id: `join-${r.id}`,
      kind: 'join',
      title: `${r.name} wants to join`,
      detail: `As ${r.role === 'editor' ? 'an editor' : 'a shooter'}`,
      when: r.requestedOn === today ? 'Today' : weekday(r.requestedOn),
      urgent: false,
      action: 'Review',
      href: '/(tabs)/team',
      rank: 30,
    });
  }

  return items.sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...item }) => item);
}
