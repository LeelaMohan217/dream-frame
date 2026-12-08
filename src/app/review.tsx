import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NextShootCard } from '@/components/home/next-shoot-card';
import { NoShootCard } from '@/components/home/no-shoot-card';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Design review: every state of the card at the top of Home. Not linked from the app. */
export default function Review() {
  const theme = useTheme();
  const base = { title: 'Riya & Arjun', fn: 'Wedding', venue: 'Leela Palace', crew: ['Asha', 'Kiran', 'Vikram'] };
  const states = [
    { caption: '1 · A shoot is in progress', when: 'Shooting now', live: true, timeLabel: '6:00 PM – 11:00 PM', fn: 'Sangeet' },
    { caption: '2 · A shoot later today', when: 'In 2h 15m', timeLabel: '6:00 PM – 11:00 PM', fn: 'Sangeet' },
    { caption: '3 · Nothing today, shoot tomorrow', when: 'Tomorrow', timeLabel: '4:00 PM – 11:30 PM' },
    { caption: '4 · Nothing for a few days', when: 'Sat · in 4 days', timeLabel: '4:00 PM – 11:30 PM' },
  ];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: Space.xl, gap: Space.sm }}>
        {states.map((s) => (
          <View key={s.caption} style={{ gap: Space.sm, marginBottom: Space.md }}>
            <Text variant="caption" tone="textSecondary">
              {s.caption}
            </Text>
            <NextShootCard {...base} {...s} />
          </View>
        ))}
        <Text variant="caption" tone="textSecondary">
          5 · Nothing booked ahead at all
        </Text>
        <NoShootCard inquiries={1} />
      </ScrollView>
    </SafeAreaView>
  );
}
