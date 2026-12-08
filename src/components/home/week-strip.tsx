import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Monday to Sunday of the current week. Today sits in a raised tile, as in
 * the reference; a dot per shoot sits under each day.
 */
export function WeekStrip({
  today,
  selected,
  shootsByDay,
  summary,
  onSelect,
}: {
  today: string;
  selected: string;
  shootsByDay: Record<string, number>;
  summary: string;
  onSelect?: (iso: string) => void;
}) {
  const theme = useTheme();
  const t = parse(today);
  const monday = new Date(t);
  monday.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });

  return (
    <View>
      <View style={styles.head}>
        <Text variant="headline">{t.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
        <Text variant="caption" tone="textSecondary">
          {summary}
        </Text>
      </View>
      <View style={styles.row}>
        {days.map((d) => {
          const iso = isoOf(d);
          const isSel = iso === selected;
          const count = shootsByDay[iso] ?? 0;
          const past = iso < today;
          return (
            <Pressable
              key={iso}
              onPress={() => onSelect?.(iso)}
              style={[styles.day, isSel && { backgroundColor: theme.raised }]}>
              <Text variant="caption" tone={isSel ? 'text' : 'textSecondary'}>
                {d.toLocaleDateString('en-IN', { weekday: 'short' })}
              </Text>
              <Text
                style={{
                  fontFamily: isSel ? Font.semibold : Font.medium,
                  fontSize: 17,
                  color: past && !isSel ? theme.textTertiary : theme.text,
                }}>
                {d.getDate()}
              </Text>
              <View style={styles.dots}>
                {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                  <View key={i} style={[styles.dot, { backgroundColor: past ? theme.textTertiary : theme.ink }]} />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: Space.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: Space.sm, borderRadius: Radius.md },
  dots: { flexDirection: 'row', gap: 3, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
