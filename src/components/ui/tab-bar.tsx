import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { CalendarDays, Camera, CircleUserRound, House, Plus, UsersRound, type LucideIcon } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalendarFilled, CameraFilled, HomeFilled, ProfileFilled, TeamFilled } from '@/components/ui/tab-icons';
import { Text } from '@/components/ui/text';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';

type Filled = (p: { color: string; cut: string; size?: number }) => ReactElement;

const ICONS: Record<string, { icon: LucideIcon; filled: Filled; label: string }> = {
  index: { icon: House, filled: HomeFilled, label: 'Home' },
  schedule: { icon: CalendarDays, filled: CalendarFilled, label: 'Schedule' },
  bookings: { icon: Camera, filled: CameraFilled, label: 'Bookings' },
  team: { icon: UsersRound, filled: TeamFilled, label: 'Team' },
  me: { icon: CircleUserRound, filled: ProfileFilled, label: 'Profile' },
};

/**
 * A full-width bar along the bottom: icon and label per tab, and the round +
 * in the middle for owners. It takes its own space (screens end above it) and
 * pads itself past the iPhone home bar or the Android navigation bar.
 */
export function TabBar({ state, navigation, onAdd }: BottomTabBarProps & { onAdd?: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const tabs = state.routes
    .map((route, i) => ({ route, i, meta: ICONS[route.name] }))
    .filter((t) => t.meta);
  const half = Math.ceil(tabs.length / 2);

  const tab = ({ route, i, meta }: (typeof tabs)[number]) => {
    const focused = state.index === i;
    const Icon = meta.icon;
    const Solid = meta.filled;
    const color = focused ? theme.text : theme.textTertiary;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityLabel={meta.label}
        accessibilityState={{ selected: focused }}
        onPress={() => {
          tapped();
          if (!focused) navigation.navigate(route.name);
        }}
        style={styles.tab}>
        {/* The active tab: a solid icon on a soft pill, as WhatsApp does.
            collapsable={false} keeps Android from flattening the inactive pill
            away; rebuilt on focus, it came back square, without its radius. */}
        <View collapsable={false} style={[styles.pill, { backgroundColor: focused ? theme.pill : 'transparent' }]}>
          {focused ? <Solid color={theme.text} cut={theme.pill} /> : <Icon size={22} strokeWidth={1.7} color={color} />}
        </View>
        <Text style={[styles.label, { color, fontFamily: focused ? Font.medium : Font.regular }]} numberOfLines={1}>
          {meta.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { backgroundColor: theme.background, borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, 10) }]}>
      {onAdd ? (
        <>
          {tabs.slice(0, half).map(tab)}
          <View style={styles.tab}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New booking"
              hitSlop={6}
              onPress={() => {
                tapped();
                onAdd();
              }}
              style={({ pressed }) => [styles.add, { backgroundColor: theme.ink, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
              <Plus size={24} strokeWidth={2} color={theme.onInk} />
            </Pressable>
          </View>
          {tabs.slice(half).map(tab)}
        </>
      ) : (
        tabs.map(tab)
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 50 },
  label: { fontSize: 11, lineHeight: 14 },
  pill: { width: 56, height: 30, borderRadius: 15, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  add: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
