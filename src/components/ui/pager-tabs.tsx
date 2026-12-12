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
      let dx = e.translationX;
      // Past the first or last tab the page only gives a little.
      if ((at.get() === 0 && dx > 0) || (at.get() === count - 1 && dx < 0)) dx *= 0.25;
      x.set(-at.get() * width + dx);
    })
    .onEnd((e) => {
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

  return (
    <NavigationContent>
      <View style={styles.fill}>
        <GestureDetector gesture={pan}>
          <View style={[styles.fill, styles.clip]} collapsable={false}>
            <Animated.View style={[styles.row, { width: width * count }, row]}>
              {state.routes.map((route) => (
                <View key={route.key} style={{ width }}>
                  {seen.has(route.key) || near.includes(route.key) ? descriptors[route.key].render() : null}
                </View>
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
