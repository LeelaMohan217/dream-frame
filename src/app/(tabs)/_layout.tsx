import { useRouter } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { TabBar } from '@/components/ui/tab-bar';
import { PagerTabs as Tabs } from '@/components/ui/pager-tabs';
import { UpdatePrompt } from '@/components/update';
import { ReminderSync } from '@/components/reminder-settings';
import { useMe } from '@/data/session';

/** Owners get Bookings, Team and the + button. Shooters and editors get their Profile instead. */
export default function TabsLayout() {
  const router = useRouter();
  const { owner } = useMe();
  return (
    <>
      {/* Swipe sideways to move between tabs; the pages follow your finger. */}
      <Tabs
        tabBar={(props: BottomTabBarProps) => <TabBar {...props} onAdd={owner ? () => router.push('/booking/new') : undefined} />}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="schedule" />
        <Tabs.Protected guard={owner}>
          <Tabs.Screen name="bookings" />
          <Tabs.Screen name="team" />
        </Tabs.Protected>
        <Tabs.Protected guard={!owner}>
          <Tabs.Screen name="me" />
        </Tabs.Protected>
      </Tabs>
      {/* Offers a restart once a new version has downloaded. */}
      <UpdatePrompt />
      {/* Shoot reminders and calendar events follow the studio. */}
      <ReminderSync />
    </>
  );
}
