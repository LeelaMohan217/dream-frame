import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function AttentionRow({
  icon: Icon,
  title,
  detail,
  meta,
  urgent,
  last,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  meta: string;
  urgent?: boolean;
  last?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      // A soft grey highlight while pressed, a little wider than the row.
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surface : 'transparent' }]}>
      <View style={[styles.icon, { backgroundColor: theme.surface }]}>
        <Icon size={16} strokeWidth={1.6} color={theme.text} />
      </View>
      <View
        style={[
          styles.text,
          !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
        ]}>
        <View style={{ flex: 1 }}>
          <Text variant="headline" style={{ fontSize: 14 }} numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={1}>
            {detail}
          </Text>
        </View>
        <Text variant="micro" tone={urgent ? 'alert' : 'textSecondary'}>
          {meta}
        </Text>
        <ChevronRight size={14} color={theme.textTertiary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    marginHorizontal: -Space.sm,
    paddingHorizontal: Space.sm,
    borderRadius: 14,
  },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingVertical: Space.md },
});
