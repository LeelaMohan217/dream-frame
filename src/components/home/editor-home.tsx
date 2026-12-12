import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CrewHeader } from '@/components/home/crew-header';
import { Bar, Button, InkCard, Label, List, ListRow } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { STUDIO, today, type Booking, type Deliverable, type Member } from '@/data/sample';
import { takeEditing } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { daysBetween, relativeDay } from '@/lib/format';
import { addDays, allShoots } from '@/lib/schedule';

const STEP = { not_started: 'Not started', editing: 'Editing', review: 'In review', delivered: 'Delivered' } as const;

export const dueLabel = (iso: string) => {
  const n = daysBetween(today, iso);
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} late`;
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  return `Due ${relativeDay(iso, today)}`;
};

const short = (d: Deliverable) => (d.title === 'Event highlights' ? 'Highlights' : d.title);
const jobHref = (b: Booking, d: Deliverable) => ({ pathname: '/job/[id]' as const, params: { id: d.id, booking: b.id } });

/**
 * An editor's Home is the editing queue: what's due first, their jobs, and shot
 * work nobody has picked up. No money, and shoot details stay out of the way.
 */
export function EditorHome({ me, visible }: { me: Member; visible: Booking[] }) {
  const theme = useTheme();
  const router = useRouter();

  const jobs = visible
    .flatMap((b) => (b.deliverables ?? []).filter((d) => d.editor === me.id && d.step !== 'delivered').map((d) => ({ b, d })))
    .sort((x, y) => x.d.due.localeCompare(y.d.due));
  const first = jobs[0];
  const ready = allShoots(visible).filter((s) => s.fn.wrap && !s.fn.wrap.editor);
  const delivered = visible.filter((b) => b.deliveredOn && b.deliveredOn >= addDays(today, -7));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <CrewHeader me={me} />

        {first ? (
          <InkCard style={{ borderRadius: 26 }}>
            <View style={styles.row}>
              <View style={[styles.pill, { backgroundColor: first.d.due <= today ? theme.alert : 'rgba(127,127,127,0.28)' }]}>
                <Text variant="micro" style={{ color: '#fff' }}>
                  {dueLabel(first.d.due)}
                </Text>
              </View>
              <Text variant="caption" style={{ color: theme.onInk, opacity: 0.6 }}>
                {STEP[first.d.step]}
              </Text>
            </View>
            <Text style={[styles.client, { color: theme.onInk }]}>{first.b.client}</Text>
            <Text variant="caption" style={{ color: theme.onInk, opacity: 0.65 }}>
              {first.d.title} · {first.d.detail}
            </Text>
            {first.d.step === 'review' ? (
              <Text variant="caption" style={{ color: theme.onInk, marginTop: 16 }}>
                Waiting on {STUDIO.owner}’s approval
              </Text>
            ) : first.d.progress ? (
              <View style={{ marginTop: 16, gap: 6 }}>
                <View style={styles.row}>
                  <Text variant="micro" style={{ color: theme.onInk, opacity: 0.6, fontFamily: Font.regular }}>
                    Progress
                  </Text>
                  <Text variant="micro" style={{ color: theme.onInk }}>
                    {first.d.progress.done} of {first.d.progress.total}
                  </Text>
                </View>
                <Bar value={first.d.progress.done / first.d.progress.total} inverse />
              </View>
            ) : null}
            <Button title="Open" fg={theme.ink} style={{ marginTop: 16, height: 44, backgroundColor: theme.onInk }} onPress={() => router.push(jobHref(first.b, first.d))} />
          </InkCard>
        ) : (
          <View style={[styles.empty, { borderColor: theme.textTertiary }]}>
            <Text variant="title">Nothing in editing</Text>
            <Text variant="caption" tone="textSecondary" style={{ textAlign: 'center' }}>
              Pick up a shoot below when it’s ready.
            </Text>
          </View>
        )}

        <Label right={String(jobs.length)}>Your jobs</Label>
        <List>
          {jobs.length ? (
            jobs.map(({ b, d }, i) => (
              <ListRow
                key={b.id + d.id}
                last={i === jobs.length - 1}
                title={`${b.client.replace(/ Labs$/, '')} · ${short(d)}`}
                subtitle={d.step === 'review' ? `In review · ${dueLabel(d.due).toLowerCase()}` : d.progress ? `${d.progress.done} of ${d.progress.total} · ${dueLabel(d.due).toLowerCase()}` : dueLabel(d.due)}
                subtitleTone={d.due < today ? 'alert' : 'textSecondary'}
                chevron
                onPress={() => router.push(jobHref(b, d))}
              />
            ))
          ) : (
            <ListRow last title={<Text tone="textSecondary">No jobs yet</Text>} />
          )}
        </List>

        {ready.length ? (
          <>
            <Label right="shot, no editor">Ready for editing</Label>
            <List>
              {ready.map((s, i) => (
                <ListRow
                  key={s.fn.id}
                  last={i === ready.length - 1}
                  title={`${s.booking.client} · ${s.fn.name}`}
                  subtitle={`Shot ${relativeDay(s.fn.date, today).toLowerCase()} · ${s.fn.wrap!.cards} cards · ${s.fn.wrap!.backedUp ? 'backed up' : 'backup pending'}`}
                  right={<Button title="Take it" size="sm" onPress={() => takeEditing(s.fn.id, me.id)} />}
                />
              ))}
            </List>
          </>
        ) : null}

        {delivered.length ? (
          <>
            <Label right="this week">Delivered</Label>
            <List>
              {delivered.map((b, i) => (
                <ListRow key={b.id} last={i === delivered.length - 1} dim title={`${b.client} · ${b.deliverable ?? 'Gallery'}`} subtitle={relativeDay(b.deliveredOn!, today)} />
              ))}
            </List>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.xxl },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pill: { paddingHorizontal: 10, height: 24, borderRadius: 12, justifyContent: 'center' },
  client: { fontFamily: Font.medium, fontSize: 24, lineHeight: 30, letterSpacing: -0.7, marginTop: 14 },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 22, padding: 22, alignItems: 'center', gap: 6 },
});
