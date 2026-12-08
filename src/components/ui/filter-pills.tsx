import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';

export type PillOption<T extends string> = { value: T; label: string; count?: number };

/** Mutually exclusive filters. The selected one is the black pill. */
export function FilterPills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: PillOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              tapped();
              onChange(o.value);
            }}
            style={[
              styles.pill,
              on
                ? { backgroundColor: theme.ink }
                : { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth },
            ]}>
            <Text style={{ fontFamily: Font.medium, fontSize: 13, color: on ? theme.onInk : theme.text }}>{o.label}</Text>
            {o.count ? (
              <Text style={{ fontFamily: Font.medium, fontSize: 12, color: on ? theme.onInk : theme.textTertiary, opacity: on ? 0.6 : 1 }}>
                {o.count}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Space.sm },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: Radius.pill },
});
