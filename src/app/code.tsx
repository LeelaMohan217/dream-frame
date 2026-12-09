import { useRouter } from 'expo-router';
import { ChevronLeft, Delete } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { sendCode, useSession, verifyCode } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';

const LENGTH = 6;
const RESEND = 30;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

/**
 * The SMS code. On Android it fills itself in from the message. Without a
 * Supabase project (sample mode) any six digits work, except 000000.
 */
export default function CodeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { phone } = useSession();
  const [code, setCode] = useState('');
  const [left, setLeft] = useState(RESEND);
  const [wrong, setWrong] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [shake] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const press = (k: string) => {
    if (checking) return;
    tapped();
    if (k === 'del') {
      setWrong(null);
      setCode((c) => c.slice(0, -1));
      return;
    }
    const next = (code + k).slice(0, LENGTH);
    setWrong(null);
    setCode(next);
    if (next.length < LENGTH) return;
    setChecking(true);
    // On success the session moves on and this screen goes away.
    void verifyCode(next).then((err) => {
      setChecking(false);
      if (!err) return;
      setWrong(err);
      Animated.sequence([10, -10, 6, -6, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 60, useNativeDriver: true }))).start(() => setCode(''));
    });
  };

  const resend = async () => {
    setLeft(RESEND);
    const err = await sendCode();
    if (err) setWrong(err);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.wrap}>
        <View style={{ flexDirection: 'row' }}>
          <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))} />
        </View>
        <Text style={styles.title}>Enter the code</Text>
        <Text tone="textSecondary">
          Sent to {phone} ·{' '}
          <Text style={{ fontFamily: Font.medium }} onPress={() => router.back()}>
            Change
          </Text>
        </Text>

        <Animated.View style={[styles.boxes, { transform: [{ translateX: shake }] }]}>
          {Array.from({ length: LENGTH }, (_, i) => {
            const filled = i < code.length;
            const current = i === code.length;
            return (
              <View
                key={i}
                style={[
                  styles.box,
                  { backgroundColor: theme.raised, borderColor: wrong ? theme.alert : current ? theme.ink : theme.border, borderWidth: current || wrong ? 1.5 : StyleSheet.hairlineWidth },
                ]}>
                <Text style={styles.digit}>{filled ? code[i] : ''}</Text>
              </View>
            );
          })}
        </Animated.View>
        <Text variant="caption" tone={wrong ? 'alert' : 'textSecondary'} style={{ textAlign: 'center' }}>
          {wrong ?? (checking ? 'Checking…' : left > 0 ? `Resend code in 0:${String(left).padStart(2, '0')}` : '')}
        </Text>
        {!wrong && left <= 0 ? (
          <Pressable onPress={resend} style={{ alignSelf: 'center' }} hitSlop={8}>
            <Text variant="caption" style={{ fontFamily: Font.medium }}>
              Resend code
            </Text>
          </Pressable>
        ) : null}

        <View style={{ flex: 1 }} />
        <View style={styles.pad}>
          {KEYS.map((k, i) =>
            k ? (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={k === 'del' ? 'Delete' : k}
                onPress={() => press(k)}
                style={({ pressed }) => [styles.key, pressed && { backgroundColor: theme.sunken }]}>
                {k === 'del' ? <Delete size={22} strokeWidth={1.6} color={theme.text} /> : <Text style={styles.keyText}>{k}</Text>}
              </Pressable>
            ) : (
              <View key={i} style={styles.key} />
            ),
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.md },
  title: { fontFamily: Font.medium, fontSize: 28, lineHeight: 34, letterSpacing: -0.9, marginTop: Space.xl, marginBottom: 6 },
  boxes: { flexDirection: 'row', gap: 8, marginTop: 28, marginBottom: 14 },
  box: { flex: 1, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: Font.medium, fontSize: 24, lineHeight: 30 },
  pad: { flexDirection: 'row', flexWrap: 'wrap' },
  key: { width: '33.33%', height: 62, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  keyText: { fontFamily: Font.medium, fontSize: 24, lineHeight: 30 },
});
