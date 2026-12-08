import { Pressable, StyleSheet, View } from 'react-native';

import { ACTION_ICONS } from '@/components/alerts/icons';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ActionItem } from '@/lib/attention';
import { tapped } from '@/lib/haptics';

/** Something waiting on you, with the one button that deals with it. */
export function ActionRow({ item, last, onAction }: { item: ActionItem; last?: boolean; onAction?: () => void }) {
  const theme = useTheme();
  const Icon = ACTION_ICONS[item.kind];
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: theme.raised }]}>
        <Icon size={16} strokeWidth={1.6} color={theme.text} />
      </View>
      <View style={[styles.body, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]}>
        <View style={{ flex: 1 }}>
          <Text variant="headline" style={{ fontSize: 14 }} numberOfLines={1}>
            {item.title}
          </Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={1}>
            {item.detail}
            <Text variant="caption" tone={item.urgent ? 'alert' : 'textTertiary'}>
              {'  ·  '}
              {item.when}
            </Text>
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.action}: ${item.title}`}
          onPress={() => {
            tapped();
            onAction?.();
          }}
          style={({ pressed }) => [
            styles.button,
            item.urgent
              ? { backgroundColor: theme.ink }
              : { borderColor: theme.border, borderWidth: 1, backgroundColor: theme.raised },
            { opacity: pressed ? 0.7 : 1 },
          ]}>
          <Text style={{ fontFamily: Font.medium, fontSize: 12, color: item.urgent ? theme.onInk : theme.text }}>
            {item.action}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingVertical: Space.md },
  button: { height: 30, paddingHorizontal: 12, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
