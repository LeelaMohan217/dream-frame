import { StyleSheet, View } from 'react-native';

import { PillButton, Surface } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { inr } from '@/lib/format';

/** Collected this month against what is booked, with a way into payments. */
export function EarningsCard({
  month,
  collectedPaise,
  bookedPaise,
  onPress,
}: {
  month: string;
  collectedPaise: number;
  bookedPaise: number;
  onPress?: () => void;
}) {
  return (
    <Surface style={styles.card}>
      <View style={styles.text}>
        <Text variant="caption" tone="textSecondary">
          Collected in {month}
        </Text>
        <Text variant="figure" style={{ marginTop: 2 }}>
          {inr(collectedPaise)}
        </Text>
        <Text variant="caption" tone="textTertiary">
          of {inr(bookedPaise)} booked
        </Text>
      </View>
      <PillButton title="Payments" onPress={onPress} style={{ alignSelf: 'flex-end' }} />
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.md },
  text: { flex: 1 },
});
