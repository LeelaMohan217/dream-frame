import { useRouter } from 'expo-router';
import { useState } from 'react';

import { AuthScreen, Field, SwitchLink } from '@/components/auth';
import { looksLikeEmail, MIN_PASSWORD } from '@/components/sheets/account';
import { Button } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { register, resendRegister } from '@/data/session';

/** "98450 00000" as it's typed. */
const pretty = (d: string) => (d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d);

/**
 * Name, phone, email, password; then, as in Roomly, "check your email": the
 * link in it confirms the account and opens the app signed in. Starting or
 * joining a studio comes next, on Welcome.
 */
export default function RegisterScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState('');
  const [password, setPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const phoneOk = /^[6-9]\d{9}$/.test(digits);
  const ok = name.trim().length > 1 && phoneOk && looksLikeEmail(email) && password.length >= MIN_PASSWORD;

  const run = async (task: () => Promise<string | null>) => {
    if (busy) return null;
    setBusy(true);
    setProblem(null);
    setNote(null);
    const err = await task();
    setBusy(false);
    return err;
  };

  const create = async () => {
    if (!ok) return;
    const res = await run(() => register({ name, email, password, phone: `+91 ${pretty(digits)}` }));
    if (res === 'confirm') setConfirming(true);
    else setProblem(res);
  };

  const resend = async () => {
    const err = await run(() => resendRegister(email));
    if (err) setProblem(err);
    else setNote('Sent again.');
  };

  const edit = (set: (s: string) => void) => (t: string) => {
    setProblem(null);
    set(t);
  };

  const message = problem ? (
    <Text variant="caption" tone="alert" style={{ marginTop: Space.xs }}>
      {problem}
    </Text>
  ) : note ? (
    <Text variant="caption" tone="textSecondary" style={{ marginTop: Space.xs }}>
      {note}
    </Text>
  ) : null;

  if (confirming) {
    return (
      <AuthScreen
        title="Check your email"
        subtitle={`We sent a link to ${email.trim()}. Open it on this phone to finish; Dream Frame opens signed in. It can take a minute, so check spam too.`}
        footer={
          <>
            <Button title={busy ? 'Sending…' : 'Send it again'} variant="outline" disabled={busy} onPress={() => void resend()} style={{ height: 56, borderRadius: 999 }} />
            <SwitchLink question="Opened it somewhere else?" action="Log in" onPress={() => router.replace('/login')} />
          </>
        }>
        {message}
        <SwitchLink question="Wrong email?" action="Change it" onPress={() => setConfirming(false)} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Create your account"
      subtitle="For the studio owner and the crew. You’ll start or join a studio next."
      footer={
        <>
          <Button title={busy ? 'Creating…' : 'Create account'} disabled={!ok || busy} onPress={() => void create()} style={{ height: 56, borderRadius: 999 }} />
          <SwitchLink question="Already have an account?" action="Log in" onPress={() => router.replace('/login')} />
        </>
      }>
      <Field label="Your name" value={name} onChangeText={edit(setName)} placeholder="Your full name" autoCapitalize="words" autoComplete="name" textContentType="name" returnKeyType="next" maxLength={60} />
      <Field
        label="Phone number"
        prefix="+91"
        value={pretty(digits)}
        onChangeText={(t) => edit(setDigits)(t.replace(/\D/g, '').slice(-10))}
        placeholder="98450 00000"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="next"
        maxLength={11}
      />
      {digits.length === 10 && !phoneOk ? (
        <Text variant="caption" tone="alert" style={{ marginTop: -6, marginBottom: Space.sm }}>
          That doesn’t look like an Indian mobile number.
        </Text>
      ) : null}
      <Field label="Email" value={email} onChangeText={edit(setEmail)} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
      <Field
        label="Password"
        password
        value={password}
        onChangeText={edit(setPassword)}
        placeholder={`At least ${MIN_PASSWORD} characters`}
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={() => void create()}
      />
      {message}
    </AuthScreen>
  );
}
