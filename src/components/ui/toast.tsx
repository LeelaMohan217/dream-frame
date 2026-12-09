import { Check, TriangleAlert, X } from 'lucide-react-native';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Status } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * A short message at the bottom after something is done: green for done,
 * amber for "done, but…", red for failed. One at a time; it fades after a
 * few seconds.
 */
type Toast = { id: number; text: string; tone: Status };

let current: Toast | null = null;
let next = 1;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function notify(text: string, tone: Status = 'success') {
  current = { id: next++, text, tone };
  emit();
  clearTimeout(timer);
  timer = setTimeout(() => {
    current = null;
    emit();
  }, 3200);
}

const ICON = { success: Check, warning: TriangleAlert, alert: X };

/** Mounted once, over every screen. */
export function Toaster() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (toast) Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    else fade.setValue(0);
  }, [toast, fade]);

  if (!toast) return null;
  const Icon = ICON[toast.tone];
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        // Clear of the tab bar.
        bottom: insets.bottom + 84,
        opacity: fade,
        transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.ink, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 }}>
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: theme[toast.tone], alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={13} strokeWidth={2.6} color="#FFFFFF" />
        </View>
        <Text style={{ flex: 1, fontFamily: Font.medium, fontSize: 14, color: theme.onInk }} numberOfLines={2}>
          {toast.text}
        </Text>
      </View>
    </Animated.View>
  );
}
