import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedProps,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';

/** How far the page moves before letting go refreshes, and where it rests while it does. */
const TRIGGER = 72;
const REST = 56;
const MAX = 120;
const RING = 2 * Math.PI * 11;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * A ScrollView with Instagram's pull to refresh: pulling at the top opens a gap
 * above the content with a ring that draws itself as you pull; letting go past
 * the mark spins it there until onRefresh settles, then the page slides back.
 * Built by hand because Android's own refresh circle floats over the content.
 */
export function PullScroll({
  onRefresh,
  children,
  ...scroll
}: Omit<ScrollViewProps, 'refreshControl' | 'onScroll'> & { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  const theme = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const top = useSharedValue(0);
  const pull = useSharedValue(0);
  const base = useSharedValue(0);
  const busy = useSharedValue(false);

  const done = () => {
    busy.value = false;
    pull.value = withTiming(0, { duration: 220 });
    setRefreshing(false);
  };
  const start = () => {
    tapped();
    setRefreshing(true);
    void onRefresh().finally(done);
  };

  const onScroll = useAnimatedScrollHandler((e) => {
    top.value = e.contentOffset.y;
  });

  const native = Gesture.Native();
  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-16, 16])
    .simultaneousWithExternalGesture(native)
    .onBegin(() => {
      base.value = 0;
    })
    .onUpdate((e) => {
      if (busy.value) return;
      // Count only the part of the drag made while the list is at its top.
      if (top.value > 0.5) {
        base.value = e.translationY;
        pull.value = 0;
        return;
      }
      pull.value = Math.min(MAX, Math.max(0, (e.translationY - base.value) * 0.5));
    })
    .onFinalize(() => {
      if (busy.value) return;
      if (pull.value >= TRIGGER) {
        busy.value = true;
        pull.value = withTiming(REST, { duration: 180 });
        scheduleOnRN(start);
      } else {
        pull.value = withTiming(0, { duration: 200 });
      }
    });

  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: pull.value }] }));
  const gap = useAnimatedStyle(() => ({ height: pull.value, opacity: Math.min(1, pull.value / 32) }));
  const ring = useAnimatedProps(() => ({
    strokeDashoffset: RING * (1 - Math.min(1, pull.value / TRIGGER) * 0.85),
  }));

  return (
    <View style={styles.fill}>
      <Animated.View style={[styles.gap, gap]} pointerEvents="none">
        {refreshing ? (
          <ActivityIndicator size="small" color={theme.text} />
        ) : (
          <Svg width={28} height={28} viewBox="0 0 28 28">
            <AnimatedCircle
              cx={14}
              cy={14}
              r={11}
              fill="none"
              stroke={theme.text}
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray={`${RING} ${RING}`}
              animatedProps={ring}
              transform="rotate(-90 14 14)"
            />
          </Svg>
        )}
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.fill, moved]}>
          <GestureDetector gesture={native}>
            <Animated.ScrollView
              {...scroll}
              bounces={false}
              overScrollMode="never"
              onScroll={onScroll}
              scrollEventThrottle={16}>
              {children}
            </Animated.ScrollView>
          </GestureDetector>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
