import { StyleSheet, View } from 'react-native';

import { ACTIVITY_ICONS } from '@/components/alerts/icons';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import type { Activity } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

/** One thing that happened. Unread rows carry a dot and full-strength text. */
export function ActivityRow({ item, actorName, time, last }: { item: Activity; actorName?: string; time: string; last?: boolean }) {
  const theme = useTheme();
  const Icon = ACTIVITY_ICONS[item.kind];
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: item.unread ? theme.ink : theme.raised }]}>
        <Icon size={15} strokeWidth={1.7} color={item.unread ? theme.onInk : theme.textSecondary} />
      </View>
      <View style={[styles.body, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]}>
        <View style={{ flex: 1 }}>
          <Text variant="body" tone={item.unread ? 'text' : 'textSecondary'}>
            {actorName ? (
              <Text variant="body" style={{ fontFamily: Font.medium }} tone={item.unread ? 'text' : 'textSecondary'}>
                {actorName}{' '}
              </Text>
            ) : null}
            {actorName ? item.text : item.text.charAt(0).toUpperCase() + item.text.slice(1)}
          </Text>
          <Text variant="caption" tone="textTertiary" style={{ marginTop: 2 }}>
            {time}
          </Text>
        </View>
        {item.unread ? <View style={[styles.dot, { backgroundColor: theme.ink }]} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.md },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: Space.md },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingVertical: Space.md },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
