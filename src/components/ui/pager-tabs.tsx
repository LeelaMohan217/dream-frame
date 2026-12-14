import { withLayoutContext } from 'expo-router';
import {
  createNavigatorFactory,
  TabRouter,
  useNavigationBuilder,
  type ParamListBase,
  type TabNavigationState,
} from 'expo-router/build/react-navigation/native';
import { Protected } from 'expo-router/build/views/Protected';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/**
 * Tabs laid side by side, like WhatsApp: drag sideways and the page follows
 * your finger with the next tab coming in beside it; let go past a third of
 * the way (or flick) and it settles there, otherwise it springs back. Tapping
 * a tab slides across too. Built in JS on gesture-handler and Reanimated, so
 * it needs no native pager.
 *
 * Past the first or last tab the page does not slide away and leave a gap:
 * like Android (and WhatsApp), it stays put and stretches a little from the
 * edge you pull, then springs back when you let go.
 *
 * Rows that scroll sideways keep their swipes: they use gesture-handler's
 * ScrollView, which wins over the pager.
 */

type TabBarArgs = {
  state: TabNavigationState<ParamListBase>;
  descriptors: Record<string, any>;
  navigation: any;
};

type PagerProps = {
  id?: string;
  initialRouteName?: string;
  backBehavior?: any;
  children: ReactNode;
  screenListeners?: any;
  screenOptions?: any;
  screenLayout?: any;
  layout?: any;
  UNSTABLE_router?: any;
  UNSTABLE_routeNamesChangeBehavior?: any;
  tabBar: (props: TabBarArgs) => ReactNode;
};

const SETTLE = { duration: 260, easing: Easing.out(Easing.cubic) };

/** How much a page widens for an overscroll of `d` pt: grows slowly, never past 4%. */
function stretchFor(d: number, width: number) {
  'worklet';
  return Math.min(0.04, (0.12 * d) / (d + width));
}

function PagerNavigator({
  id,
  initialRouteName,
  backBehavior,
  children,
  screenListeners,
  screenOptions,
  screenLayout,
  layout,
  UNSTABLE_router,
  UNSTABLE_routeNamesChangeBehavior,
  tabBar,
}: PagerProps) {
  const { state, descriptors, navigation, NavigationContent } = useNavigationBuilder(TabRouter, {
    id,
    initialRouteName,
    backBehavior,
    children,
    screenListeners,
    screenOptions,
    screenLayout,
    layout,
    UNSTABLE_router,
    UNSTABLE_routeNamesChangeBehavior,
  } as any);

  const { width } = useWindowDimensions();
  const count = state.routes.length;
  const index = state.index;

  // Mount a tab the first time it is opened or sits next to the open one, so
  // a drag always has something to show; keep it mounted after that.
  const [seen, setSeen] = useState<Set<string>>(() => new Set());
  const near = state.routes.filter((_, i) => Math.abs(i - index) <= 1).map((r) => r.key);
  const missing = near.filter((k) => !seen.has(k));
  if (missing.length) setSeen(new Set([...seen, ...missing]));

  const x = useSharedValue(-index * width);
  const at = useSharedValue(index);
  // Overscroll past an end, in pt: above 0 past the first tab, below 0 past the last.
  const over = useSharedValue(0);

  // A tap on the tab bar (or any navigate) slides the row to that tab.
  useEffect(() => {
    at.set(index);
    x.set(withTiming(-index * width, SETTLE));
  }, [index, width, at, x]);

  const goTo = (i: number) => {
    const route = state.routes[i];
    if (route && i !== state.index) navigation.navigate(route.name, route.params);
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-14, 14])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      const dx = e.translationX;
      // Past the first or last tab the page holds still and stretches instead.
      const past = (at.get() === 0 && dx > 0) || (at.get() === count - 1 && dx < 0);
      over.set(past ? dx : 0);
      x.set(-at.get() * width + (past ? 0 : dx));
    })
    .onEnd((e) => {
      over.set(withTiming(0, SETTLE));
      let next = at.get();
      const far = Math.abs(e.translationX) > width / 3;
      const flick = Math.abs(e.velocityX) > 500;
      if (far || flick) next += e.translationX < 0 ? 1 : -1;
      next = Math.max(0, Math.min(count - 1, next));
      x.set(withTiming(-next * width, SETTLE));
      if (next !== at.get()) {
        at.set(next);
        scheduleOnRN(goTo, next);
      }
    });

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  // Widen the page from the edge you pull: scale, then shift so that edge stays put.
  // The first tab stretches rightward from its left edge, the last leftward from its right edge.
  const first = useAnimatedStyle(() => {
    const d = over.get();
    const s = d > 0 ? 1 + stretchFor(d, width) : 1;
    return { transform: [{ translateX: ((s - 1) * width) / 2 }, { scaleX: s }] };
  });
  const last = useAnimatedStyle(() => {
    const d = -over.get();
    const s = d > 0 ? 1 + stretchFor(d, width) : 1;
    return { transform: [{ translateX: (-(s - 1) * width) / 2 }, { scaleX: s }] };
  });

  return (
    <NavigationContent>
      <View style={styles.fill}>
        <GestureDetector gesture={pan}>
          <View style={[styles.fill, styles.clip]} collapsable={false}>
            <Animated.View style={[styles.row, { width: width * count }, row]}>
              {state.routes.map((route, i) => (
                <Animated.View
                  key={route.key}
                  style={[{ width }, i === 0 ? first : i === count - 1 ? last : null]}>
                  {seen.has(route.key) || near.includes(route.key) ? descriptors[route.key].render() : null}
                </Animated.View>
              ))}
            </Animated.View>
          </View>
        </GestureDetector>
        {tabBar({ state, descriptors, navigation })}
      </View>
    </NavigationContent>
  );
}

const Navigator = createNavigatorFactory(PagerNavigator as any)().Navigator;
const Layout = withLayoutContext<any, typeof Navigator, any, any>(Navigator);

/** Drop-in for expo-router's Tabs, with swipeable pages. */
export const PagerTabs = Object.assign((props: any) => <Layout {...props} />, {
  Screen: Layout.Screen,
  Protected,
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
  row: { flex: 1, flexDirection: 'row' },
});
