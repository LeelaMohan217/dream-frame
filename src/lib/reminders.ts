import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Calendar from 'expo-calendar';
import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { memberName, today } from '@/data/sample';
import { time } from '@/lib/format';
import type { Shoot } from '@/lib/schedule';

/**
 * Reminders and the phone calendar, both kept on the phone itself.
 *
 * No server sends anything: every time the studio changes, the upcoming
 * shoots are turned into local notifications (the evening before, and two
 * hours before call time) and, if switched on, events in a "Dream Frame"
 * calendar. Both are rebuilt only when the shoots or the settings change.
 */

export type ReminderPrefs = { evening: boolean; beforeCall: boolean; calendar: boolean };

const PREFS = 'dreamframe.reminders.v1';
const SYNCED = 'dreamframe.reminders.synced.v1';
const CALENDAR_TITLE = 'Dream Frame';
/** iOS keeps 64 pending notifications; two per shoot leaves room. */
const MAX_SHOOTS = 30;
const supported = Platform.OS !== 'web';

let prefs: ReminderPrefs = { evening: true, beforeCall: true, calendar: false };
const listeners = new Set<() => void>();
const loaded = AsyncStorage.getItem(PREFS)
  .then((raw) => {
    if (raw) prefs = { ...prefs, ...(JSON.parse(raw) as Partial<ReminderPrefs>) };
    listeners.forEach((l) => l());
  })
  .catch(() => {});

export function useReminderPrefs(): ReminderPrefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => prefs,
    () => prefs,
  );
}

/**
 * Change a setting. Turning something on asks for the permission it needs;
 * a refusal leaves it off and says so.
 */
export async function setReminderPref(key: keyof ReminderPrefs, on: boolean): Promise<string | null> {
  if (on && supported) {
    const granted = key === 'calendar' ? await askCalendar() : await askNotifications();
    if (!granted) return key === 'calendar' ? 'Allow calendar access for Dream Frame in your phone’s settings.' : 'Allow notifications for Dream Frame in your phone’s settings.';
  }
  prefs = { ...prefs, [key]: on };
  listeners.forEach((l) => l());
  await AsyncStorage.setItem(PREFS, JSON.stringify(prefs)).catch(() => {});
  return null;
}

async function askNotifications(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function askCalendar(): Promise<boolean> {
  const current = await Calendar.getCalendarPermissions();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Calendar.requestCalendarPermissions()).granted;
}

if (supported) {
  // Show reminders even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    void Notifications.setNotificationChannelAsync('shoots', { name: 'Shoot reminders', importance: Notifications.AndroidImportance.HIGH }).catch(() => {});
  }
}

// ------------------------------------------------------------ sync

const at = (iso: string, hhmm: string) => {
  const [y, mo, d] = iso.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi);
};

/** The shoots worth a reminder: booked, not over, soonest first. */
function upcoming(shoots: Shoot[]) {
  return shoots.filter((s) => !s.tentative && s.fn.date >= today).slice(0, MAX_SHOOTS);
}

let running: Promise<void> = Promise.resolve();
let lastKey: string | null = null;

/** Rebuild reminders and calendar events when the shoots or settings changed. Safe to call often. */
export function syncReminders(shoots: Shoot[]) {
  if (!supported) return;
  running = running.then(() => sync(upcoming(shoots))).catch(() => {});
}

/** Signed out: nothing of the studio stays scheduled. */
export function clearReminders() {
  if (!supported) return;
  lastKey = null;
  running = running
    .then(async () => {
      await Notifications.cancelAllScheduledNotificationsAsync();
      await AsyncStorage.removeItem(SYNCED);
      await clearCalendar();
    })
    .catch(() => {});
}

async function sync(list: Shoot[]) {
  await loaded;
  const key = JSON.stringify([
    prefs,
    list.map((s) => [s.fn.id, s.fn.date, s.fn.start, s.fn.end, s.fn.callTime, s.fn.venue, s.fn.address, s.booking.client, s.fn.name, s.fn.crew]),
  ]);
  if (lastKey === null) lastKey = await AsyncStorage.getItem(SYNCED).catch(() => null);
  if (key === lastKey) return;

  await scheduleNotifications(list);
  if (prefs.calendar) await fillCalendar(list);
  else await clearCalendar();

  lastKey = key;
  await AsyncStorage.setItem(SYNCED, key).catch(() => {});
}

async function scheduleNotifications(list: Shoot[]) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!prefs.evening && !prefs.beforeCall) return;
  if (!(await Notifications.getPermissionsAsync()).granted) return;

  const now = Date.now();
  for (const { booking, fn } of list) {
    const call = fn.callTime ?? fn.start;
    const what = `${booking.client} · ${fn.name}`;
    const where = fn.venue ? ` at ${fn.venue}` : '';

    if (prefs.evening) {
      const evening = at(fn.date, '20:00');
      evening.setDate(evening.getDate() - 1);
      if (evening.getTime() > now) {
        await Notifications.scheduleNotificationAsync({
          content: { title: `Tomorrow: ${what}`, body: `Call ${time(call)}${where}.`, data: { fn: fn.id } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: evening, channelId: 'shoots' },
        });
      }
    }
    if (prefs.beforeCall) {
      const soon = at(fn.date, call);
      soon.setHours(soon.getHours() - 2);
      if (soon.getTime() > now) {
        await Notifications.scheduleNotificationAsync({
          content: { title: `In 2 hours: ${what}`, body: `Call ${time(call)}${where}.`, data: { fn: fn.id } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: soon, channelId: 'shoots' },
        });
      }
    }
  }
}

/** The app's own calendar, made the first time it is needed. */
async function ownCalendar(create: boolean): Promise<Calendar.ExpoCalendar | null> {
  if (!(await Calendar.getCalendarPermissions()).granted) return null;
  const found = (await Calendar.getCalendars(Calendar.EntityTypes.EVENT)).find((c) => c.title === CALENDAR_TITLE && c.allowsModifications);
  if (found || !create) return found ?? null;
  return Calendar.createCalendar({
    title: CALENDAR_TITLE,
    name: 'dreamframe',
    color: '#1A1625',
    entityType: Calendar.EntityTypes.EVENT,
    ownerAccount: 'Dream Frame',
    accessLevel: Calendar.CalendarAccessLevel.OWNER,
    source: { isLocalAccount: true, name: CALENDAR_TITLE, type: Calendar.SourceType.LOCAL },
  });
}

/** Removes the app's events from now on; past shoots stay as a record. */
async function emptyFromToday(cal: Calendar.ExpoCalendar) {
  const start = at(today, '00:00');
  const end = new Date(start);
  end.setFullYear(end.getFullYear() + 2);
  for (const e of await cal.listEvents(start, end)) await e.delete();
}

async function fillCalendar(list: Shoot[]) {
  const cal = await ownCalendar(true);
  if (!cal) return;
  await emptyFromToday(cal);
  for (const { booking, fn } of list) {
    const start = at(fn.date, fn.callTime && fn.callTime < fn.start ? fn.callTime : fn.start);
    const end = at(fn.date, fn.end);
    // A shoot that runs past midnight ends the next day.
    if (end <= start) end.setDate(end.getDate() + 1);
    await cal.createEvent({
      title: `${booking.client} · ${fn.name}`,
      startDate: start,
      endDate: end,
      location: [fn.venue, fn.address].filter(Boolean).join(', ') || undefined,
      notes: [fn.callTime ? `Call ${time(fn.callTime)}` : null, fn.crew.length ? `Crew: ${fn.crew.map(memberName).join(', ')}` : null].filter(Boolean).join('\n') || undefined,
    });
  }
}

async function clearCalendar() {
  const cal = await ownCalendar(false).catch(() => null);
  if (cal) await emptyFromToday(cal).catch(() => {});
}
