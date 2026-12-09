import { useRouter } from 'expo-router';
import { Aperture } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmailSheet } from '@/components/sheets/account';
import { Button } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { anonymous, getStarted, sendCode, setPhone, useSession } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';

/** "98450 00000" as it's typed. */
const pretty = (digits: string) => (digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits);

/** Everyone signs in with their phone number: no passwords, no email. */
export default function SignInScreen() {
  const theme = useTheme();
  const router = useRouter();
  const session = useSession();
  const [digits, setDigits] = useState(session.phone.replace(/\D/g, '').slice(-10));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const ok = digits.length === 10 && /^[6-9]/.test(digits);

  const start = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const err = await getStarted();
    setBusy(false);
    setProblem(err);
  };

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setPhone(`+91 ${pretty(digits)}`);
    const err = await sendCode();
    setBusy(false);
    if (err) setProblem(err);
    else router.push('/code');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.wrap}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <View style={[styles.mark, { backgroundColor: theme.ink }]}>
            <Aperture size={30} strokeWidth={1.5} color={theme.onInk} />
          </View>
          <Text style={styles.brand}>Dream Frame</Text>
          <Text tone="textSecondary" style={{ fontSize: 15, lineHeight: 21, marginTop: 6, maxWidth: 300 }}>
            Bookings, shoots and deliveries for your studio and your crew.
          </Text>
        </View>

        {anonymous ? (
          // No sign-in for now: only reached when the first launch had no internet.
          <>
            <Button title={busy ? 'Starting…' : 'Get started'} disabled={busy} onPress={start} />
            <Text variant="caption" tone={problem ? 'alert' : 'textSecondary'} style={{ textAlign: 'center', marginTop: Space.md }}>
              {problem ?? 'Needs an internet connection the first time.'}
            </Text>
            <Button title="Sign in with email" variant="outline" onPress={() => setSigningIn(true)} style={{ marginTop: Space.md, marginBottom: Space.lg }} />
            <EmailSheet mode="signin" visible={signingIn} onClose={() => setSigningIn(false)} />
          </>
        ) : (
        <>
        <View style={[styles.field, { backgroundColor: theme.raised, borderColor: ok ? theme.ink : theme.border }]}>
          <Text style={styles.prefix}>+91</Text>
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <TextInput
            value={pretty(digits)}
            onChangeText={(t) => {
              setProblem(null);
              setDigits(t.replace(/\D/g, '').slice(0, 10));
            }}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            placeholder="98450 00000"
            placeholderTextColor={theme.textTertiary}
            onSubmitEditing={ok ? send : undefined}
            style={[styles.input, { color: theme.text, outlineStyle: 'none' } as object]}
          />
        </View>
        <Button title={busy ? 'Sending…' : 'Send code'} disabled={!ok || busy} onPress={send} style={{ marginTop: Space.md }} />
        <Text variant="caption" tone={problem ? 'alert' : 'textSecondary'} style={{ textAlign: 'center', marginTop: Space.md, marginBottom: Space.lg }}>
          {problem ?? 'We’ll text you a 6-digit code.'}
        </Text>
        </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: Space.xl },
  mark: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: Space.lg },
  brand: { fontFamily: Font.medium, fontSize: 34, letterSpacing: -1.2, lineHeight: 40 },
  field: { flexDirection: 'row', alignItems: 'center', height: 56, borderRadius: 999, borderWidth: 1, paddingHorizontal: 20 },
  prefix: { fontFamily: Font.medium, fontSize: 17 },
  divider: { width: 1, height: 22, marginHorizontal: 12 },
  input: { flex: 1, fontFamily: Font.medium, fontSize: 17, letterSpacing: 0.3, padding: 0 },
});
