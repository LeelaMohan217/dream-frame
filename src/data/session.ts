import { useSyncExternalStore } from 'react';

import { activity, bookings, STUDIO, joinRequests, packages, team, today, type Role } from '@/data/sample';
import { answerJoin } from '@/data/store';
import { INVITE_CODES, sameNumber, scoped } from '@/lib/access';

/**
 * Who is using the app. Until Supabase Auth is wired up this stands in for the
 * phone sign-in and the studio membership row.
 *
 * out     → sign-in and code screens
 * new     → a number nobody knows: start a studio or join one
 * waiting → asked to join; the owner hasn't approved yet
 * in      → a member, with a role
 */
export type Phase = 'out' | 'new' | 'waiting' | 'in';
export type Session = {
  phase: Phase;
  phone: string;
  memberId?: string;
  pending?: { requestId: string; name: string; role: Exclude<Role, 'owner'> };
};

// The sample opens signed in as the owner, so every screen is one tap away.
let session: Session = { phase: 'in', phone: '+91 98450 00000', memberId: 'asha' };
const listeners = new Set<() => void>();
const set = (next: Partial<Session>) => {
  session = { ...session, ...next };
  listeners.forEach((l) => l());
};

export function useSession(): Session {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => session,
    () => session,
  );
}

/** The signed-in member, their role, and the bookings they may see. */
export function useMe() {
  const s = useSession();
  const member = team.find((m) => m.id === s.memberId);
  const role: Role = member?.role ?? 'shooter';
  return { member, role, owner: role === 'owner', visible: scoped(bookings, { id: member?.id ?? '', role }) };
}

export const setPhone = (phone: string) => set({ phone });

/** After the SMS code: a known number goes straight in, a new one chooses. */
export function verified() {
  const m = team.find((x) => x.phone && sameNumber(x.phone, session.phone));
  set(m ? { phase: 'in', memberId: m.id } : { phase: 'new', memberId: undefined });
}

/** Returns false for a code nobody issued. */
export function requestJoin(code: string, name: string): boolean {
  const role = INVITE_CODES[code.trim().toUpperCase()];
  if (!role) return false;
  const requestId = `jr${Date.now()}`;
  joinRequests.push({ id: requestId, name: name.trim() || 'New member', role, requestedOn: today });
  set({ phase: 'waiting', pending: { requestId, name, role } });
  return true;
}

/** The owner approved: the request becomes a member (sample only; really a push notification). */
export function approvedForSample() {
  const p = session.pending;
  if (!p) return;
  answerJoin(p.requestId, true);
  const m = team.find((x) => x.id === p.requestId);
  if (m) m.phone = session.phone;
  set({ phase: 'in', memberId: p.requestId, pending: undefined });
}

export function cancelJoin() {
  const p = session.pending;
  if (p) {
    const i = joinRequests.findIndex((r) => r.id === p.requestId);
    if (i >= 0) joinRequests.splice(i, 1);
  }
  set({ phase: 'new', pending: undefined });
}

/** A new studio starts empty, with you as its owner. */
export function startStudio(o: { studio: string; name: string; city: string }) {
  bookings.length = 0;
  packages.length = 0;
  joinRequests.length = 0;
  activity.length = 0;
  team.splice(0, team.length, { id: 'me', name: o.name.trim(), role: 'owner', phone: session.phone, joined: today, away: [] });
  STUDIO.name = o.studio.trim();
  STUDIO.owner = o.name.trim().split(' ')[0];
  STUDIO.city = o.city.trim();
  set({ phase: 'in', memberId: 'me' });
}

export const signOut = () => set({ phase: 'out', memberId: undefined, pending: undefined });

/** Sample only: see the app as another member without signing out. */
export const viewAs = (memberId: string) => set({ memberId });
