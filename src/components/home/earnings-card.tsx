import { TrendingUp } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { PillButton, Surface } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { inr } from '@/lib/format';

const ROWS = 6;

/**
 * Collected this month, with a dot-matrix of weekly collections beside it.
 * Each column is a week; filled dots are relative to the best week.
 */
export function EarningsCard({
  month,
  collectedPaise,
  bookedPaise,
  weekly,
  changePct,
  onPress,
}: {
  month: string;
  collectedPaise: number;
  bookedPaise: number;
  weekly: number[];
  changePct: number;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const max = Math.max(...weekly, 1);

  return (
    <Surface style={styles.card}>
      <View style={styles.left}>
        <Text variant="caption" tone="textSecondary">
          Collected in {month}
        </Text>
        <Text variant="figure" style={{ marginTop: 2 }}>
          {inr(collectedPaise)}
        </Text>
        <Text variant="caption" tone="textTertiary">
          of {inr(bookedPaise)} booked
        </Text>
        <PillButton title="Payments" onPress={onPress} style={{ marginTop: Space.md }} />
      </View>

      <View style={styles.chart}>
        <View style={[styles.badge, { backgroundColor: theme.raised }]}>
          <TrendingUp size={11} strokeWidth={2} color={theme.text} />
          <Text style={{ fontFamily: Font.medium, fontSize: 10.5, color: theme.text }}>
            {changePct > 0 ? '+' : ''}
            {changePct.toFixed(1)}%
          </Text>
        </View>
        <View style={styles.columns}>
          {weekly.map((v, col) => {
            const filled = Math.max(1, Math.round((v / max) * ROWS));
            return (
              <View key={col} style={styles.column}>
                {Array.from({ length: ROWS }, (_, row) => (
                  <View
                    key={row}
                    style={[styles.cell, { backgroundColor: ROWS - row <= filled ? theme.ink : theme.track }]}
                  />
                ))}
              </View>
            );
          })}
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'stretch', gap: Space.md },
  left: { flex: 1, justifyContent: 'center' },
  chart: { justifyContent: 'flex-end' },
  columns: { flexDirection: 'row', gap: 3 },
  column: { gap: 3 },
  cell: { width: 9, height: 9, borderRadius: 2.5 },
  badge: {
    position: 'absolute',
    top: 0,
    right: 4,
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
});
