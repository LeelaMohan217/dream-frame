import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type Chip = { value: number; label: string; dark?: boolean };

/** A quiet row of counts. Each chip will open its filtered list. */
export function SummaryChips({ chips }: { chips: Chip[] }) {
  const theme = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -Space.xl }}
      contentContainerStyle={styles.row}>
      {chips.map((c) => (
        <View
          key={c.label}
          style={[
            styles.chip,
            c.dark
              ? { backgroundColor: theme.ink }
              : { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth },
          ]}>
          <Text style={{ fontFamily: Font.semibold, fontSize: 14, color: c.dark ? theme.onInk : theme.text }}>
            {c.value}
          </Text>
          <Text variant="caption" style={{ color: c.dark ? theme.onInk : theme.textSecondary }}>
            {c.label}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: Space.xl, gap: Space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: Radius.pill },
});
