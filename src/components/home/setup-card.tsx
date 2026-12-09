import { useRouter } from 'expo-router';
import { Check as CheckIcon, Upload } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { InviteSheet } from '@/components/sheets/invite';
import { Label, List, ListRow, RowIcon } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font } from '@/constants/theme';
import { bookings, joinRequests, packages, team } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

/**
 * A new studio's first steps. Each ticks off by itself as it gets done, and
 * the whole card goes away once they all are.
 */
export function SetupCard() {
  const theme = useTheme();
  const router = useRouter();
  const [inviting, setInviting] = useState(false);

  const steps = [
    { title: 'Create your studio', done: true },
    { title: 'Add your packages', detail: 'Prices and payment splits fill in for you', done: packages.length > 0, go: () => router.push('/packages') },
    { title: 'Invite your team', detail: 'Share a code on WhatsApp', done: team.length > 1 || joinRequests.length > 0, go: () => setInviting(true) },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length && bookings.length) return null;

  return (
    <>
      {done < steps.length ? (
        <>
          <Label right={`${done} of ${steps.length}`}>Get set up</Label>
          <List>
            {steps.map((s, i) => (
              <ListRow
                key={s.title}
                last={i === steps.length - 1}
                left={
                  <View style={[styles.n, s.done ? { backgroundColor: theme.ink, borderColor: theme.ink } : { borderColor: theme.textTertiary }]}>
                    {s.done ? <CheckIcon size={12} strokeWidth={2.6} color={theme.onInk} /> : <Text style={[styles.nText, { color: theme.textSecondary }]}>{i + 1}</Text>}
                  </View>
                }
                title={s.title}
                strike={s.done}
                subtitle={s.done ? undefined : s.detail}
                chevron={!s.done}
                onPress={s.done ? undefined : s.go}
              />
            ))}
          </List>
        </>
      ) : null}
      {bookings.length === 0 ? (
        <>
          <Label>Already have bookings?</Label>
          <List>
            <ListRow last left={<RowIcon icon={Upload} />} title="Add them one by one" subtitle="Upcoming shoots first; past ones only if money is still due" chevron onPress={() => router.push('/booking/new')} />
          </List>
        </>
      ) : null}
      <InviteSheet visible={inviting} onClose={() => setInviting(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  n: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  nText: { fontFamily: Font.medium, fontSize: 12 },
});
