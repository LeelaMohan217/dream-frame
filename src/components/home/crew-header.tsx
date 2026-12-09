import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { STUDIO, team, today, type Member } from '@/data/sample';
import { longDate } from '@/lib/format';

/** "Hi, Kiran" with the studio's name; the avatar opens the Profile tab. */
export function CrewHeader({ me }: { me: Member }) {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text variant="caption" tone="textSecondary">
          {longDate(today)} · {STUDIO.name}
        </Text>
        <Text variant="largeTitle">Hi, {me.name.split(' ')[0]}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Profile" onPress={() => router.navigate('/me')}>
        <Avatar name={me.name} shade={team.indexOf(me)} size={40} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, marginBottom: Space.lg },
});
