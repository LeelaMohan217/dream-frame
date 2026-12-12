import { useRouter } from 'expo-router';
import { HardDrive } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CrewHeader } from '@/components/home/crew-header';
import { AvatarStack } from '@/components/ui/primitives';
import { Bar, Button, DateBlock, InkCard, Label, List, ListRow, RowIcon, Stat } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { memberName, today, type Booking, type Fn, type Member } from '@/data/sample';
import { markBackedUp } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { shootCountdown, time } from '@/lib/format';
import { addDays, allShoots, isAway, weekOf } from '@/lib/schedule';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const dd = (iso: string) => String(parse(iso).getDate());
const wk = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase();
const ticked = (f: Fn) => (f.shots ?? []).filter((s) => s.doneBy).length;

/**
 * A shooter's Home: only the shoots they're on. The black card opens the call
 * sheet; there's no money, no bookings list and no + button.
 */
export function ShooterHome({ me, visible }: { me: Member; visible: Booking[] }) {
  const theme = useTheme();
  const router = useRouter();
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const shoots = allShoots(visible).filter((s) => !s.tentative);
  const next = shoots.find((s) => !s.fn.wrap && (s.fn.date > today || (s.fn.date === today && s.fn.end > nowHHMM)));
  const countdown = next ? shootCountdown(next.fn.date, next.fn.start, next.fn.end, today, nowMins) : null;
  const backups = shoots.filter((s) => s.fn.wrap && !s.fn.wrap.backedUp);

  // This week, day by day: shoots, and days away run together.
  const week = weekOf(today);
  const rows: { key: string; date: string; el: 'shoot' | 'away'; s?: (typeof shoots)[number]; days?: number; reason?: string }[] = [];
  for (const d of week) {
    for (const s of shoots.filter((x) => x.fn.date === d)) rows.push({ key: s.fn.id, date: d, el: 'shoot', s });
    if (isAway(me, d) && !isAway(me, addDays(d, -1))) {
      const a = me.away.find((x) => x.from <= d && d <= x.to)!;
      let n = 1;
      while (isAway(me, addDays(d, n))) n++;
      rows.push({ key: `away${d}`, date: d, el: 'away', days: n, reason: a.reason });
    }
  }

  const month = shoots.filter((s) => s.fn.date.slice(0, 7) === today.slice(0, 7));
  const toGo = month.filter((s) => s.fn.date >= today && !s.fn.wrap).length;
  const lists = shoots.flatMap((s) => s.fn.shots ?? []);
  const pct = lists.length ? Math.round((lists.filter((s) => s.doneBy).length / lists.length) * 100) : 0;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <CrewHeader me={me} />

        {next && countdown ? (
          <InkCard style={{ borderRadius: 26 }}>
            <View style={styles.cardTop}>
              <View style={[styles.when, { backgroundColor: 'rgba(127,127,127,0.28)' }]}>
                {countdown.live ? <View style={[styles.liveDot, { backgroundColor: theme.alert }]} /> : null}
                <Text variant="micro" style={{ color: theme.onInk }}>
                  {countdown.live ? 'Shooting now' : countdown.label}
                </Text>
              </View>
              <Text variant="caption" style={{ color: theme.onInk, opacity: 0.6 }}>
                {time(next.fn.start)} – {time(next.fn.end)}
              </Text>
            </View>
            <Text style={[styles.client, { color: theme.onInk }]}>{next.booking.client}</Text>
            <Text variant="caption" style={{ color: theme.onInk, opacity: 0.65 }}>
              {next.fn.name} · {next.fn.venue}
              {next.fn.jobs?.[me.id] ? ` · ${next.fn.jobs[me.id].replace(/^Photo · |^Video · /, '')}` : ''}
            </Text>
            {next.fn.shots?.length ? (
              <View style={{ marginTop: 16, gap: 6 }}>
                <View style={styles.cardTop}>
                  <Text variant="micro" style={{ color: theme.onInk, opacity: 0.6, fontFamily: Font.regular }}>
                    Shot list
                  </Text>
                  <Text variant="micro" style={{ color: theme.onInk }}>
                    {ticked(next.fn)} of {next.fn.shots.length}
                  </Text>
                </View>
                <Bar value={ticked(next.fn) / next.fn.shots.length} inverse />
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
              <Button
                title="Shot list"
                variant="outline"
                fg={theme.onInk}
                style={{ flex: 1, height: 44, backgroundColor: 'transparent', borderColor: 'rgba(127,127,127,0.5)' }}
                onPress={() => router.push({ pathname: '/booking/[id]', params: { id: next.booking.id } })}
              />
              <Button title="Call sheet" fg={theme.ink} style={{ flex: 1, height: 44, backgroundColor: theme.onInk }} onPress={() => router.push(`/shoot/${next.fn.id}`)} />
            </View>
          </InkCard>
        ) : (
          <View style={[styles.empty, { borderColor: theme.textTertiary }]}>
            <Text variant="title">No shoots coming up</Text>
            <Text variant="caption" tone="textSecondary" style={{ textAlign: 'center' }}>
              When you’re added to a shoot, its call sheet shows here.
            </Text>
          </View>
        )}

        {backups.length ? (
          <>
            <Label>To do</Label>
            <List>
              {backups.map((s, i) => (
                <ListRow
                  key={s.fn.id}
                  last={i === backups.length - 1}
                  left={<RowIcon icon={HardDrive} />}
                  title={`Back up the ${s.fn.name} cards`}
                  subtitle="Not ticked · don’t format yet"
                  subtitleTone="alert"
                  right={<Button title="Done" size="sm" onPress={() => markBackedUp(s.fn.id)} />}
                />
              ))}
            </List>
          </>
        ) : null}

        <Label right="this week">Your shoots</Label>
        <List>
          {rows.length ? (
            rows.map((r, i) =>
              r.el === 'away' ? (
                <ListRow
                  key={r.key}
                  last={i === rows.length - 1}
                  dim
                  left={<DateBlock top={dd(r.date)} bottom={wk(r.date)} dashed />}
                  title={`Away · ${r.days} day${r.days === 1 ? '' : 's'}`}
                  subtitle={r.reason}
                />
              ) : (
                <ListRow
                  key={r.key}
                  last={i === rows.length - 1}
                  dim={!!r.s!.fn.wrap}
                  left={<DateBlock top={dd(r.date)} bottom={wk(r.date)} dark={r.date === today && !r.s!.fn.wrap} />}
                  title={`${r.s!.booking.client} · ${r.s!.fn.name}`}
                  subtitle={r.s!.fn.wrap ? `Shot · ${r.s!.fn.wrap.cards} cards` : `Crew call ${time(r.s!.fn.callTime ?? r.s!.fn.start)} · ${r.s!.fn.venue}`}
                  right={r.s!.fn.wrap ? undefined : <AvatarStack names={r.s!.fn.crew.map(memberName)} size={22} />}
                  onPress={() => router.push(`/shoot/${r.s!.fn.id}`)}
                />
              ),
            )
          ) : (
            <ListRow last title={<Text tone="textSecondary">Nothing this week</Text>} />
          )}
        </List>

        <Label>This month</Label>
        <View style={{ flexDirection: 'row', gap: Space.sm }}>
          <Stat label="Shoots" value={`${month.length} · ${toGo} to go`} />
          <Stat label="Shot lists" value={`${pct}% complete`} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.xxl },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  when: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 24, borderRadius: 12 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  client: { fontFamily: Font.medium, fontSize: 24, lineHeight: 30, letterSpacing: -0.7, marginTop: 14 },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 22, padding: 22, alignItems: 'center', gap: 6 },
});
