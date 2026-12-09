import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DueRow } from '@/components/money/due-row';
import { ReminderSheet } from '@/components/sheets/money';
import { InkCard, Label, List } from '@/components/ui/kit';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { addDays } from '@/lib/schedule';
import { bookings, today, type Booking } from '@/data/sample';
import { useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { inr } from '@/lib/format';
import { dues, sum, type Due } from '@/lib/ledger';

/** Every balance, soonest first. Owner only. */
export default function DueScreen() {
  useStudio();
  const theme = useTheme();
  const [remind, setRemind] = useState<Booking | null>(null);

  const all = dues(bookings, today);
  const overdue = all.filter((d) => d.kind === 'overdue');
  const upcoming = all.filter((d) => d.kind === 'upcoming');
  const delivery = all.filter((d) => d.kind === 'delivery');
  const soon = upcoming.filter((d) => d.milestone.due! <= addDays(today, 30));
  const count = new Set(all.map((d) => d.booking.id)).size;

  const group = (title: string, list: Due[]) =>
    list.length ? (
      <>
        <Label right={inr(sum(list))}>{title}</Label>
        <List>
          {list.map((d, i) => (
            <DueRow key={d.booking.id + d.milestone.id} due={d} last={i === list.length - 1} onRemind={() => setRemind(d.booking)} />
          ))}
        </List>
      </>
    ) : null;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader title="Still due" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <InkCard style={{ borderRadius: 22 }}>
          <Text variant="caption" style={{ color: theme.onInk, opacity: 0.6 }}>
            Pending across {count} booking{count === 1 ? '' : 's'}
          </Text>
          <Text style={[styles.total, { color: theme.onInk }]}>{inr(sum(all))}</Text>
          <View style={[styles.row3, { borderTopColor: 'rgba(127,127,127,0.35)' }]}>
            <Cell k="Overdue" v={inr(sum(overdue))} />
            <Cell k="Next 30 days" v={inr(sum(soon))} />
            <Cell k="On delivery" v={inr(sum(delivery))} />
          </View>
        </InkCard>
        {group('Overdue', overdue)}
        {group('Upcoming', upcoming)}
        {group('On delivery', delivery)}
        {all.length === 0 ? (
          <Text tone="textSecondary" style={{ textAlign: 'center', marginTop: Space.xl }}>
            Nobody owes you anything. Nice.
          </Text>
        ) : null}
      </ScrollView>
      {remind ? <ReminderSheet key={remind.id} booking={remind} visible onClose={() => setRemind(null)} /> : null}
    </SafeAreaView>
  );
}

function Cell({ k, v }: { k: string; v: string }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text variant="micro" style={{ color: theme.onInk, opacity: 0.55, fontFamily: Font.regular }}>
        {k}
      </Text>
      <Text style={{ color: theme.onInk, fontFamily: Font.medium, fontSize: 14, marginTop: 2 }}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingBottom: 80 },
  total: { fontFamily: Font.medium, fontSize: 32, lineHeight: 38, letterSpacing: -1.1, marginTop: 2 },
  row3: { flexDirection: 'row', marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
