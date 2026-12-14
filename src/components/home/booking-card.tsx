import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Booking } from '@/data/sample';
import { time } from '@/lib/format';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);

/** A booking in the horizontal strip: when it is, what it is, who's on it. No money: Home never shows amounts. */
export function BookingCard({ booking, onPress }: { booking: Booking; onPress?: () => void }) {
  const theme = useTheme();
  const first = booking.functions[0];
  const d = parse(first.date);
  const crew = new Set(booking.functions.flatMap((f) => f.crew)).size;

  return (
    <Pressable onPress={onPress} style={styles.card}>
      {({ pressed }) => (
        <>
      {/* The date block is the tile: same grey as the shoot card, a shade darker while pressed. */}
      <View style={[styles.visual, { backgroundColor: pressed ? theme.pill : theme.surface }]}>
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

      <Text variant="micro" tone="textSecondary" style={styles.meta}>
        {time(first.start)} · {crew ? `${crew} crew` : 'No crew yet'}
      </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // No card behind it: the grey date block is the tile, the text sits under it, edge to edge.
  card: { width: 210, paddingBottom: Space.xs },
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
  meta: { marginTop: Space.sm },
});
