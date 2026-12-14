import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';

/**
 * Round, outlined, 40pt. The header's only kind of control.
 * `plain` drops the circle: just the icon, with a soft circle while pressed.
 */
export function IconButton({
  icon: Icon,
  label,
  onPress,
  dot,
  plain,
}: {
  icon: LucideIcon;
  label: string;
  onPress?: () => void;
  dot?: boolean;
  plain?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        tapped();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.iconButton,
        plain
          ? { borderColor: 'transparent', backgroundColor: pressed ? theme.surface : 'transparent' }
          : { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.6 : 1 },
      ]}>
      <Icon size={plain ? 22 : 18} strokeWidth={1.6} color={theme.text} />
      {dot ? (
        <View
          style={[
            styles.dot,
            plain && styles.dotPlain,
            { backgroundColor: theme.alert, borderColor: plain ? theme.background : theme.surface },
          ]}
        />
      ) : null}
    </Pressable>
  );
}

/** Black pill. One per card at most. */
export function PillButton({ title, onPress, style }: { title: string; onPress?: () => void; style?: ViewStyle }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tapped();
        onPress?.();
      }}
      style={({ pressed }) => [styles.pill, { backgroundColor: theme.ink, opacity: pressed ? 0.8 : 1 }, style]}>
      <Text variant="micro" style={{ color: theme.onInk, fontSize: 12 }}>
        {title}
      </Text>
    </Pressable>
  );
}

export function Surface({ style, ...rest }: ViewProps) {
  const theme = useTheme();
  return <View style={[styles.surface, { backgroundColor: theme.surface }, style]} {...rest} />;
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <Text variant="title">{title}</Text>
      {action ? (
        // Semi-bold with a chevron, so it reads as something to tap.
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onAction} style={styles.action}>
          <Text variant="caption" style={{ fontFamily: Font.semibold }}>
            {action}
          </Text>
          <ChevronRight size={15} strokeWidth={2.2} color={theme.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Initials, greyscale. Overlapping when stacked. */
export function AvatarStack({ names, size = 24 }: { names: string[]; size?: number }) {
  const theme = useTheme();
  const shades = [theme.ink, theme.textSecondary, theme.textTertiary];
  return (
    <View style={styles.stack}>
      {names.map((n, i) => (
        <View
          key={n}
          style={[
            styles.avatar,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              marginLeft: i === 0 ? 0 : -size * 0.3,
              backgroundColor: shades[i % shades.length],
              borderColor: theme.surface,
            },
          ]}>
          <Text style={{ color: theme.onInk, fontFamily: Font.medium, fontSize: size * 0.38, letterSpacing: -0.2 }}>
            {n.trim()[0]?.toUpperCase()}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function ProgressLine({ value }: { value: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: theme.track }]}>
      <View style={[styles.fill, { backgroundColor: theme.ink, width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }]} />
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  dotPlain: { top: 7, right: 8, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  pill: { borderRadius: Radius.pill, paddingHorizontal: Space.lg, height: 34, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  surface: { borderRadius: Radius.lg, padding: Space.lg },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Space.xxl, marginBottom: Space.md },
  action: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  stack: { flexDirection: 'row' },
  avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  track: { height: 3, borderRadius: 2, overflow: 'hidden', flex: 1 },
  fill: { height: 3, borderRadius: 2 },
});
