import { MailCheck, ShieldAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, ListRow, Sheet } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Radius, Space, Type } from '@/constants/theme';
import { sampleOpenLink, sendBackupLink, sendReset, sendSignInLink, setNewPassword, skipNewPassword, useSession } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';
import { live } from '@/lib/supabase';

export const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
export const MIN_PASSWORD = 6;

type Mode = 'backup' | 'signin' | 'reset';

const COPY: Record<Mode, { title: string; subtitle: string; sent: string }> = {
  backup: {
    title: 'Save your account',
    subtitle: 'Add an email. If you lose or change this phone, log in with it and your studio comes back.',
    sent: 'Open the link in it on this phone. Dream Frame opens and asks you for a password.',
  },
  signin: {
    title: 'Sign in with email',
    subtitle: 'Use the email you saved your account with.',
    sent: 'Open the link in it on this phone to sign in.',
  },
  reset: {
    title: 'Reset your password',
    subtitle: 'We’ll email you a link. Open it on this phone to choose a new password.',
    sent: 'Open the link in it on this phone. Dream Frame opens and asks for a new password.',
  },
};

/** A quiet text button under the main one. */
function TextLink({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 12, marginTop: Space.xs }}>
      <Text variant="headline" tone="textSecondary" style={{ fontSize: 14 }}>
        {title}
      </Text>
    </Pressable>
  );
}

/** The email box shared by these sheets. */
function EmailInput({ value, onChange, placeholder, password }: { value: string; onChange: (s: string) => void; placeholder: string; password?: boolean }) {
  const theme = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={theme.textTertiary}
      keyboardType={password ? 'default' : 'email-address'}
      secureTextEntry={password}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete={password ? 'new-password' : 'email'}
      maxLength={120}
      style={[Type.body, styles.input, { backgroundColor: theme.surface, color: theme.text, outlineStyle: 'none' } as object]}
    />
  );
}

/**
 * An email, then "check your inbox". As in Roomly, the email holds a link:
 * opening it on the phone brings the person back into Dream Frame (see
 * openAuthLink). "backup" saves this phone's anonymous account, "signin"
 * brings a saved account onto this phone, "reset" is Forgot password.
 */
export function EmailSheet({ mode, visible, onClose, initialEmail = '' }: { mode: Mode; visible: boolean; onClose: () => void; initialEmail?: string }) {
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [opened, setOpened] = useState(false);
  if (opened !== visible) {
    setOpened(visible);
    if (visible) {
      setEmail(initialEmail);
      setSent(false);
      setProblem(null);
      setNote(null);
    }
  }

  const send = async (again = false) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setNote(null);
    const err = await (mode === 'backup' ? sendBackupLink(email) : mode === 'reset' ? sendReset(email) : sendSignInLink(email));
    setBusy(false);
    if (err) setProblem(err);
    else if (again) setNote('Sent again.');
    else setSent(true);
  };

  const message = problem ? (
    <Text variant="caption" tone="alert">
      {problem}
    </Text>
  ) : note ? (
    <Text variant="caption" tone="textSecondary">
      {note}
    </Text>
  ) : null;

  return (
    <Sheet visible={visible} onClose={onClose} title={sent ? 'Check your email' : COPY[mode].title} subtitle={sent ? undefined : COPY[mode].subtitle}>
      {sent ? (
        <>
          <View style={[styles.sent, { backgroundColor: theme.surface }]}>
            <MailCheck size={20} strokeWidth={1.7} color={theme.text} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="headline">We emailed {email.trim()}</Text>
              <Text variant="caption" tone="textSecondary">
                {COPY[mode].sent} It can take a minute; check spam too.
              </Text>
            </View>
          </View>
          <View style={{ marginTop: Space.sm }}>{message}</View>
          {live ? null : (
            // The sample has no inbox: this stands in for opening the link.
            <Button
              title="Open the link (sample)"
              onPress={() => {
                sampleOpenLink(mode, email);
                onClose();
              }}
              style={{ marginTop: Space.lg }}
            />
          )}
          <Button title={busy ? 'Sending…' : 'Send it again'} variant="outline" disabled={busy} onPress={() => void send(true)} style={{ marginTop: live ? Space.lg : Space.sm }} />
          <TextLink title="Use a different email" onPress={() => setSent(false)} />
        </>
      ) : (
        <>
          <View style={{ marginTop: Space.md, gap: Space.sm }}>
            <EmailInput
              value={email}
              onChange={(t) => {
                setProblem(null);
                setEmail(t);
              }}
              placeholder="you@example.com"
            />
            {message}
          </View>
          <Button title={busy ? 'Sending…' : 'Email me a link'} disabled={!looksLikeEmail(email) || busy} onPress={() => void send()} style={{ marginTop: Space.lg }} />
        </>
      )}
    </Sheet>
  );
}

/**
 * Shown over any screen right after an email link signed in, when a password
 * is wanted: a Forgot password link, or one that saved an anonymous account.
 */
export function PasswordSheet() {
  const { passwordFor } = useSession();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ok = password.length >= MIN_PASSWORD;

  const save = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setProblem(null);
    const err = await setNewPassword(password);
    setBusy(false);
    if (err) setProblem(err);
    else setPassword('');
  };

  const reset = passwordFor === 'reset';
  return (
    <Sheet
      visible={!!passwordFor}
      onClose={skipNewPassword}
      title={reset ? 'Choose a new password' : 'Choose a password'}
      subtitle={reset ? 'You’re signed in. Set the password to log in with from now on.' : 'Email saved. Add a password so you can log in on another phone.'}>
      <View style={{ marginTop: Space.md, gap: Space.sm }}>
        <EmailInput
          value={password}
          onChange={(t) => {
            setProblem(null);
            setPassword(t);
          }}
          placeholder={`At least ${MIN_PASSWORD} characters`}
          password
        />
        {problem ? (
          <Text variant="caption" tone="alert">
            {problem}
          </Text>
        ) : null}
      </View>
      <Button title={busy ? 'Saving…' : 'Save password'} disabled={!ok || busy} onPress={() => void save()} style={{ marginTop: Space.lg }} />
      <TextLink title="Later" onPress={skipNewPassword} />
    </Sheet>
  );
}

/**
 * For an anonymous account only (made before Register existed): a nudge to
 * save it with an email and password before the phone is lost.
 */
export function BackupRow({ last }: { last?: boolean }) {
  const theme = useTheme();
  const { guest } = useSession();
  const [open, setOpen] = useState(false);
  if (!guest) return null;
  return (
    <>
      <ListRow
        last={last}
        left={<ShieldAlert size={18} strokeWidth={1.7} color={theme.alert} />}
        title="Save your account"
        subtitle="Add an email and password so a lost phone doesn’t lose your studio"
        subtitleTone="alert"
        chevron
        onPress={() => setOpen(true)}
      />
      <EmailSheet mode="backup" visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  input: { borderRadius: Radius.md, paddingHorizontal: 14, height: 48 },
  sent: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderRadius: Radius.md, padding: 14, marginTop: Space.md },
});
