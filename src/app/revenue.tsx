import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DueRow } from '@/components/money/due-row';
import { ReminderSheet } from '@/components/sheets/money';
import { Label, List, ListRow, Segmented } from '@/components/ui/kit';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { bookings, collectedByMonth, crewPayments, today, type Booking } from '@/data/sample';
import { useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { inr, inrShort, monthName } from '@/lib/format';
import { tapped } from '@/lib/haptics';
import { collected, dues, fyLabel, monthRange, outgoings, sum } from '@/lib/ledger';

type Period = 'month' | 'quarter' | 'fy';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Money in, not invoices. Owner only: opened from Profile → Studio → Revenue. */
export default function RevenueScreen() {
  useStudio();
  const theme = useTheme();
  const router = useRouter();
  const [period, setPeriod] = useState<Period>('month');
  const [remind, setRemind] = useState<Booking | null>(null);

  const [from, to] = monthRange(today);
  const now = collected(bookings, from, to);
  const owed = dues(bookings, today);
  const overdue = owed.filter((d) => d.kind === 'overdue');
  const thisMonth = owed.filter((d) => d.kind === 'upcoming' && d.milestone.due! <= to);
  const expected = sum(thisMonth);
  const month = Number(today.slice(5, 7)) - 1;

  // Past months from the ledger history, then this month, live.
  const series = [
    ...collectedByMonth.map((c) => ({ m: MONTHS.indexOf(c.month), paise: c.paise, expected: 0 })),
    { m: month, paise: now.paise, expected },
  ].slice(-6);
  const quarterOf = (m: number) => Math.floor((m + 9) % 12 / 3); // Apr–Jun is Q1
  const fyMonth = (m: number) => (m + 9) % 12; // April = 0
  const inPeriod = series.filter((s) => (period === 'month' ? s.m === month : period === 'quarter' ? quarterOf(s.m) === quarterOf(month) : fyMonth(s.m) <= fyMonth(month)));
  const total = inPeriod.reduce((t, s) => t + s.paise, 0);
  const avg = series.slice(0, -1).reduce((t, s) => t + s.paise, 0) / Math.max(1, series.length - 1);
  const top = Math.max(...series.map((s) => s.paise + s.expected), 1);

  // What went out over the same period: booking expenses and team pay.
  const year = Number(today.slice(0, 4));
  const startMonth = period === 'month' ? month : period === 'quarter' ? month - (fyMonth(month) % 3) : 3;
  const startYear = period === 'fy' && month < 3 ? year - 1 : year;
  const periodFrom = `${startYear}-${String(startMonth + 1).padStart(2, '0')}-01`;
  const out = outgoings(bookings, crewPayments, periodFrom, to);
  const net = total - out.spent - out.team;

  const heroLabel = period === 'month' ? `Collected in ${monthName(today)}` : period === 'quarter' ? 'Collected this quarter' : `Collected in FY ${fyLabel(today)}`;
  const newBookings = bookings.filter((b) => (b.milestones ?? [])[0]?.paidOn?.slice(0, 7) === today.slice(0, 7)).reduce((t, b) => t + b.pricePaise, 0);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader title="Revenue" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Segmented<Period>
          full
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'month', label: 'Month' },
            { value: 'quarter', label: 'Quarter' },
            { value: 'fy', label: `FY ${fyLabel(today)}` },
          ]}
          style={{ marginBottom: Space.lg }}
        />
        <Text variant="caption" tone="textSecondary">
          {heroLabel}
        </Text>
        <Text style={styles.hero}>{inr(total)}</Text>
        <Text variant="caption" tone="textSecondary">
          {period === 'month'
            ? `From ${now.count} payment${now.count === 1 ? '' : 's'}${expected ? ` · ${inr(expected)} more expected` : ''}`
            : `Across ${inPeriod.length} month${inPeriod.length === 1 ? '' : 's'} on record`}
        </Text>

        <List style={{ marginTop: Space.lg }}>
          <ListRow title={<Text tone="textSecondary">Spent on bookings</Text>} right={<Text variant="headline" style={{ fontSize: 14 }}>{out.spent ? `− ${inr(out.spent)}` : inr(0)}</Text>} />
          <ListRow title={<Text tone="textSecondary">Paid to the team</Text>} right={<Text variant="headline" style={{ fontSize: 14 }}>{out.team ? `− ${inr(out.team)}` : inr(0)}</Text>} />
          <ListRow
            last
            title="What you kept"
            right={
              <Text variant="headline" tone={net < 0 ? 'alert' : 'text'} style={{ fontSize: 16 }}>
                {net < 0 ? `− ${inr(-net)}` : inr(net)}
              </Text>
            }
          />
        </List>

        <View style={styles.stats}>
          <Tile label="New bookings" value={inrShort(newBookings)} />
          <Tile label="Still due" value={inrShort(sum(owed))} onPress={() => router.push('/due')} />
          <Tile label="Overdue" value={inrShort(sum(overdue))} alert={overdue.length > 0} onPress={() => router.push('/due')} />
        </View>

        <View style={[styles.chart, { backgroundColor: theme.surface }]}>
          <View style={styles.chartHead}>
            <Text variant="caption" tone="textSecondary">
              Collected per month
            </Text>
            <Text variant="caption" tone="textSecondary">
              Avg {inrShort(avg)}
            </Text>
          </View>
          <View style={[styles.plot, { borderBottomColor: theme.border }]}>
            <View style={[styles.avg, { bottom: `${(avg / top) * 82}%`, borderColor: theme.border }]} />
            {series.map((s) => {
              const current = s.m === month;
              const lit = inPeriod.includes(s);
              return (
                <View key={s.m} style={styles.col}>
                  <Text style={[styles.val, { color: lit ? theme.text : theme.textTertiary }]}>{s.paise ? inrShort(s.paise) : ''}</Text>
                  {s.expected ? <View style={[styles.proj, { height: `${(s.expected / top) * 82}%`, borderColor: theme.textTertiary }]} /> : null}
                  <View style={[styles.bar, { height: `${Math.max(1, (s.paise / top) * 82)}%`, backgroundColor: lit || current ? theme.ink : theme.track }]} />
                </View>
              );
            })}
          </View>
          <View style={styles.xl}>
            {series.map((s) => (
              <Text key={s.m} variant="micro" style={{ flex: 1, textAlign: 'center', color: s.m === month ? theme.text : theme.textTertiary }}>
                {MONTHS[s.m]}
              </Text>
            ))}
          </View>
          <View style={styles.key}>
            <View style={styles.keyItem}>
              <View style={[styles.sw, { backgroundColor: theme.ink }]} />
              <Text variant="micro" tone="textSecondary" style={{ fontFamily: Font.regular }}>
                Collected
              </Text>
            </View>
            <View style={styles.keyItem}>
              <View style={[styles.sw, { borderWidth: 1.5, borderStyle: 'dashed', borderColor: theme.textTertiary }]} />
              <Text variant="micro" tone="textSecondary" style={{ fontFamily: Font.regular }}>
                Expected
              </Text>
            </View>
          </View>
        </View>

        <Label right={inr(sum(overdue) + expected)}>{`Still to come in ${monthName(today)}`}</Label>
        <List>
          {[...overdue, ...thisMonth].length ? (
            [...overdue, ...thisMonth].map((d, i, all) => <DueRow key={d.booking.id + d.milestone.id} due={d} last={i === all.length - 1} onRemind={() => setRemind(d.booking)} />)
          ) : (
            <ListRow last title={<Text tone="textSecondary">Nothing else due this month</Text>} />
          )}
        </List>
        <Pressable onPress={() => router.push('/due')} style={{ alignSelf: 'center', padding: Space.md }}>
          <Text variant="caption" tone="textSecondary">
            Every balance →
          </Text>
        </Pressable>
      </ScrollView>
      {remind ? <ReminderSheet key={remind.id} booking={remind} visible onClose={() => setRemind(null)} /> : null}
    </SafeAreaView>
  );
}

function Tile({ label, value, alert, onPress }: { label: string; value: string; alert?: boolean; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={() => {
        tapped();
        onPress?.();
      }}
      style={[styles.tile, { backgroundColor: theme.surface }]}>
      <Text variant="micro" tone="textSecondary" style={{ fontFamily: Font.regular }}>
        {label}
      </Text>
      <Text style={[styles.tileVal, { color: alert ? theme.alert : theme.text }]}>{value}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingBottom: 80 },
  hero: { fontFamily: Font.medium, fontSize: 38, letterSpacing: -1.4, lineHeight: 44 },
  stats: { flexDirection: 'row', gap: 8, marginVertical: 14 },
  tile: { flex: 1, borderRadius: 16, paddingVertical: 11, paddingHorizontal: 12 },
  tileVal: { fontFamily: Font.medium, fontSize: 16, letterSpacing: -0.3, marginTop: 3 },
  chart: { borderRadius: 20, paddingTop: 14, paddingHorizontal: 14, paddingBottom: 10 },
  chartHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  plot: { height: 130, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderBottomWidth: 1 },
  avg: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed' },
  col: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  val: { fontFamily: Font.medium, fontSize: 10.5, marginBottom: 4 },
  bar: { width: 26, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  proj: { width: 26, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderWidth: 1.5, borderBottomWidth: 0, borderStyle: 'dashed', marginBottom: 2 },
  xl: { flexDirection: 'row', gap: 2, marginTop: 6 },
  key: { flexDirection: 'row', gap: 14, marginTop: 10 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sw: { width: 10, height: 10, borderRadius: 3 },
});
