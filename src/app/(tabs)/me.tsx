import { Plane, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AwaySheet } from '@/components/sheets/away';
import { Avatar, Button, Label, List, ListRow, RowIcon, Segmented, Sheet } from '@/components/ui/kit';
import { SignOutButton } from '@/components/sign-out-button';
import { Text } from '@/components/ui/text';
import { UpdateRows } from '@/components/update';
import { BackupRow } from '@/components/sheets/account';
import { ReminderRows } from '@/components/reminder-settings';
import { Font, Space } from '@/constants/theme';
import { STUDIO, team, today } from '@/data/sample';
import { leaveStudio, useMe, useSession } from '@/data/session';
import { addAway, useStudio } from '@/data/store';
import { setAppearance, useAppearance, type Appearance } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** The third tab for shooters and editors: their details, days away and notifications. No Studio section. */
export default function MeScreen() {
  useStudio();
  const theme = useTheme();
  const { member: me, role } = useMe();
  const { guest } = useSession();
  const appearance = useAppearance();
  const [away, setAway] = useState(false);
  const [leaving, setLeaving] = useState(false);
  if (!me) return null;

  const upcoming = me.away.filter((a) => a.to >= today);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text variant="caption" tone="textSecondary">
          {STUDIO.name}
        </Text>
        <Text variant="largeTitle" style={{ marginBottom: Space.lg }}>
          Profile
        </Text>
        <View style={[styles.me, { backgroundColor: theme.surface }]}>
          <Avatar name={me.name} shade={team.indexOf(me)} size={54} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{me.name}</Text>
            <Text variant="caption" tone="textSecondary">
              {role === 'editor' ? 'Editor' : 'Shooter'}
              {me.phone ? ` · ${me.phone}` : ''}
            </Text>
          </View>
        </View>

        <Label>Days away</Label>
        <List>
          {upcoming.map((a) => (
            <ListRow key={a.from} left={<RowIcon icon={Plane} />} title={a.from === a.to ? day(a.from) : `${day(a.from)} – ${day(a.to)}`} subtitle={a.reason} />
          ))}
          <ListRow last left={<Plus size={16} strokeWidth={1.8} color={theme.textSecondary} />} title={<Text tone="textSecondary">Add days away</Text>} onPress={() => setAway(true)} />
        </List>
        <Text variant="caption" tone="textTertiary" style={{ margin: 6 }}>
          {STUDIO.owner} sees these on the Team screen before assigning shoots.
        </Text>

        <Label>App</Label>
        <List>
          <BackupRow />
          <ListRow
            title="Appearance"
            right={
              <Segmented<Appearance>
                value={appearance}
                onChange={setAppearance}
                options={[
                  { value: 'auto', label: 'Auto' },
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
              />
            }
          />
          <ReminderRows />
          <UpdateRows last />
        </List>

        <List style={{ marginTop: Space.lg }}>
          <ListRow last title={<Text tone="alert">Leave {STUDIO.name}</Text>} onPress={() => setLeaving(true)} />
        </List>
        {/* An anonymous account can't be signed back into, so no sign-out. */}
        {!guest ? <SignOutButton /> : null}
      </ScrollView>

      <AwaySheet visible={away} onClose={() => setAway(false)} onSave={(from, to, reason) => addAway(me.id, from, to, reason)} />
      <Sheet visible={leaving} onClose={() => setLeaving(false)} title={`Leave ${STUDIO.name}?`} subtitle="You come off every shoot you’re assigned to and lose access straight away. To come back you’ll need a new invite code.">
        <View style={{ flexDirection: 'row', gap: Space.sm, marginTop: Space.lg }}>
          <Button title="Stay" variant="outline" style={{ flex: 1 }} onPress={() => setLeaving(false)} />
          <Button
            title="Leave"
            style={{ flex: 1 }}
            onPress={() => {
              setLeaving(false);
              void leaveStudio().then((err) => err && Alert.alert(`Couldn't leave ${STUDIO.name}`, err));
            }}
          />
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.xxl },
  me: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 14 },
  name: { fontFamily: Font.medium, fontSize: 18, lineHeight: 23, letterSpacing: -0.4 },
});
