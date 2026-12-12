import { useRouter, useSegments, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { tapped } from '@/lib/haptics';

/** Tab name → its address. Home is the group's index. */
const HREF: Record<string, Href> = {
  index: '/',
  schedule: '/schedule',
  bookings: '/bookings',
  team: '/team',
  me: '/me',
};

/**
 * Swiping left or right anywhere on a tab moves to the next or previous tab,
 * as WhatsApp does. The swipe is read when it ends; the move itself is the
 * tabs' slide animation (see slideTabs). Rows that scroll sideways keep their
 * swipes: they use gesture-handler's ScrollView, which wins over this.
 */
export function TabSwipe({ order, children }: { order: string[]; children: ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const current = (segments as string[])[1] ?? 'index';

  const go = (step: number) => {
    const next = order[order.indexOf(current) + step];
    if (!next) return;
    tapped();
    router.navigate(HREF[next]);
  };

  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-24, 24])
    .failOffsetY([-18, 18])
    .onEnd((e) => {
      const far = Math.abs(e.translationX) > 70;
      const fast = Math.abs(e.velocityX) > 600;
      if (!far && !fast) return;
      go(e.translationX < 0 ? 1 : -1);
    });

  return (
    <GestureDetector gesture={swipe}>
      <View style={styles.fill} collapsable={false}>
        {children}
      </View>
    </GestureDetector>
  );
}

/** A full-width slide between tabs: the next tab comes in from the right, the previous from the left. */
export function slideTabs(width: number) {
  return ({ current }: { current: { progress: Animated.AnimatedInterpolation<number> } }) => ({
    sceneStyle: {
      transform: [
        {
          translateX: current.progress.interpolate({
            inputRange: [-1, 0, 1],
            outputRange: [-width, 0, width],
          }),
        },
      ],
    },
  });
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
