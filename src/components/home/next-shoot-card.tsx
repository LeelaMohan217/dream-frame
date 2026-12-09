import { Navigation, Phone } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * The one thing that matters most right now: the next shoot (or the one in
 * progress), with the actions you need on the way there.
 */
export function NextShootCard({
  when,
  live,
  title,
  fn,
  timeLabel,
  venue,
  crew,
  onCallSheet,
  onCall,
  onDirections,
}: {
  when: string;
  /** In progress: the badge gets a dot. */
  live?: boolean;
  title: string;
  fn: string;
  timeLabel: string;
  venue: string;
  crew: string[];
  onCallSheet?: () => void;
  onCall?: () => void;
  onDirections?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.ink }]}>
      <View style={styles.top}>
        <View style={[styles.live, { backgroundColor: 'rgba(127,127,127,0.22)' }]}>
          {live ? <View style={[styles.liveDot, { backgroundColor: theme.onInk }]} /> : null}
          <Text variant="micro" style={{ color: theme.onInk }}>
            {when}
          </Text>
        </View>
        <Text variant="caption" style={{ color: theme.onInk, opacity: 0.6 }}>
          {timeLabel}
        </Text>
      </View>

      <Text style={[styles.title, { color: theme.onInk }]}>{title}</Text>
      <Text variant="body" style={{ color: theme.onInk, opacity: 0.6 }}>
        {fn} · {venue}
      </Text>

      <View style={styles.bottom}>
        <View style={styles.crew}>
          {crew.map((c, i) => (
            <View
              key={c}
              style={[
                styles.avatar,
                { backgroundColor: theme.onInk, borderColor: theme.ink, marginLeft: i ? -7 : 0, opacity: 1 - i * 0.18 },
              ]}>
              <Text style={{ fontFamily: Font.medium, fontSize: 10, color: theme.ink }}>{c[0]}</Text>
            </View>
          ))}
        </View>
        <View style={styles.actions}>
          <Round icon={<Phone size={16} strokeWidth={1.7} color={theme.onInk} />} label="Call client" onPress={onCall} />
          <Round icon={<Navigation size={16} strokeWidth={1.7} color={theme.onInk} />} label="Directions" onPress={onDirections} />
          <Pressable accessibilityRole="button" onPress={onCallSheet} style={[styles.primary, { backgroundColor: theme.onInk }]}>
            <Text variant="micro" style={{ color: theme.ink, fontSize: 12 }}>
              Call sheet
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Round({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.round}>
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, padding: Space.lg, paddingTop: Space.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Space.lg },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  title: { fontFamily: Font.medium, fontSize: 24, lineHeight: 29, letterSpacing: -0.7 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Space.xl },
  crew: { flexDirection: 'row' },
  avatar: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  round: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(127,127,127,0.45)',
  },
  primary: { height: 36, borderRadius: 18, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
});
