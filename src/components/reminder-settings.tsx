import { Bell, CalendarPlus } from 'lucide-react-native';
import { useEffect } from 'react';
import { Alert, Platform } from 'react-native';

import { ListRow, RowIcon, Toggle } from '@/components/ui/kit';
import { bookings } from '@/data/sample';
import { useMe } from '@/data/session';
import { useStudio } from '@/data/store';
import { setReminderPref, syncReminders, useReminderPrefs, type ReminderPrefs } from '@/lib/reminders';
import { allShoots } from '@/lib/schedule';

/**
 * Keeps reminders and calendar events in step with the studio. Mounted once
 * in the tabs layout. The owner is reminded of every booked shoot; crew of
 * the ones they are on.
 */
export function ReminderSync() {
  const version = useStudio();
  const { member, owner } = useMe();
  const prefs = useReminderPrefs();
  useEffect(() => {
    if (!member) return;
    const timer = setTimeout(() => {
      const shoots = allShoots(bookings).filter((s) => owner || s.fn.crew.includes(member.id));
      syncReminders(shoots);
    }, 1500);
    return () => clearTimeout(timer);
  }, [version, member, owner, prefs]);
  return null;
}

const flip = (key: keyof ReminderPrefs) => (on: boolean) =>
  void setReminderPref(key, on).then((err) => {
    if (err) Alert.alert('Not allowed', err);
  });

/** The reminder and calendar switches, for Profile and Me. */
export function ReminderRows() {
  const prefs = useReminderPrefs();
  if (Platform.OS === 'web') return null;
  return (
    <>
      <ListRow left={<RowIcon icon={Bell} />} title="Remind me the evening before" subtitle="8 PM, with the call time and venue" right={<Toggle value={prefs.evening} onChange={flip('evening')} />} />
      <ListRow title="Remind me 2 hours before call time" right={<Toggle value={prefs.beforeCall} onChange={flip('beforeCall')} />} />
      <ListRow left={<RowIcon icon={CalendarPlus} />} title="Add shoots to phone calendar" subtitle="In a “Dream Frame” calendar" right={<Toggle value={prefs.calendar} onChange={flip('calendar')} />} />
    </>
  );
}
