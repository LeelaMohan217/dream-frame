import { Clock, MapPin, MoreHorizontal } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AvatarStack } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * One shoot on the timeline. The bar on the left is black while the shoot
 * is still ahead, grey once it is done, the same cue the reference uses.
 */
export function ScheduleCard({
  title,
  subtitle,
  state,
  timeLabel,
  venue,
  crew,
  done,
  onPress,
}: {
  title: string;
  subtitle: string;
  state: string;
  timeLabel: string;
  venue?: string;
  crew: string[];
  done?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.surface, opacity: pressed ? 0.85 : done ? 0.6 : 1 }]}>
      <View style={[styles.bar, { backgroundColor: done ? theme.textTertiary : theme.ink }]} />
      <View style={styles.body}>
        <View style={styles.top}>
          <View style={{ flex: 1 }}>
            <Text variant="headline" numberOfLines={1}>
              {title}
              <Text variant="headline" tone="textTertiary">
                {'  '}
                {subtitle}
              </Text>
            </Text>
            <Text variant="caption" tone="textSecondary" style={{ marginTop: 1 }}>
              {state}
            </Text>
          </View>
          <MoreHorizontal size={16} color={theme.textSecondary} />
        </View>

        {venue ? (
          <View style={styles.meta}>
            <MapPin size={12} strokeWidth={1.6} color={theme.textTertiary} />
            <Text variant="caption" tone="textSecondary" numberOfLines={1} style={{ flex: 1 }}>
              {venue}
            </Text>
          </View>
        ) : null}

        <View style={styles.bottom}>
          {crew.length ? (
            <AvatarStack names={crew} />
          ) : (
            <Text variant="caption" tone="alert">
              No crew assigned
            </Text>
          )}
          <View style={styles.meta}>
            <Clock size={12} strokeWidth={1.6} color={theme.textSecondary} />
            <Text variant="caption" tone="textSecondary">
              {timeLabel}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', borderRadius: Radius.md, padding: Space.md, gap: Space.md },
  bar: { width: 2.5, borderRadius: 2 },
  body: { flex: 1, gap: Space.sm },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
});
