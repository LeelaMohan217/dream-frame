import { useRouter } from 'expo-router';
import { Bell, Building2, CalendarPlus, FileText, ListChecks, MessageCircle, Package, TrendingUp } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { STUDIO } from '@/components/sheets/money';
import { Avatar, Label, List, ListRow, RowIcon, Segmented, Toggle } from '@/components/ui/kit';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { bookings, packages, team, today } from '@/data/sample';
import { anonymous, signOut, useMe, viewAs } from '@/data/session';
import { useStudio } from '@/data/store';
import { setAppearance, useAppearance, type Appearance } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { inr, inrShort, monthName } from '@/lib/format';
import { collected, dues, monthRange, sum } from '@/lib/ledger';

/** Opened from the avatar on Home. The Studio section is the owner's alone. */
export default function ProfileScreen() {
  useStudio();
  const theme = useTheme();
  const router = useRouter();
  const appearance = useAppearance();
  const [calendar, setCalendar] = useState(true);
  const { member: me } = useMe();
  const crew = team.filter((m) => m.role !== 'owner');

  const month = collected(bookings, ...monthRange(today));
  const overdue = sum(dues(bookings, today).filter((d) => d.kind === 'overdue'));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader title="Profile" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.me, { backgroundColor: theme.surface }]}>
          <Avatar name={me?.name ?? 'Asha'} size={54} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{me?.name ?? 'Asha'}</Text>
            <Text variant="caption" tone="textSecondary">
              Owner · {me?.phone}
            </Text>
          </View>
        </View>

        <Label right="Owner only">Studio</Label>
        <List>
          <ListRow
            left={<RowIcon icon={TrendingUp} />}
            title="Revenue"
            subtitle={
              <Text variant="caption" tone="textSecondary">
                {inr(month.paise)} in {monthName(today).slice(0, 3)}
                {overdue ? <Text variant="caption" tone="alert">{` · ${inrShort(overdue)} overdue`}</Text> : null}
              </Text>
            }
            chevron
            onPress={() => router.push('/revenue')}
          />
          <ListRow left={<RowIcon icon={Building2} />} title="Studio details" right={<Value>{STUDIO.name}</Value>} />
          <ListRow left={<RowIcon icon={Package} />} title="Packages" right={<Value>{String(packages.length)}</Value>} chevron onPress={() => router.push('/packages')} />
          <ListRow left={<RowIcon icon={ListChecks} />} title="Shot list templates" right={<Value>6</Value>} />
          <ListRow left={<RowIcon icon={MessageCircle} />} title="WhatsApp messages" right={<Value>Reminder, receipt</Value>} />
          <ListRow last left={<RowIcon icon={FileText} />} title="Receipts & GST" right={<Value>Off</Value>} />
        </List>

        <Label>App</Label>
        <List>
          <ListRow left={<RowIcon icon={Bell} />} title="Notifications" />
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
          <ListRow last left={<RowIcon icon={CalendarPlus} />} title="Add shoots to phone calendar" right={<Toggle value={calendar} onChange={setCalendar} />} />
        </List>

        {/* An anonymous account can't be signed back into, so no sign-out. */}
        {!anonymous ? (
          <List style={{ marginTop: Space.lg }}>
            <ListRow last title={<Text tone="alert">Sign out</Text>} onPress={signOut} />
          </List>
        ) : null}

        {crew.length ? (
          <>
            <Label right="Sample only">View as</Label>
            <List>
              {crew.map((m, i) => (
                <ListRow
                  key={m.id}
                  last={i === crew.length - 1}
                  left={<Avatar name={m.name} shade={team.indexOf(m)} size={30} />}
                  title={m.name}
                  subtitle={m.role === 'editor' ? 'Editor' : 'Shooter'}
                  chevron
                  onPress={() => {
                    viewAs(m.id);
                    router.dismissAll();
                  }}
                />
              ))}
            </List>
            <Text variant="caption" tone="textTertiary" style={{ margin: 6 }}>
              See the app as they do, until Supabase sign-in is wired up. Sign out to come back as the owner.
            </Text>
          </>
        ) : null}
        <Text variant="caption" tone="textTertiary" style={{ textAlign: 'center', marginTop: Space.lg }}>
          {bookings.length} bookings · {STUDIO.upi}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Value({ children }: { children: string }) {
  return (
    <Text variant="caption" tone="textSecondary">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingBottom: 80 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 14 },
  name: { fontFamily: Font.medium, fontSize: 18, letterSpacing: -0.4 },
});
