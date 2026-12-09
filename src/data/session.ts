import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { clearStudio, emptyMirror, fetchStudio, restoreCache, type Me } from '@/data/remote';
import { activity, bookings, STUDIO, joinRequests, packages, team, today, type Role } from '@/data/sample';
import { answerJoin, bump, refresh, removeMember, setFetcher } from '@/data/store';
import { INVITE_CODES, sameNumber, scoped } from '@/lib/access';
import { humanError } from '@/lib/errors';
import { live, supabase } from '@/lib/supabase';

/**
 * Who is using the app.
 *
 * loading → checking a saved sign-in (the splash screen stays up)
 * out     → sign-in and code screens
 * new     → a number nobody knows: start a studio or join one
 * waiting → asked to join; the owner hasn't approved yet
 * in      → a member, with a role
 *
 * Live, this follows Supabase Auth (SMS codes) and the member's row in
 * `members`. Without a Supabase project it plays the same flow over the
 * sample studio.
 */
export type Phase = 'loading' | 'out' | 'new' | 'waiting' | 'in';
export type Session = {
  phase: Phase;
  phone: string;
  memberId?: string;
  pending?: { requestId: string; name: string; role: Exclude<Role, 'owner'> };
};

// The sample opens signed in as the owner, so every screen is one tap away.
let session: Session = live ? { phase: 'loading', phone: '' } : { phase: 'in', phone: '+91 98450 00000', memberId: 'asha' };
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

/**
 * How a live app signs in. "anonymous": no sign-in screen, each phone gets its
 * own account on first launch (Supabase "anonymous sign-ins"); losing the
 * app's data loses that account. "phone": SMS codes. Set EXPO_PUBLIC_SIGN_IN.
 */
export const anonymous = live && process.env.EXPO_PUBLIC_SIGN_IN === 'anonymous';

/** "+91 98450 00000" -> "+919845000000", as Supabase Auth wants it. */
const e164 = (phone: string) => `+${phone.replace(/\D/g, '')}`;

// ------------------------------------------------------------ live session

const ME = 'dreamframe.me.v1';
let poll: ReturnType<typeof setInterval> | undefined;
/** The real signed-in member (session.memberId can be someone else under "View as"). */
let current: Me | undefined;

function stopPolling() {
  clearInterval(poll);
  poll = undefined;
}

/**
 * Where does this signed-in number belong? Reads the member row (or a pending
 * join request) and moves to the matching phase, loading the studio first so
 * Home never flashes empty.
 */
async function enter(): Promise<void> {
  const { data: auth } = await supabase.auth.getSession();
  let user = auth.session?.user;
  if (!user && anonymous) {
    // First launch on this phone: make its account.
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) {
      set({ phase: 'out' }); // offline: the start screen offers to try again
      throw error;
    }
    user = data.user ?? undefined;
  }
  if (!user) {
    await leave();
    return;
  }
  const phone = user.phone ? `+${user.phone.replace(/^\+/, '')}` : session.phone;

  const { data: row, error } = await supabase
    .from('members')
    .select('id, role, alerts_read_at')
    .eq('user_id', user.id)
    .is('left_at', null)
    .maybeSingle();

  if (error) {
    // Offline. Already in: keep what is on screen. Opening the app: show the
    // last studio this phone saw, if there is one.
    if (session.phase !== 'loading') throw error;
    const saved = await AsyncStorage.getItem(ME).catch(() => null);
    if (saved && (await restoreCache())) {
      const me = JSON.parse(saved) as Me;
      current = me;
      setFetcher(() => fetchStudio(me));
      bump();
      set({ phase: 'in', memberId: me.memberId, phone, pending: undefined });
      return;
    }
    if (session.phase === 'loading') set({ phase: 'out' });
    throw error;
  }

  if (row) {
    const me: Me = { memberId: row.id, role: row.role, alertsReadAt: row.alerts_read_at };
    const fetch = () => fetchStudio(me);
    if (session.phase === 'in' && current?.memberId === me.memberId && current.role === me.role) {
      // Already in: a routine refresh, which never overwrites a change still
      // on its way to the server, and keeps "View as".
      current = me;
      setFetcher(fetch);
      await refresh();
      return;
    }
    current = me;
    setFetcher(fetch);
    (await fetch())();
    bump();
    void AsyncStorage.setItem(ME, JSON.stringify(me)).catch(() => {});
    stopPolling();
    // Pick up what the rest of the team did, and role changes, every minute.
    poll = setInterval(() => void recheck(), 60_000);
    set({ phase: 'in', memberId: me.memberId, phone, pending: undefined });
    return;
  }

  current = undefined;
  setFetcher(null);
  emptyMirror();
  const { data: req } = await supabase.rpc('my_join_request');
  if (req) {
    const r = req as { id: string; name: string; role: Exclude<Role, 'owner'>; studio_name: string; owner_name: string | null };
    STUDIO.name = r.studio_name;
    STUDIO.owner = r.owner_name?.split(' ')[0] ?? 'The owner';
    // Approval arrives while this screen is open.
    stopPolling();
    poll = setInterval(() => void recheck(), 8_000);
    set({ phase: 'waiting', phone, memberId: undefined, pending: { requestId: r.id, name: r.name, role: r.role } });
  } else {
    stopPolling();
    set({ phase: 'new', phone, memberId: undefined, pending: undefined });
  }
}

/** Re-read membership (approval, a role change, removal) and the studio. */
async function recheck() {
  try {
    await enter();
  } catch {
    // offline; try again on the next tick
  }
}

async function leave() {
  stopPolling();
  current = undefined;
  setFetcher(null);
  await clearStudio();
  await AsyncStorage.removeItem(ME).catch(() => {});
  set({ phase: 'out', memberId: undefined, pending: undefined });
}

/** Anonymous mode, after a failed first launch (no internet): try again. */
export async function getStarted(): Promise<string | null> {
  try {
    await enter();
    return null;
  } catch (e) {
    return humanError(e);
  }
}

/**
 * A shooter or editor leaves the studio. Live, they stay signed in and land
 * on Welcome, free to join another team with a new code.
 */
export async function leaveStudio(): Promise<string | null> {
  if (!live) {
    const id = session.memberId;
    signOut();
    if (id) removeMember(id);
    return null;
  }
  const { error } = await supabase.rpc('leave_studio');
  if (error) return humanError(error);
  await recheck();
  return null;
}

if (live) {
  emptyMirror();
  void recheck();
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') void leave();
  });
  AppState.addEventListener('change', (state) => {
    if (state === 'active' && session.phase !== 'out' && session.phase !== 'loading') void recheck();
  });
}

/** Pull to refresh. */
export const reload = () => (live ? refresh() : Promise.resolve());

// ------------------------------------------------------------ sign-in

/** Sends the SMS code. Resolves to an error to show, or null. */
export async function sendCode(): Promise<string | null> {
  if (!live) return null;
  const { error } = await supabase.auth.signInWithOtp({ phone: e164(session.phone) });
  return error ? humanError(error) : null;
}

/** Checks the SMS code. Resolves to an error to show, or null when signed in. */
export async function verifyCode(code: string): Promise<string | null> {
  if (!live) {
    if (code === '000000') return 'That code is wrong.';
    verified();
    return null;
  }
  const { error } = await supabase.auth.verifyOtp({ phone: e164(session.phone), token: code, type: 'sms' });
  if (error) return humanError(error);
  try {
    await enter();
  } catch (e) {
    return humanError(e);
  }
  return null;
}

/** Sample only: after the SMS code, a known number goes straight in, a new one chooses. */
function verified() {
  const m = team.find((x) => x.phone && sameNumber(x.phone, session.phone));
  set(m ? { phase: 'in', memberId: m.id } : { phase: 'new', memberId: undefined });
}

// ------------------------------------------------------------ first run

/** Ask to join with an invite code. Resolves to an error to show, or null. */
export async function requestJoin(code: string, name: string): Promise<string | null> {
  if (live) {
    const { error } = await supabase.rpc('request_join', { p_code: code, p_name: name.trim() || 'New member' });
    if (error) return humanError(error);
    await recheck();
    return null;
  }
  const role = INVITE_CODES[code.replace(/[^A-Za-z0-9]/g, '').toUpperCase()];
  if (!role) return 'That code is not valid. Ask the studio owner for a new one.';
  const requestId = `jr${Date.now()}`;
  joinRequests.push({ id: requestId, name: name.trim() || 'New member', role, requestedOn: today });
  set({ phase: 'waiting', pending: { requestId, name, role } });
  return null;
}

/** Sample only: the owner approved, the request becomes a member. Live, approval arrives by itself. */
export function approvedForSample() {
  const p = session.pending;
  if (!p) return;
  answerJoin(p.requestId, true);
  const m = team.find((x) => x.id === p.requestId);
  if (m) m.phone = session.phone;
  set({ phase: 'in', memberId: p.requestId, pending: undefined });
}

export async function cancelJoin() {
  const p = session.pending;
  if (live) {
    stopPolling();
    if (p) await supabase.from('join_requests').update({ status: 'cancelled' }).eq('id', p.requestId);
    set({ phase: 'new', pending: undefined });
    return;
  }
  if (p) {
    const i = joinRequests.findIndex((r) => r.id === p.requestId);
    if (i >= 0) joinRequests.splice(i, 1);
  }
  set({ phase: 'new', pending: undefined });
}

/** A new studio starts empty, with you as its owner. Resolves to an error to show, or null. */
export async function startStudio(o: { studio: string; name: string; city: string }): Promise<string | null> {
  if (live) {
    const { error } = await supabase.rpc('create_studio', { p_name: o.studio.trim(), p_display_name: o.name.trim(), p_city: o.city.trim() || null });
    if (error) return humanError(error);
    try {
      await enter();
    } catch (e) {
      return humanError(e);
    }
    return null;
  }
  bookings.length = 0;
  packages.length = 0;
  joinRequests.length = 0;
  activity.length = 0;
  team.splice(0, team.length, { id: 'me', name: o.name.trim(), role: 'owner', phone: session.phone, joined: today, away: [] });
  STUDIO.name = o.studio.trim();
  STUDIO.owner = o.name.trim().split(' ')[0];
  STUDIO.city = o.city.trim();
  set({ phase: 'in', memberId: 'me' });
  return null;
}

export function signOut() {
  if (live) {
    void supabase.auth.signOut().finally(() => void leave());
    return;
  }
  set({ phase: 'out', memberId: undefined, pending: undefined });
}

/** See the app as another member without signing out (Profile → View as). */
export const viewAs = (memberId: string) => set({ memberId });
