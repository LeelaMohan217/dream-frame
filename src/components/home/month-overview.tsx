import { Pressable, StyleSheet, View } from 'react-native';

import { Surface } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type Stat = { value: number; label: string; hint?: string; onPress?: () => void };

/** The month at a glance: three counts, each a way into the list behind it. */
export function MonthOverview({ month, stats }: { month: string; stats: Stat[] }) {
  const theme = useTheme();
  return (
    <Surface style={{ paddingHorizontal: 0, paddingBottom: Space.md }}>
      <Text variant="caption" tone="textSecondary" style={styles.title}>
        {month} at a glance
      </Text>
      <View style={styles.row}>
        {stats.map((s, i) => (
          <Pressable
            key={s.label}
            onPress={s.onPress}
            accessibilityRole="button"
            accessibilityLabel={`${s.value} ${s.label}`}
            style={({ pressed }) => [
              styles.cell,
              i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.border },
              { opacity: pressed ? 0.6 : 1 },
            ]}>
            <Text variant="figure">{s.value}</Text>
            <Text variant="caption">{s.label}</Text>
            {s.hint ? (
              <Text variant="micro" tone="textTertiary" numberOfLines={1} style={{ marginTop: 2 }}>
                {s.hint}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: Space.lg, marginBottom: Space.md },
  row: { flexDirection: 'row' },
  cell: { flex: 1, paddingHorizontal: Space.lg, gap: 1 },
});
