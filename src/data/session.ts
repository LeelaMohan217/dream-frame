import AsyncStorage from '@react-native-async-storage/async-storage';
import type { EmailOtpType } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { clearStudio, emptyMirror, fetchStudio, restoreCache, type Me } from '@/data/remote';
import { activity, bookings, crewPayments, STUDIO, joinRequests, packages, team, today, type Role } from '@/data/sample';
import { answerJoin, bump, refresh, removeMember, setFetcher } from '@/data/store';
import { INVITE_CODES, sameNumber, scoped } from '@/lib/access';
import { humanError } from '@/lib/errors';
import { clearReminders } from '@/lib/reminders';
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
  /** The confirmed email that can sign this account back in. None: losing the phone loses the account. */
  email?: string;
  /** An anonymous account: no email or phone to sign back in with, so no sign-out either. */
  guest?: boolean;
  /** The name given when registering, to fill in on Welcome. */
  name?: string;
  memberId?: string;
  pending?: { requestId: string; name: string; role: Exclude<Role, 'owner'> };
  /** An email link just signed in and a password is wanted next: after Forgot password, or after saving an anonymous account. */
  passwordFor?: 'reset' | 'backup';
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

/**
 * "email": Get started → Register or Log in, with a password (the default for
 * the sample, so its screens can be tried). "phone": SMS codes. "anonymous":
 * no sign-in at all.
 */
export const signInMode: 'email' | 'phone' | 'anonymous' = !live
  ? 'email'
  : process.env.EXPO_PUBLIC_SIGN_IN === 'anonymous' || process.env.EXPO_PUBLIC_SIGN_IN === 'email'
    ? process.env.EXPO_PUBLIC_SIGN_IN
    : 'phone';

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
  const email = user.email || undefined;
  const guest = !!user.is_anonymous;
  const name = (user.user_metadata?.name as string | undefined) || undefined;
  if (email !== session.email || guest !== !!session.guest || name !== session.name) set({ email, guest, name });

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
  clearReminders();
  current = undefined;
  setFetcher(null);
  await clearStudio();
  await AsyncStorage.removeItem(ME).catch(() => {});
  set({ phase: 'out', memberId: undefined, pending: undefined, email: undefined, guest: undefined, name: undefined, passwordFor: undefined });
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

// ------------------------------------------------------------ email links
// As in Roomly, every email is Supabase's own template with a link in it (no
// codes, so no custom SMTP is needed to edit templates). The link confirms the
// address on Supabase, then opens Dream Frame with a session in the URL, which
// openAuthLink below picks up. dreamframe://** must be on the project's
// Redirect URLs list, or Supabase sends people to the Site URL instead.

const cleanEmail = (email: string) => email.trim().toLowerCase();
/** Where an email link comes back to: dreamframe:// in a build, exp://… in Expo Go. */
const linkBack = () => Linking.createURL('/');

/**
 * An anonymous account lives only on this phone. Adding an email makes it an
 * ordinary account that can be signed back into on a new phone; it keeps the
 * same id, so the studio is untouched. The link in the email brings the
 * person back to choose a password.
 */
export async function sendBackupLink(email: string): Promise<string | null> {
  if (!live) return null;
  const { error } = await supabase.auth.updateUser({ email: cleanEmail(email) }, { emailRedirectTo: linkBack() });
  return error ? humanError(error) : null;
}

/** On a new phone, for an account saved with an email: email a sign-in link. */
export async function sendSignInLink(email: string): Promise<string | null> {
  if (!live) return null;
  const { error } = await supabase.auth.signInWithOtp({ email: cleanEmail(email), options: { shouldCreateUser: false, emailRedirectTo: linkBack() } });
  return error ? humanError(error) : null;
}

/** Forgot password: email a link that opens the app to choose a new one. */
export async function sendReset(email: string): Promise<string | null> {
  if (!live) return null;
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail(email), { redirectTo: linkBack() });
  return error ? humanError(error) : null;
}

const handledLinks = new Set<string>();

/**
 * A URL that opened the app. Resolves to undefined when it isn't from an
 * email, null when it signed in, or an error to show. Supabase puts the
 * session after # (or a ?code= / ?token_hash= depending on the template).
 */
export async function openAuthLink(url: string): Promise<string | null | undefined> {
  const [beforeHash, hash = ''] = url.split('#');
  const q = new URLSearchParams(`${beforeHash.split('?')[1] ?? ''}&${hash}`);
  const accessToken = q.get('access_token');
  const refreshToken = q.get('refresh_token');
  const code = q.get('code');
  const tokenHash = q.get('token_hash');
  const failed = q.get('error_description') || q.get('error');
  if (!accessToken && !code && !tokenHash && !failed) return undefined;
  // The same URL is reported at launch and again as an event.
  if (handledLinks.has(url)) return undefined;
  handledLinks.add(url);
  if (failed) {
    return /expired|invalid/i.test(failed) || q.get('error_code') === 'otp_expired'
      ? 'That email link has expired or was already used. Ask for a new one.'
      : failed;
  }
  if (!live) return null;
  const type = q.get('type');
  const { error } =
    accessToken && refreshToken
      ? await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
      : code
        ? await supabase.auth.exchangeCodeForSession(code)
        : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: (type ?? 'email') as EmailOtpType });
  if (error) return humanError(error);
  if (type === 'recovery') set({ passwordFor: 'reset' });
  else if (type === 'email_change' && session.guest) set({ passwordFor: 'backup' });
  try {
    await enter();
  } catch (e) {
    return humanError(e);
  }
  return null;
}

/** The sample has no inbox: play what opening each kind of link does. */
export function sampleOpenLink(kind: 'backup' | 'signin' | 'reset', email: string) {
  if (kind === 'backup') set({ email: cleanEmail(email), guest: false, passwordFor: 'backup' });
  else set({ phase: 'in', memberId: 'asha', email: SAMPLE_OWNER, passwordFor: kind === 'reset' ? 'reset' : undefined });
}

/** After a reset or backup link: the password to log in with from now on. */
export async function setNewPassword(password: string): Promise<string | null> {
  if (live) {
    const { data, error } = await supabase.auth.updateUser({ password });
    if (error) return humanError(error);
    set({ email: data.user?.email ?? session.email, guest: false });
  }
  set({ passwordFor: undefined });
  return null;
}

export const skipNewPassword = () => set({ passwordFor: undefined });

// ------------------------------------------------------------ email and password

/** Sample only: an email that "already has an account". */
const SAMPLE_OWNER = 'asha@dreamframe.in';

/**
 * Make an account. Resolves to an error, "confirm" when the email's link must
 * be opened first (Supabase "Confirm email" on), or null when signed straight in.
 */
export async function register(o: { name: string; email: string; password: string; phone: string }): Promise<string | 'confirm' | null> {
  const email = cleanEmail(o.email);
  if (!live) {
    if (email === SAMPLE_OWNER) return 'That email already has an account. Log in instead.';
    set({ email, name: o.name.trim(), phone: o.phone });
    return 'confirm';
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password: o.password,
    options: { data: { name: o.name.trim(), phone: e164(o.phone) }, emailRedirectTo: linkBack() },
  });
  // The database refuses a second account for the same number (0009); Supabase reports it only as a database error.
  if (error) return /database error/i.test(error.message) ? 'That mobile number already has an account. Log in instead.' : humanError(error);
  // An email that is already registered comes back with no identities.
  if (data.user && data.user.identities?.length === 0) return 'That email already has an account. Log in instead.';
  if (!data.session) return 'confirm';
  try {
    await enter();
  } catch (e) {
    return humanError(e);
  }
  return null;
}

/** Confirmation emails go missing (spam, typos): send another. */
export async function resendRegister(email: string): Promise<string | null> {
  if (!live) return null;
  const { error } = await supabase.auth.resend({ type: 'signup', email: cleanEmail(email), options: { emailRedirectTo: linkBack() } });
  return error ? humanError(error) : null;
}

/** An Indian mobile number in what was typed ("98450 00000", "+91 98450-00000"), as "+919845000000"; or null. */
export function mobileIn(typed: string): string | null {
  if (typed.includes('@')) return null;
  const digits = typed.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** Log in with an email or a mobile number, and a password. */
export async function logIn(who: string, password: string): Promise<string | null> {
  const mobile = mobileIn(who);
  if (!live) {
    if (mobile ? mobile !== '+919845000000' : cleanEmail(who) !== SAMPLE_OWNER) return mobile ? 'Wrong mobile number or password.' : 'Wrong email or password.';
    set({ phase: 'in', memberId: 'asha', email: SAMPLE_OWNER });
    return null;
  }
  let email = cleanEmail(who);
  if (mobile) {
    // As in Roomly: the database checks the password for the number and only
    // then says which email the account uses (migration 0009), so the lookup
    // can't be used to collect addresses. Five wrong tries lock the number.
    const { data, error } = await supabase.rpc('phone_sign_in_email', { p_phone: mobile, p_password: password });
    if (error) return humanError(error);
    if (!data) return 'Wrong mobile number or password.';
    email = data as string;
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/invalid login credentials/i.test(error.message)) return mobile ? 'Wrong mobile number or password.' : 'Wrong email or password.';
    if (/not confirmed/i.test(error.message)) return 'Confirm your email first: open the link we sent when you registered.';
    return humanError(error);
  }
  try {
    await enter();
  } catch (e) {
    return humanError(e);
  }
  return null;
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
  crewPayments.length = 0;
  team.splice(0, team.length, { id: 'me', name: o.name.trim(), role: 'owner', phone: session.phone, joined: today, away: [], usesApp: true });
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
  set({ phase: 'out', memberId: undefined, pending: undefined, email: undefined, guest: undefined, name: undefined, passwordFor: undefined });
}

/** See the app as another member without signing out (Profile → View as). */
export const viewAs = (memberId: string) => set({ memberId });
