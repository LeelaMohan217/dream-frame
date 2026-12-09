import { useRouter } from 'expo-router';
import { Building2, Package, TrendingUp } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { STUDIO } from '@/components/sheets/money';
import { Avatar, Label, List, ListRow, RowIcon, Segmented } from '@/components/ui/kit';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SignOutButton } from '@/components/sign-out-button';
import { Text } from '@/components/ui/text';
import { UpdateRows } from '@/components/update';
import { BackupRow } from '@/components/sheets/account';
import { ReminderRows } from '@/components/reminder-settings';
import { Font, Space } from '@/constants/theme';
import { bookings, packages, today } from '@/data/sample';
import { useMe, useSession } from '@/data/session';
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
  const { member: me } = useMe();
  const { guest } = useSession();

  const month = collected(bookings, ...monthRange(today));
  const overdue = sum(dues(bookings, today).filter((d) => d.kind === 'overdue'));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader title="Profile" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.me, { backgroundColor: theme.surface }]}>
          <Avatar name={me?.name ?? ''} size={54} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{me?.name ?? ''}</Text>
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
          <ListRow last left={<RowIcon icon={Package} />} title="Packages" right={<Value>{String(packages.length)}</Value>} chevron onPress={() => router.push('/packages')} />
        </List>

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

        {/* An anonymous account can't be signed back into, so no sign-out. */}
        {!guest ? (
          <SignOutButton />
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
  name: { fontFamily: Font.medium, fontSize: 18, lineHeight: 23, letterSpacing: -0.4 },
});
