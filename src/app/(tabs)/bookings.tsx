import { useRouter } from 'expo-router';
import { Search } from 'lucide-react-native';
import { Fragment, useState } from 'react';

import { DeliverSheet } from '@/components/sheets/booking';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarStack } from '@/components/ui/primitives';
import { Bar, Button, DateBlock, Divider, Flag, Label, Steps, Tag } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { bookings, memberName, today, type Booking, type Deliverable, type DeliverableStep } from '@/data/sample';
import { useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { daysBetween, inrShort, relativeDay } from '@/lib/format';
import { tapped } from '@/lib/haptics';

type Filter = 'all' | 'inquiry' | 'booked' | 'editing' | 'delivered';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const dd = (iso: string) => String(parse(iso).getDate());
const mon = (iso: string) => parse(iso).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase();
const wk = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase();

const inEditing = (b: Booking) => b.status === 'shot' || b.status === 'editing';
const STEPS = ['Shot', 'Editing', 'Review', 'Delivered'];
const STEP_AT: Record<DeliverableStep, number> = { not_started: 0, editing: 1, review: 2, delivered: 3 };

/** The next thing that happens on a booking: its next function, else its delivery. */
const nextDate = (b: Booking) => b.functions.find((f) => f.date >= today)?.date ?? b.deliveryDue ?? b.functions[0].date;

/** Problems worth a red line on the row. */
function problem(b: Booking): string | undefined {
  const balance = b.pricePaise - b.paidPaise;
  if (b.paymentDue && b.paymentDue < today && balance > 0) return `${inrShort(balance)} overdue ${daysBetween(b.paymentDue, today)} days`;
  if (b.status === 'booked' && b.functions.some((f) => f.date >= today && f.crew.length === 0)) return 'No crew assigned';
  return undefined;
}

export default function BookingsScreen() {
  useStudio();
  const theme = useTheme();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const matches = (b: Booking) =>
    !q || [b.client, b.type, b.city, ...b.functions.flatMap((f) => [f.name, f.venue])].some((s) => s.toLowerCase().includes(q));
  const live = bookings.filter((b) => b.status !== 'cancelled' && matches(b));

  const counts: Record<Filter, number> = {
    all: live.length,
    inquiry: live.filter((b) => b.status === 'inquiry').length,
    booked: live.filter((b) => b.status === 'booked').length,
    editing: live.filter(inEditing).length,
    delivered: live.filter((b) => b.status === 'delivered').length,
  };

  const byNext = (a: Booking, b: Booking) => nextDate(a).localeCompare(nextDate(b));
  const comingUp = live.filter((b) => b.status === 'booked' || b.status === 'inquiry').sort(byNext);
  const editing = live.filter(inEditing).sort((a, b) => (a.deliveryDue ?? '').localeCompare(b.deliveryDue ?? ''));
  const delivered = live.filter((b) => b.status === 'delivered').sort((a, b) => (b.deliveredOn ?? '').localeCompare(a.deliveredOn ?? ''));

  const open = (b: Booking) => router.push(`/booking/${b.id}`);
  const active = bookings.filter((b) => b.status === 'booked' || inEditing(b)).length;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text variant="caption" tone="textSecondary">
          {bookings.length} bookings · {active} active
        </Text>
        <Text variant="largeTitle" style={{ marginBottom: Space.lg }}>
          Bookings
        </Text>

        <View style={[styles.search, { backgroundColor: theme.surface }]}>
          <Search size={16} strokeWidth={1.6} color={theme.textTertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Client, venue or city"
            placeholderTextColor={theme.textTertiary}
            style={[Type.body, styles.searchInput, { color: theme.text }]}
          />
        </View>

        <GHScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.pills}>
          {(
            [
              ['all', 'All'],
              ['inquiry', 'Inquiries'],
              ['booked', 'Booked'],
              ['editing', 'Editing'],
              ['delivered', 'Delivered'],
            ] as const
          ).map(([value, label]) => {
            const on = filter === value;
            return (
              <Pressable
                key={value}
                onPress={() => {
                  tapped();
                  setFilter(value);
                }}
                style={[styles.pill, on ? { backgroundColor: theme.ink } : { backgroundColor: theme.surface }]}>
                <Text style={{ fontFamily: Font.medium, fontSize: 12.5, color: on ? theme.onInk : theme.text }}>{label}</Text>
                <Text style={{ fontFamily: Font.medium, fontSize: 12.5, color: on ? theme.onInk : theme.textTertiary, opacity: on ? 0.55 : 1 }}>{counts[value]}</Text>
              </Pressable>
            );
          })}
        </GHScrollView>

        {filter === 'editing' ? (
          <EditingPipeline list={editing} onOpen={open} />
        ) : (
          <>
            {(filter === 'all' || filter === 'booked' || filter === 'inquiry') && (
              <Group
                title={filter === 'inquiry' ? 'Inquiries' : 'Coming up'}
                list={comingUp.filter((b) => filter === 'all' || b.status === filter)}
                onOpen={open}
              />
            )}
            {filter === 'all' && <Group title="In editing" list={editing} onOpen={open} />}
            {(filter === 'all' || filter === 'delivered') && <Group title="Delivered" list={delivered} onOpen={open} />}
          </>
        )}

        {live.length === 0 ? (
          <Text tone="textSecondary" style={{ textAlign: 'center', marginTop: Space.xxl }}>
            No bookings match “{query}”.
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Group({ title, list, onOpen }: { title: string; list: Booking[]; onOpen: (b: Booking) => void }) {
  if (!list.length) return null;
  return (
    <>
      <Label>{title}</Label>
      {/* Plain rows on the page, hairlines between them. */}
      <View>
        {list.map((b, i) => (
          <Fragment key={b.id}>
            {i > 0 ? <Divider /> : null}
            <BookingRow b={b} onPress={() => onOpen(b)} />
          </Fragment>
        ))}
      </View>
    </>
  );
}

function BookingRow({ b, onPress }: { b: Booking; onPress: () => void }) {
  const theme = useTheme();
  const inquiry = b.status === 'inquiry';
  const delivered = b.status === 'delivered';
  const date = delivered ? b.deliveredOn ?? b.functions[0].date : nextDate(b);
  const due = inEditing(b);
  const flag = problem(b);
  const fnCount = b.functions.length;
  const sub = due
    ? [b.deliverable, b.deliverables?.[0]?.editor && memberName(b.deliverables[0].editor).split(' ')[0]].filter(Boolean).join(' · ')
    : delivered
      ? `Delivered ${relativeDay(date, today).toLowerCase()}`
      : [b.type, fnCount > 1 ? `${fnCount} functions` : b.functions[0].venue === 'TBD' ? 'venue TBD' : b.functions[0].venue].join(' · ');

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surface : 'transparent', opacity: delivered ? 0.6 : 1 }]}>
      <DateBlock top={dd(date)} bottom={due ? 'DUE' : date === today ? mon(date) : daysBetween(today, date) < 7 && date > today ? wk(date) : mon(date)} dark={date === today && !due} dashed={inquiry} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text variant="headline" numberOfLines={1}>
          {b.client}
        </Text>
        {flag ? (
          <Flag text={flag} tone={flag === 'No crew assigned' ? 'warning' : 'alert'} />
        ) : (
          <Text variant="caption" tone="textSecondary" numberOfLines={1}>
            {sub}
          </Text>
        )}
      </View>
      {inquiry ? (
        <View style={{ alignItems: 'flex-end', gap: 5 }}>
          <Tag label="Inquiry" dashed />
          <Text variant="caption" tone="textTertiary">
            {inrShort(b.pricePaise)} quoted
          </Text>
        </View>
      ) : delivered ? null : (
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Text style={{ fontFamily: Font.medium, fontSize: 13 }}>
            {inrShort(b.paidPaise)} <Text style={{ fontFamily: Font.regular, color: theme.textTertiary }}>/ {inrShort(b.pricePaise).replace('₹', '')}</Text>
          </Text>
          <Bar value={b.paidPaise / b.pricePaise} style={{ width: 56, height: 3 }} />
        </View>
      )}
    </Pressable>
  );
}

/** The Editing filter: one card per deliverable, with where it is. */
function EditingPipeline({ list, onOpen }: { list: Booking[]; onOpen: (b: Booking) => void }) {
  const theme = useTheme();
  const [delivering, setDelivering] = useState<{ b: Booking; d: Deliverable }>();
  // Functions shot but not yet handed to an editor wait at the end.
  const waiting = bookings.flatMap((b) =>
    b.functions.filter((f) => f.wrap && !f.wrap.editor).map((f) => ({ b, f }))
  );
  const cards = list.flatMap((b) => (b.deliverables ?? []).filter((d) => d.step !== 'delivered').map((d) => ({ b, d })));
  cards.sort((x, y) => x.d.due.localeCompare(y.d.due));

  return (
    <>
      <Label>Due first</Label>
      <View>
        {cards.map(({ b, d }, i) => {
          const late = d.due <= today;
          const at = STEP_AT[d.step];
          return (
            <Fragment key={`${b.id}${d.id}`}>
            {i > 0 ? <Divider /> : null}
            <Pressable onPress={() => onOpen(b)} style={({ pressed }) => [styles.edCard, { backgroundColor: pressed ? theme.surface : 'transparent' }]}>
              <View style={styles.edTop}>
                <View style={{ flex: 1 }}>
                  <Text variant="headline">{b.client}</Text>
                  <Text variant="caption" tone="textSecondary">
                    {d.title} · {d.detail}
                  </Text>
                </View>
                {late ? <Flag text={d.due === today ? 'Due today' : 'Late'} /> : <Text variant="caption" tone="textSecondary">Due {relativeDay(d.due, today)}</Text>}
              </View>
              <Steps steps={STEPS} at={at} />
              <View style={styles.edFoot}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {d.editor ? <AvatarStack names={[memberName(d.editor)]} size={22} /> : null}
                  <Text variant="caption" tone="textSecondary">
                    {d.step === 'review' ? `${memberName(d.editor ?? '').split(' ')[0]} sent it for review` : d.progress ? `${d.progress.done} of ${d.progress.total} done` : 'Not started'}
                  </Text>
                </View>
                <Button title={d.step === 'review' ? 'Mark delivered' : d.editor ? 'Open' : 'Assign editor'} size="sm" variant={d.step === 'review' ? 'ink' : 'outline'} onPress={() => (d.step === 'review' ? setDelivering({ b, d }) : onOpen(b))} />
              </View>
            </Pressable>
            </Fragment>
          );
        })}
      </View>

      {waiting.length ? (
        <>
          <Label right="shot, no editor">Waiting to start</Label>
          <View>
            {waiting.map(({ b, f }, i) => (
              <Fragment key={f.id}>
              {i > 0 ? <Divider /> : null}
              <Pressable onPress={() => onOpen(b)} style={({ pressed }) => [styles.edCard, { backgroundColor: pressed ? theme.surface : 'transparent' }]}>
                <View style={styles.edTop}>
                  <View style={{ flex: 1 }}>
                    <Text variant="headline">
                      {b.client} · {f.name}
                    </Text>
                    <Text variant="caption" tone="textSecondary">
                      Shot {relativeDay(f.date, today).toLowerCase()} · {f.wrap?.cards} cards · {f.wrap?.backedUp ? 'backed up' : 'backup pending'}
                    </Text>
                  </View>
                </View>
                <Steps steps={STEPS} at={0} />
                <View style={styles.edFoot}>
                  <Text variant="caption" tone="textSecondary">
                    No editor yet
                  </Text>
                  <Button title="Assign editor" size="sm" variant="outline" onPress={() => onOpen(b)} />
                </View>
              </Pressable>
              </Fragment>
            ))}
          </View>
        </>
      ) : null}
      {delivering ? <DeliverSheet booking={delivering.b} deliverable={delivering.d} visible onClose={() => setDelivering(undefined)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.xxl },
  search: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, height: 44, borderRadius: Radius.pill, paddingHorizontal: Space.lg, marginBottom: Space.md },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, outlineStyle: 'none' } as object,
  bleed: { marginHorizontal: -Space.xl, flexGrow: 0 },
  pills: { paddingHorizontal: Space.xl, gap: 6 },
  pill: { flexDirection: 'row', gap: 5, alignItems: 'center', height: 34, paddingHorizontal: 12, borderRadius: Radius.pill },
  // Plain rows: the grey shows only while pressed, a little wider than the row.
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, borderRadius: 14, paddingVertical: Space.md, paddingHorizontal: Space.sm, marginHorizontal: -Space.sm },
  edCard: { borderRadius: 14, paddingVertical: 14, paddingHorizontal: Space.sm, marginHorizontal: -Space.sm },
  edTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.sm },
  edFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Space.md },
});
