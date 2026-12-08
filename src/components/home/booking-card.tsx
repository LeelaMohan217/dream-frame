import { Pressable, StyleSheet, View } from 'react-native';

import { ProgressLine } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Booking } from '@/data/sample';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);

/** A booking in the horizontal strip: when it is, what it is, how much is paid. */
export function BookingCard({ booking, onPress }: { booking: Booking; onPress?: () => void }) {
  const theme = useTheme();
  const first = booking.functions[0];
  const d = parse(first.date);
  const paid = booking.pricePaise ? booking.paidPaise / booking.pricePaise : 0;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.surface, opacity: pressed ? 0.85 : 1 }]}>
      <View style={[styles.visual, { backgroundColor: theme.sunken }]}>
        <View>
          <Text style={[styles.day, { color: theme.text }]}>{d.getDate()}</Text>
          <Text variant="micro" tone="textSecondary">
            {d.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}
          </Text>
        </View>
        <View style={styles.chips}>
          {booking.functions.slice(0, 3).map((f) => (
            <View key={f.id} style={[styles.chip, { backgroundColor: theme.raised }]}>
              <Text variant="micro">{f.name}</Text>
            </View>
          ))}
        </View>
      </View>

      <Text variant="headline" numberOfLines={1} style={{ marginTop: Space.md }}>
        {booking.client}
      </Text>
      <Text variant="caption" tone="textSecondary" numberOfLines={1}>
        {booking.type} · {booking.city}
      </Text>

      <View style={styles.progress}>
        <ProgressLine value={paid} />
        <Text variant="micro" tone="textSecondary">
          {Math.round(paid * 100)}% paid
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: 210, borderRadius: Radius.lg, padding: Space.sm, paddingBottom: Space.md },
  visual: {
    height: 104,
    borderRadius: Radius.md,
    padding: Space.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  day: { fontFamily: Font.medium, fontSize: 34, lineHeight: 38, letterSpacing: -1.4 },
  chips: { gap: 4, alignItems: 'flex-end' },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, marginTop: Space.md, paddingHorizontal: 2 },
});
