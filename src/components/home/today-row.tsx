import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AvatarStack } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * One of today's other shoots, as a plain row on the page: start and end time
 * on the left, like a calendar list. A finished shoot greys out with a Done
 * tag; one still ahead shows its crew.
 */
export function TodayRow({
  start,
  end,
  title,
  subtitle,
  venue,
  crew,
  done,
  last,
  onPress,
}: {
  start: string;
  end: string;
  title: string;
  subtitle: string;
  venue?: string;
  crew: string[];
  done?: boolean;
  last?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const ink = done ? 'textSecondary' : 'text';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      // A soft grey highlight while pressed, a little wider than the row.
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surface : 'transparent' }]}>
      {({ pressed }) => (
        <>
          <View style={styles.time}>
            <Text variant="headline" tone={ink} style={{ fontSize: 14 }}>
              {start}
            </Text>
            <Text variant="caption" tone="textTertiary">
              {end}
            </Text>
          </View>
          <View
            style={[
              styles.body,
              !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
            ]}>
            <View style={{ flex: 1 }}>
              <Text variant="headline" tone={ink} style={{ fontSize: 14 }} numberOfLines={1}>
                {title}
                <Text variant="headline" tone="textTertiary" style={{ fontSize: 14 }}>
                  {' · '}
                  {subtitle}
                </Text>
              </Text>
              {venue ? (
                <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                  {venue}
                </Text>
              ) : null}
            </View>
            {done ? (
              <View style={[styles.tag, { backgroundColor: pressed ? theme.pill : theme.surface }]}>
                <Text variant="micro" tone="textSecondary">
                  Done
                </Text>
              </View>
            ) : crew.length ? (
              <AvatarStack names={crew} size={22} />
            ) : (
              <Text variant="micro" tone="alert">
                No crew
              </Text>
            )}
            <ChevronRight size={14} color={theme.textTertiary} />
          </View>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: -Space.sm,
    paddingHorizontal: Space.sm,
    borderRadius: 14,
  },
  time: { width: 62 },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: Space.md },
  tag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
});
