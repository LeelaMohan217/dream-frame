import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { CalendarDays, Camera, CircleUserRound, House, Plus, UsersRound, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';

const ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  index: { icon: House, label: 'Home' },
  schedule: { icon: CalendarDays, label: 'Schedule' },
  bookings: { icon: Camera, label: 'Bookings' },
  team: { icon: UsersRound, label: 'Team' },
  me: { icon: CircleUserRound, label: 'Profile' },
};

/** A floating pill of icons and a separate black + button, as in the reference. */
export function TabBar({ state, navigation, onAdd }: BottomTabBarProps & { onAdd?: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + 6 }]}>
      <View style={[styles.pill, { backgroundColor: theme.raised, borderColor: theme.border }]}>
        {state.routes.map((route, i) => {
          const meta = ICONS[route.name];
          if (!meta) return null;
          const focused = state.index === i;
          const Icon = meta.icon;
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
              style={[styles.tab, focused && { backgroundColor: theme.ink }]}>
              <Icon size={19} strokeWidth={1.7} color={focused ? theme.onInk : theme.textSecondary} />
            </Pressable>
          );
        })}
      </View>

      {onAdd ? <Pressable
        accessibilityRole="button"
        accessibilityLabel="New booking"
        onPress={() => {
          tapped();
          onAdd();
        }}
        style={({ pressed }) => [styles.fab, { backgroundColor: theme.ink, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
        <Plus size={22} strokeWidth={1.8} color={theme.onInk} />
      </Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  pill: {
    flexDirection: 'row',
    gap: 4,
    padding: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  tab: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
