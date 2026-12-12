import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Easing, useWindowDimensions } from 'react-native';

import { TabBar } from '@/components/ui/tab-bar';
import { slideTabs, TabSwipe } from '@/components/ui/tab-swipe';
import { UpdatePrompt } from '@/components/update';
import { ReminderSync } from '@/components/reminder-settings';
import { useMe } from '@/data/session';

/** Owners get Bookings, Team and the + button. Shooters and editors get their Profile instead. */
export default function TabsLayout() {
  const router = useRouter();
  const { owner } = useMe();
  const { width } = useWindowDimensions();
  return (
    <>
      <TabSwipe order={owner ? ['index', 'schedule', 'bookings', 'team'] : ['index', 'schedule', 'me']}>
      <Tabs
        screenOptions={{
          headerShown: false,
          // Tabs slide across, so a swipe (or a tap) shows where you went.
          sceneStyleInterpolator: slideTabs(width),
          transitionSpec: { animation: 'timing', config: { duration: 260, easing: Easing.out(Easing.cubic) } },
        }}
        tabBar={(props) => <TabBar {...props} onAdd={owner ? () => router.push('/booking/new') : undefined} />}>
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
      </TabSwipe>
      {/* Offers a restart once a new version has downloaded. */}
      <UpdatePrompt />
      {/* Shoot reminders and calendar events follow the studio. */}
      <ReminderSync />
    </>
  );
}
