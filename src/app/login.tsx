import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { AuthScreen, Field, SwitchLink } from '@/components/auth';
import { EmailSheet, looksLikeEmail } from '@/components/sheets/account';
import { Button } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { logIn, mobileIn } from '@/data/session';

export default function LoginScreen() {
  const router = useRouter();
  const [who, setWho] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const ok = (looksLikeEmail(who) || !!mobileIn(who)) && password.length > 0;

  const submit = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setProblem(null);
    const err = await logIn(who, password);
    setBusy(false);
    setProblem(err);
  };

  const edit = (set: (s: string) => void) => (t: string) => {
    setProblem(null);
    set(t);
  };

  return (
    <AuthScreen
      title="Welcome back"
      subtitle="Log in to your studio."
      footer={
        <>
          <Button title={busy ? 'Logging in…' : 'Log in'} disabled={!ok || busy} onPress={() => void submit()} style={{ height: 56, borderRadius: 999 }} />
          <SwitchLink question="New to Dream Frame?" action="Create an account" onPress={() => router.replace('/register')} />
        </>
      }>
      <Field label="Email or mobile number" value={who} onChangeText={edit(setWho)} placeholder="you@example.com or 98450 00000" keyboardType="email-address" autoCapitalize="none" autoComplete="username" textContentType="username" returnKeyType="next" />
      <Field label="Password" password value={password} onChangeText={edit(setPassword)} placeholder="Your password" autoCapitalize="none" autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()} />
      <Pressable accessibilityRole="button" onPress={() => setResetting(true)} style={{ alignSelf: 'flex-end', paddingVertical: Space.xs }}>
        <Text variant="caption" tone="textSecondary">
          Forgot password?
        </Text>
      </Pressable>
      {problem ? (
        <Text variant="caption" tone="alert" style={{ marginTop: Space.md }}>
          {problem}
        </Text>
      ) : null}
      <EmailSheet mode="reset" visible={resetting} onClose={() => setResetting(false)} initialEmail={looksLikeEmail(who) ? who.trim() : ''} />
    </AuthScreen>
  );
}
