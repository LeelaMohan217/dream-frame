import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';

/**
 * The building blocks shared by every screen after Home: section labels,
 * grouped lists, segmented controls, chips, buttons, toggles and sheets.
 * Each mirrors a piece of the approved mockups in docs/mockups.
 */

/** "FUNCTIONS" above a group, with an optional note on the right. */
export function Label({ children, right, style }: { children: string; right?: string; style?: ViewStyle }) {
  return (
    <View style={[styles.label, style]}>
      <Text tone="textSecondary" style={styles.labelText}>
        {children.toUpperCase()}
      </Text>
      {right ? (
        <Text variant="caption" tone="textTertiary">
          {right}
        </Text>
      ) : null}
    </View>
  );
}

/** A group of rows separated by hairlines, sitting right on the page: no card behind it. */
export function List({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={style}>{children}</View>;
}

export function ListRow({
  left,
  title,
  subtitle,
  subtitleTone = 'textSecondary',
  right,
  onPress,
  last,
  dim,
  chevron,
  strike,
  children,
}: {
  left?: ReactNode;
  title?: ReactNode;
  subtitle?: ReactNode;
  subtitleTone?: 'textSecondary' | 'textTertiary' | 'alert';
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  dim?: boolean;
  chevron?: boolean;
  strike?: boolean;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const body = (
    <View
      style={[
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
        dim && { opacity: 0.5 },
      ]}>
      {left}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {typeof title === 'string' ? (
          <Text
            variant="headline"
            numberOfLines={1}
            style={[{ fontSize: 14 }, strike && { textDecorationLine: 'line-through', color: theme.textTertiary }]}>
            {title}
          </Text>
        ) : (
          title
        )}
        {typeof subtitle === 'string' ? (
          <Text variant="caption" tone={subtitleTone} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
        {children}
      </View>
      {right}
      {chevron ? <Chevron /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={() => {
        tapped();
        onPress();
      }}
      // A soft grey highlight while pressed, a little wider than the row.
      style={({ pressed }) => [styles.pressRow, { backgroundColor: pressed ? theme.surface : 'transparent' }]}>
      {body}
    </Pressable>
  );
}

/** The hairline between plain rows, inside the page margins. */
export function Divider() {
  const theme = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border }} />;
}

export function Chevron() {
  const theme = useTheme();
  return <Text style={{ color: theme.textTertiary, fontSize: 18, lineHeight: 20, marginLeft: 2 }}>›</Text>;
}

/** Grey track with a white thumb on the chosen option. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  full,
  style,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  full?: boolean;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.seg, { backgroundColor: theme.sunken }, full ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' }, style]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              tapped();
              onChange(o.value);
            }}
            style={[styles.segItem, full && { flex: 1 }, on && { backgroundColor: theme.raised }]}>
            <Text style={{ fontFamily: Font.medium, fontSize: 13, color: on ? theme.text : theme.textSecondary }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A pill you can pick. Black when on; dashed for "Other" or "Custom". */
export function Chip({ label, on, onPress, dashed, small }: { label: string; on?: boolean; onPress?: () => void; dashed?: boolean; small?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={() => {
        tapped();
        onPress?.();
      }}
      style={[
        styles.chip,
        small && styles.chipSmall,
        on
          ? { backgroundColor: theme.ink, borderColor: theme.ink }
          : { backgroundColor: dashed ? 'transparent' : theme.surface, borderColor: dashed ? theme.textTertiary : 'transparent', borderStyle: dashed ? 'dashed' : 'solid' },
      ]}>
      <Text style={{ fontFamily: Font.medium, fontSize: small ? 11.5 : 12.5, color: on ? theme.onInk : dashed ? theme.textSecondary : theme.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Full-width action. One black button per screen; the rest are outlined. */
export function Button({
  title,
  icon: Icon,
  onPress,
  variant = 'ink',
  disabled,
  size = 'lg',
  style,
  fg: fgOverride,
}: {
  /** Text colour, for buttons placed on a black card. */
  fg?: string;
  title: string;
  icon?: LucideIcon;
  onPress?: () => void;
  /** danger: the red button that confirms a delete. */
  variant?: 'ink' | 'outline' | 'danger';
  disabled?: boolean;
  size?: 'lg' | 'sm';
  style?: ViewStyle | ViewStyle[];
}) {
  const theme = useTheme();
  const ink = variant === 'ink';
  const danger = variant === 'danger';
  const fg = fgOverride ?? (ink ? theme.onInk : danger ? '#FFFFFF' : theme.text);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        tapped();
        onPress?.();
      }}
      style={({ pressed }) => [
        size === 'lg' ? styles.btn : styles.btnSm,
        // Grey fill, no outline; it turns a shade darker while pressed.
        ink ? { backgroundColor: theme.ink } : danger ? { backgroundColor: theme.alert } : { backgroundColor: pressed ? theme.pill : theme.surface },
        { opacity: disabled ? 0.35 : pressed && (ink || danger) ? 0.8 : 1 },
        style,
      ]}>
      {Icon ? <Icon size={size === 'lg' ? 16 : 13} strokeWidth={1.8} color={fg} /> : null}
      <Text style={{ fontFamily: Font.medium, fontSize: size === 'lg' ? 14.5 : 12.5, color: fg }}>{title}</Text>
    </Pressable>
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => {
        tapped();
        onChange(!value);
      }}
      style={[styles.toggle, { backgroundColor: value ? theme.ink : theme.track }]}>
      <View style={[styles.knob, { backgroundColor: value ? theme.onInk : theme.raised, alignSelf: value ? 'flex-end' : 'flex-start' }]} />
    </Pressable>
  );
}

/** Round tick. `partial` (0–1) fills it like a pie for work in progress. */
export function Check({ on, square, onPress, alert }: { on: boolean; square?: boolean; onPress?: () => void; alert?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      hitSlop={8}
      onPress={() => {
        tapped();
        onPress?.();
      }}
      style={[
        styles.check,
        { borderRadius: square ? 6 : 11, borderColor: on ? theme.ink : alert ? theme.alert : theme.textTertiary, backgroundColor: on ? theme.ink : 'transparent' },
      ]}>
      {on ? <Text style={{ color: theme.onInk, fontSize: 12, lineHeight: 14, fontFamily: Font.semibold }}>✓</Text> : null}
    </Pressable>
  );
}

const SHADES = (theme: ReturnType<typeof useTheme>) => [theme.ink, theme.textSecondary, theme.textTertiary, '#C4C3BF'];

/** A single initial. Shade by position so a crew reads as a group. */
export function Avatar({ name, shade = 0, size = 36 }: { name: string; shade?: number; size?: number }) {
  const theme = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: SHADES(theme)[shade % 4], alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: shade % 4 === 0 ? theme.onInk : '#fff', fontFamily: Font.medium, fontSize: size * 0.37 }}>{name.trim()[0]?.toUpperCase()}</Text>
    </View>
  );
}

/** "12 / SAT" in a small tile. Black for today. */
export function DateBlock({ top, bottom, dark, dashed, plain }: { top: string; bottom: string; dark?: boolean; dashed?: boolean; plain?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.dateBlock,
        plain ? { width: 40, height: undefined } : null,
        !plain && { backgroundColor: dark ? theme.ink : dashed ? 'transparent' : theme.surface },
        dashed && { borderWidth: 1, borderStyle: 'dashed', borderColor: theme.textTertiary },
      ]}>
      <Text style={{ fontFamily: Font.medium, fontSize: plain ? 17 : 18, lineHeight: 20, letterSpacing: -0.5, color: dark ? theme.onInk : theme.text }}>{top}</Text>
      <Text style={{ fontFamily: Font.medium, fontSize: 10, color: dark ? theme.onInk : theme.textTertiary, opacity: dark ? 0.6 : 1 }}>{bottom}</Text>
    </View>
  );
}

/** Small outlined pill: a status or a role. */
export type Status = 'success' | 'warning' | 'alert';

export function Tag({ label, ink, dashed, tone }: { label: string; ink?: boolean; dashed?: boolean; tone?: Status }) {
  const theme = useTheme();
  if (tone) {
    return (
      <View style={[styles.tag, { backgroundColor: theme[`${tone}Soft`] }]}>
        <Text style={{ fontFamily: Font.medium, fontSize: 11, color: theme[tone] }}>{label}</Text>
      </View>
    );
  }
  return (
    <View
      style={[
        styles.tag,
        ink
          ? { backgroundColor: theme.ink }
          : { backgroundColor: theme.raised, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth, borderStyle: dashed ? 'dashed' : 'solid' },
      ]}>
      <Text style={{ fontFamily: Font.medium, fontSize: 11, color: ink ? theme.onInk : theme.textSecondary }}>{label}</Text>
    </View>
  );
}

/** Black "Now" tag with a dot. */
export function LiveTag({ label = 'Now' }: { label?: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.tag, { backgroundColor: theme.ink, flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: theme.onInk }} />
      <Text style={{ fontFamily: Font.medium, fontSize: 11, color: theme.onInk }}>{label}</Text>
    </View>
  );
}

/** A dot and a line of text: red for late or clashing, amber for "needs doing". */
export function Flag({ text, tone = 'alert' }: { text: string; tone?: Exclude<Status, 'success'> }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: theme[tone] }} />
      <Text variant="caption" tone={tone} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

export function Stat({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.surface }]}>
      <Text variant="micro" tone="textSecondary" style={{ fontFamily: Font.regular }}>
        {label}
      </Text>
      <Text variant="headline" tone={alert ? 'alert' : 'text'} style={{ fontSize: 16, marginTop: 3 }}>
        {value}
      </Text>
    </View>
  );
}

/** Thin progress bar; `inverse` for use on a black card. */
export function Bar({ value, inverse, style }: { value: number; inverse?: boolean; style?: ViewStyle }) {
  const theme = useTheme();
  const pct = `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` as const;
  return (
    <View style={[{ height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: inverse ? 'rgba(127,127,127,0.35)' : theme.track }, style]}>
      <View style={{ height: 4, width: pct, backgroundColor: inverse ? theme.onInk : theme.ink }} />
    </View>
  );
}

/** Shot → Editing → Review → Delivered. */
export function Steps({ steps, at }: { steps: string[]; at: number }) {
  const theme = useTheme();
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 4, marginTop: 8 }}>
        {steps.map((s, i) => (
          <View key={s} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= at ? theme.ink : theme.track }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 5 }}>
        {steps.map((s, i) => (
          <Text
            key={s}
            style={{ flex: 1, fontSize: 10.5, fontFamily: i === at ? Font.medium : Font.regular, color: i === at ? theme.text : theme.textTertiary, textAlign: i === 0 ? 'left' : i === steps.length - 1 ? 'right' : 'center' }}>
            {s}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** A bottom sheet over a dimmed screen. Tap outside to close. */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  footer,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  /** The sheet's main button: kept below the scrolling part, so it stays in view above the keyboard. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // The sheet rides on top of the keyboard, and shrinks (scrolling inside) to
  // fit the space left above it, so whatever is being typed stays in view.
  const keyboardHeight = useKeyboardHeight();
  // On Android that height leaves out the navigation bar, but the sheet sits at
  // the very bottom of the screen (edge-to-edge), behind that bar: add it back.
  const keyboard = keyboardHeight && Platform.OS === 'android' ? keyboardHeight + insets.bottom : keyboardHeight;
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);

  useEffect(() => {
    if (!keyboard) return;
    // Bring the field being typed into view once the sheet has moved up.
    const t = setTimeout(() => {
      const field = TextInput.State.currentlyFocusedInput();
      if (!field || !content.current) return;
      field.measureLayout(
        content.current,
        (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 90), animated: true }),
        () => {},
      );
    }, 60);
    return () => clearTimeout(t);
  }, [keyboard]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,20,20,0.38)' }]} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              marginBottom: keyboard,
              paddingBottom: keyboard ? 12 : Math.max(insets.bottom, 16) + 14,
              maxHeight: keyboard ? window.height - keyboard - insets.top - 12 : '92%',
            },
          ]}>
          <View style={[styles.grab, { backgroundColor: theme.track }]} />
          <ScrollView ref={scroll} bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View ref={content}>
              {title ? <Text style={styles.sheetTitle}>{title}</Text> : null}
              {subtitle ? (
                <Text variant="caption" tone="textSecondary" style={{ marginTop: 2 }}>
                  {subtitle}
                </Text>
              ) : null}
              {children}
            </View>
          </ScrollView>
          {footer ? <View style={{ paddingTop: keyboard ? Space.md : Space.lg }}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

/** Black card used for the one most important thing on a screen. */
export function InkCard({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const theme = useTheme();
  return <View style={[{ backgroundColor: theme.ink, borderRadius: Radius.lg, padding: Space.lg }, style]}>{children}</View>;
}

/** Round button with an icon, used in rows: call, WhatsApp. */
export function RoundIcon({ icon: Icon, onPress, ink, label }: { icon: LucideIcon; onPress?: () => void; ink?: boolean; label: string }) {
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
        styles.round,
        ink ? { backgroundColor: theme.ink, opacity: pressed ? 0.8 : 1 } : { backgroundColor: pressed ? theme.pill : theme.surface },
      ]}>
      <Icon size={15} strokeWidth={1.7} color={ink ? theme.onInk : theme.text} />
    </Pressable>
  );
}

/** Icon in a small circle at the start of a row. */
export function RowIcon({ icon: Icon, ink }: { icon: LucideIcon; ink?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.round, ink ? { backgroundColor: theme.ink } : { backgroundColor: theme.surface }]}>
      <Icon size={15} strokeWidth={1.6} color={ink ? theme.onInk : theme.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: Space.lg, marginBottom: Space.sm, marginHorizontal: 4 },
  // paddingRight: Android measures letter-spaced text a little short and clips the last letter ("TODA").
  labelText: { fontSize: 11, letterSpacing: 0.6, fontFamily: Font.regular, paddingRight: 6, flexShrink: 1 },
  pressRow: { marginHorizontal: -Space.sm, paddingHorizontal: Space.sm, borderRadius: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  seg: { flexDirection: 'row', borderRadius: Radius.pill, padding: 3, gap: 2 },
  segItem: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.pill, alignItems: 'center' },
  chip: { paddingHorizontal: 12, height: 34, justifyContent: 'center', borderRadius: Radius.pill, borderWidth: StyleSheet.hairlineWidth },
  chipSmall: { height: 26, paddingHorizontal: 9 },
  btn: { height: 50, borderRadius: Radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: Space.lg },
  btnSm: { height: 34, borderRadius: Radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 13, alignSelf: 'center' },
  toggle: { width: 42, height: 26, borderRadius: 13, padding: 3, justifyContent: 'center' },
  knob: { width: 20, height: 20, borderRadius: 10 },
  check: { width: 22, height: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dateBlock: { width: 46, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.pill, alignSelf: 'flex-start' },
  stat: { flex: 1, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 11 },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: Space.xl, paddingTop: 10 },
  grab: { width: 38, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 14 },
  sheetTitle: { fontFamily: Font.medium, fontSize: 21, letterSpacing: -0.5, lineHeight: 26 },
  round: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
