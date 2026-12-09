import { Building2, KeyRound } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmailSheet } from '@/components/sheets/account';
import { Button, List, ListRow, RowIcon } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space, Type } from '@/constants/theme';
import { requestJoin, signInMode, signOut, startStudio, useSession } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';

type Choice = 'start' | 'join';

/** A number nobody knows chooses once: start a studio (and own it) or join one with a code. */
export default function WelcomeScreen() {
  const theme = useTheme();
  const [choice, setChoice] = useState<Choice>('start');
  const [studio, setStudio] = useState('');
  const session = useSession();
  const [name, setName] = useState(session.name ?? '');
  const [city, setCity] = useState('');
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const go = async (run: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const err = await run();
    setBusy(false);
    setProblem(err);
  };

  const canStart = studio.trim().length > 1 && name.trim().length > 1;
  const canJoin = code.trim().length === 6 && name.trim().length > 1;

  const field = (label: string, value: string, set: (v: string) => void, placeholder: string, last?: boolean, caps?: boolean) => (
    <ListRow
      last={last}
      title={
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text tone="textSecondary" style={{ width: 96 }}>
            {label}
          </Text>
          <TextInput
            value={value}
            onChangeText={(t) => {
              setProblem(null);
              // Codes arrive as "ABC-DEF"; only the letters and digits count.
              set(caps ? t.toUpperCase().replace(/[^A-Z0-9]/g, '') : t);
            }}
            placeholder={placeholder}
            placeholderTextColor={theme.textTertiary}
            autoCapitalize={caps ? 'characters' : 'words'}
            maxLength={caps ? 7 : 60}
            style={[Type.body, { flex: 1, color: theme.text, fontFamily: Font.medium, padding: 0, outlineStyle: 'none' } as object]}
          />
        </View>
      }
    />
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Welcome</Text>
          <Text tone="textSecondary" style={{ fontSize: 15, marginBottom: Space.lg }}>
            How are you using Dream Frame?
          </Text>

          <Option on={choice === 'start'} onPress={() => setChoice('start')} icon={<RowIcon icon={Building2} ink={choice === 'start'} />} title="Start a studio" subtitle="I run the bookings and the team">
            <List style={{ marginTop: Space.md, backgroundColor: theme.raised }}>
              {field('Studio name', studio, setStudio, 'Dream Frame Studio')}
              {field('Your name', name, setName, 'Your full name')}
              {field('City', city, setCity, 'Bengaluru', true)}
            </List>
          </Option>

          <Option on={choice === 'join'} onPress={() => setChoice('join')} icon={<RowIcon icon={KeyRound} ink={choice === 'join'} />} title="Join a team" subtitle="I have an invite code from my studio">
            <List style={{ marginTop: Space.md, backgroundColor: theme.raised }}>
              {field('Invite code', code, setCode, 'DF7K2Q', false, true)}
              {field('Your name', name, setName, 'Your full name', true)}
            </List>
          </Option>
          {problem ? (
            <Text variant="caption" tone="alert" style={{ marginTop: 8, marginLeft: 4 }}>
              {problem}
            </Text>
          ) : null}
        </ScrollView>

        <View style={styles.dock}>
          {choice === 'start' ? (
            <Button title={busy ? 'Creating…' : 'Create studio'} disabled={!canStart || busy} onPress={() => go(() => startStudio({ studio, name, city }))} />
          ) : (
            <Button title={busy ? 'Sending…' : 'Ask to join'} disabled={!canJoin || busy} onPress={() => go(() => requestJoin(code, name))} />
          )}
          {!session.guest ? (
            <Pressable onPress={signOut} style={{ alignSelf: 'center', padding: Space.md }}>
              <Text variant="caption" tone="textSecondary">
                {signInMode === 'phone' ? 'Use a different number' : 'Log out'}
              </Text>
            </Pressable>
          ) : null}
          {session.guest ? (
            <Pressable accessibilityRole="button" onPress={() => setSigningIn(true)} style={{ alignSelf: 'center', padding: Space.md }}>
              <Text variant="caption" tone="textSecondary">
                Already use Dream Frame? <Text variant="caption" style={{ fontFamily: Font.medium }}>Sign in with email</Text>
              </Text>
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
      <EmailSheet mode="signin" visible={signingIn} onClose={() => setSigningIn(false)} />
    </SafeAreaView>
  );
}

function Option({ on, onPress, icon, title, subtitle, children }: { on: boolean; onPress: () => void; icon: ReactNode; title: string; subtitle: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      onPress={() => {
        tapped();
        onPress();
      }}
      style={[styles.option, { backgroundColor: theme.surface, borderColor: on ? theme.ink : 'transparent' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {icon}
        <View style={{ flex: 1 }}>
          <Text variant="headline">{title}</Text>
          <Text variant="caption" tone="textSecondary">
            {subtitle}
          </Text>
        </View>
        <View style={[styles.radio, { borderColor: on ? theme.ink : theme.textTertiary }]}>{on ? <View style={[styles.radioDot, { backgroundColor: theme.ink }]} /> : null}</View>
      </View>
      {on ? children : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.xxl, paddingBottom: Space.lg },
  title: { fontFamily: Font.medium, fontSize: 30, lineHeight: 36, letterSpacing: -1, marginBottom: 4 },
  option: { borderRadius: 22, padding: 14, borderWidth: 1.5, marginBottom: 10 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 11, height: 11, borderRadius: 6 },
  dock: { paddingHorizontal: Space.xl, paddingBottom: Space.sm },
});
