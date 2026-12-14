import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Clock4, MapPin } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarStack, IconButton } from '@/components/ui/primitives';
import { Button, Divider, Flag, Label, LiveTag, Segmented, Tag } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { memberName, today, type Booking } from '@/data/sample';
import { useMe } from '@/data/session';
import { useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { inr, time } from '@/lib/format';
import { tapped } from '@/lib/haptics';
import { addMonths, allShoots, clashes, freeGaps, minutes, monthGrid, sameMonth, shootsOn, weekOf, type Shoot } from '@/lib/schedule';

type Mode = 'week' | 'month';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const dayNum = (iso: string) => String(parse(iso).getDate());
const monthShort = (iso: string) => parse(iso).toLocaleDateString('en-IN', { month: 'short' });
const weekdayLetter = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 3);
const monthYear = (iso: string) => parse(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const dayTitle = (iso: string) =>
  iso === today ? 'Today' : parse(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
const hours = (mins: number) => (mins % 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins / 60} hours`);

/** Payments and deliveries that fall due on a day, as small chips. */
function dueOn(bookings: Booking[], iso: string) {
  const out: { id: string; text: string; amount?: string; late: boolean }[] = [];
  for (const b of bookings) {
    for (const m of b.milestones ?? []) if (m.due === iso && !m.paidOn) out.push({ id: `${b.id}-${m.id}`, text: `${b.client} · ${m.label.toLowerCase()}`, amount: inr(m.amountPaise), late: iso < today });
    for (const d of b.deliverables ?? []) if (d.due === iso && d.step !== 'delivered') out.push({ id: `${b.id}-${d.id}`, text: `${b.client} · ${d.title.toLowerCase()} due`, late: iso < today });
  }
  return out;
}

export default function CalendarScreen() {
  useStudio();
  const { owner, visible } = useMe();
  const theme = useTheme();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('week');
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today);

  const shoots = allShoots(visible);
  const clashList = clashes(shoots);
  const dayShoots = shootsOn(shoots, selected);
  const week = weekOf(selected);
  const due = dueOn(visible, selected);

  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const select = (iso: string) => {
    tapped();
    setSelected(iso);
    if (!sameMonth(iso, month)) setMonth(iso);
  };

  const dots = (iso: string) => {
    const xs = shootsOn(shoots, iso);
    return { booked: Math.min(3, xs.filter((s) => !s.tentative).length), tentative: Math.min(3, xs.filter((s) => s.tentative).length) };
  };

  // Later this week: the days after the selected one, shoots only.
  const later = week.filter((d) => d > selected).flatMap((d) => shootsOn(shoots, d));
  const afterWeek = shoots.filter((s) => s.fn.date > week[week.length - 1]).sort((a, b) => (a.fn.date + a.fn.start).localeCompare(b.fn.date + b.fn.start)).slice(0, 3);

  const open = (s: Shoot) => router.push(s.tentative ? `/booking/${s.booking.id}` : `/shoot/${s.fn.id}`);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" tone="textSecondary">
              {monthYear(mode === 'month' ? month : selected)}
            </Text>
            <Text variant="largeTitle">Calendar</Text>
          </View>
          <Segmented
            value={mode}
            onChange={(m) => {
              setMode(m);
              setMonth(selected);
            }}
            options={[
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
            ]}
          />
        </View>

        {mode === 'week' ? (
          <View style={styles.week}>
            {week.map((d) => {
              const on = d === selected;
              const past = d < today;
              const { booked, tentative } = dots(d);
              return (
                <Pressable key={d} onPress={() => select(d)} style={[styles.day, on && { backgroundColor: theme.raised }]}>
                  <Text variant="caption" tone={on ? 'text' : 'textSecondary'} style={{ fontSize: 12 }}>
                    {weekdayLetter(d)}
                  </Text>
                  <Text style={{ fontFamily: on ? Font.semibold : Font.medium, fontSize: 17, color: past && !on ? theme.textTertiary : theme.text }}>{dayNum(d)}</Text>
                  <Dots booked={booked} tentative={tentative} faded={past} />
                </Pressable>
              );
            })}
          </View>
        ) : (
          <MonthGrid month={month} selected={selected} onSelect={select} dots={dots} onMonth={(n) => setMonth(addMonths(month, n))} />
        )}

        {/* Money and deliveries that fall due that day. */}
        {due.length ? (
          <View style={styles.dueRow}>
            {due.map((x) => (
              <View key={x.id} style={[styles.dueChip, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                {x.late ? <View style={[styles.lateDot, { backgroundColor: theme.alert }]} /> : null}
                <Text style={{ fontFamily: Font.medium, fontSize: 12 }}>{x.text}</Text>
                {x.amount ? (
                  <Text variant="caption" tone="textSecondary" style={{ fontSize: 12 }}>
                    {x.amount}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        <Label right={dayShoots.length ? `${dayShoots.length} shoot${dayShoots.length > 1 ? 's' : ''}` : undefined}>{dayTitle(selected)}</Label>

        {dayShoots.length ? (
          <DayTimeline
            day={selected}
            shoots={dayShoots}
            nowMins={selected === today ? nowMins : undefined}
            clashOf={(s) => clashList.find((c) => c.a === s || c.b === s)}
            onOpen={open}
          />
        ) : (
          <FreeDay day={selected} onBook={owner ? () => router.push('/booking/new') : undefined} />
        )}

        {mode === 'week' && later.length ? (
          <>
            <Label>Later this week</Label>
            <View>
              {later.map((s, i) => (
                <Fragment key={s.fn.id}>
                {i > 0 ? <Divider /> : null}
                <Pressable onPress={() => open(s)} style={({ pressed }) => [styles.laterRow, { backgroundColor: pressed ? theme.surface : 'transparent' }]}>
                  <View style={{ width: 52 }}>
                    <Text variant="headline" style={{ fontSize: 14 }}>
                      {weekdayLetter(s.fn.date)} {dayNum(s.fn.date)}
                    </Text>
                    <Text variant="caption" tone="textTertiary" style={{ fontSize: 11.5 }}>
                      {time(s.fn.start)}
                    </Text>
                  </View>
                  <View style={{ width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: theme.border }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="headline" numberOfLines={1}>
                      {s.booking.client} <Text tone="textTertiary">· {s.fn.name}</Text>
                    </Text>
                    {s.fn.crew.length ? (
                      <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                        {s.fn.venue}
                      </Text>
                    ) : s.tentative ? (
                      <Text variant="caption" tone="textSecondary">
                        Inquiry · not confirmed
                      </Text>
                    ) : (
                      <Flag text="No crew assigned" tone="warning" />
                    )}
                  </View>
                  {s.fn.crew.length ? <AvatarStack names={s.fn.crew.map(memberName)} size={22} /> : null}
                </Pressable>
                </Fragment>
              ))}
            </View>
          </>
        ) : null}

        {/* Past this week: the next few shoots, so a quiet week never looks like an empty diary. Tapping one jumps to its week. */}
        {mode === 'week' && afterWeek.length ? (
          <>
            <Label>Coming up</Label>
            <View>
              {afterWeek.map((s, i) => (
                <Fragment key={s.fn.id}>
                {i > 0 ? <Divider /> : null}
                <Pressable onPress={() => select(s.fn.date)} style={({ pressed }) => [styles.laterRow, { backgroundColor: pressed ? theme.surface : 'transparent' }]}>
                  <View style={{ width: 52 }}>
                    <Text variant="headline" style={{ fontSize: 14 }}>
                      {dayNum(s.fn.date)} {monthShort(s.fn.date)}
                    </Text>
                    <Text variant="caption" tone="textTertiary" style={{ fontSize: 11.5 }}>
                      {weekdayLetter(s.fn.date)}
                    </Text>
                  </View>
                  <View style={{ width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: theme.border }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="headline" numberOfLines={1}>
                      {s.booking.client} <Text tone="textTertiary">· {s.fn.name}</Text>
                    </Text>
                    <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                      {s.tentative ? 'Inquiry · not confirmed' : `${time(s.fn.start)} · ${s.fn.venue}`}
                    </Text>
                  </View>
                </Pressable>
                </Fragment>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Dots({ booked, tentative, faded, inverse }: { booked: number; tentative: number; faded?: boolean; inverse?: boolean }) {
  const theme = useTheme();
  const on = inverse ? theme.onInk : faded ? theme.textTertiary : theme.ink;
  return (
    <View style={{ flexDirection: 'row', gap: 3, height: 5 }}>
      {Array.from({ length: booked }, (_, i) => (
        <View key={`b${i}`} style={[styles.dot, { backgroundColor: on }]} />
      ))}
      {Array.from({ length: tentative }, (_, i) => (
        <View key={`t${i}`} style={[styles.dot, { backgroundColor: inverse ? theme.onInk : theme.textTertiary, opacity: inverse ? 0.5 : 1 }]} />
      ))}
    </View>
  );
}

function MonthGrid({
  month,
  selected,
  onSelect,
  dots,
  onMonth,
}: {
  month: string;
  selected: string;
  onSelect: (iso: string) => void;
  dots: (iso: string) => { booked: number; tentative: number };
  onMonth: (n: number) => void;
}) {
  const theme = useTheme();
  const cells = monthGrid(month);
  return (
    <View style={{ marginBottom: Space.sm }}>
      <View style={styles.monthNav}>
        <IconButton icon={ChevronLeft} label="Previous month" onPress={() => onMonth(-1)} />
        <Text variant="headline">{monthYear(month)}</Text>
        <IconButton icon={ChevronRight} label="Next month" onPress={() => onMonth(1)} />
      </View>
      <View style={styles.grid}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text key={`h${i}`} variant="caption" tone="textTertiary" style={styles.gridHead}>
            {d}
          </Text>
        ))}
        {cells.map((d) => {
          const inMonth = sameMonth(d, month);
          const on = d === selected;
          const isToday = d === today;
          const { booked, tentative } = dots(d);
          return (
            <Pressable
              key={d}
              onPress={() => onSelect(d)}
              style={[styles.cell, on && { backgroundColor: theme.ink }, isToday && !on && { borderWidth: 1, borderColor: theme.ink }]}>
              <Text style={{ fontFamily: Font.medium, fontSize: 15, color: on ? theme.onInk : !inMonth || d < today ? theme.textTertiary : theme.text }}>{dayNum(d)}</Text>
              {inMonth ? <Dots booked={booked} tentative={tentative} faded={d < today} inverse={on} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DayTimeline({
  day,
  shoots,
  nowMins,
  clashOf,
  onOpen,
}: {
  day: string;
  shoots: Shoot[];
  nowMins?: number;
  clashOf: (s: Shoot) => { member: string; a: Shoot; b: Shoot } | undefined;
  onOpen: (s: Shoot) => void;
}) {
  const theme = useTheme();
  const gaps = freeGaps(shoots);
  // Cards, free gaps and the now line, in time order.
  type Item = { at: number; kind: 'shoot'; s: Shoot } | { at: number; kind: 'gap'; mins: number } | { at: number; kind: 'now' };
  const items: Item[] = [
    ...shoots.map((s) => ({ at: minutes(s.fn.start), kind: 'shoot' as const, s })),
    ...gaps.map((g) => ({ at: minutes(g.start), kind: 'gap' as const, mins: g.mins })),
    ...(nowMins !== undefined ? [{ at: nowMins, kind: 'now' as const }] : []),
  ].sort((a, b) => a.at - b.at || (a.kind === 'now' ? 1 : -1));

  return (
    <View>
      {items.map((it, i) => {
        if (it.kind === 'now') {
          return (
            <View key="now" style={styles.nowRow}>
              <View style={[styles.nowDot, { backgroundColor: theme.alert }]} />
              <View style={{ flex: 1, height: 1.5, backgroundColor: theme.alert }} />
            </View>
          );
        }
        if (it.kind === 'gap') {
          return (
            <View key={`gap${i}`} style={styles.gap}>
              <View style={[styles.dash, { borderColor: theme.track }]} />
              <Text variant="caption" tone="textTertiary" style={{ fontSize: 11.5 }}>
                Free · {hours(it.mins)}
              </Text>
              <View style={[styles.dash, { borderColor: theme.track }]} />
            </View>
          );
        }
        const { s } = it;
        const done = day < today || (day === today && nowMins !== undefined && minutes(s.fn.end) <= nowMins);
        const live = day === today && nowMins !== undefined && minutes(s.fn.start) <= nowMins && nowMins < minutes(s.fn.end);
        const clash = clashOf(s);
        return (
          <View key={s.fn.id} style={styles.tlRow}>
            <Text variant="caption" tone="textTertiary" style={styles.hour}>
              {time(s.fn.start).replace(':00', '')}
            </Text>
            <Pressable
              onPress={() => onOpen(s)}
              style={({ pressed }) => [
                styles.card,
                // No card: the bar on the left carries it. A soft grey highlight while pressed.
                { backgroundColor: pressed && !s.tentative ? theme.surface : 'transparent', opacity: done ? 0.55 : 1 },
                s.tentative && { borderWidth: 1, borderStyle: 'dashed', borderColor: theme.textTertiary },
              ]}>
              <View style={[styles.cardBar, { backgroundColor: done || s.tentative ? theme.textTertiary : theme.ink }]} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.cardTop}>
                  <Text variant="headline" numberOfLines={1} style={{ flex: 1 }}>
                    {s.booking.client} <Text tone="textTertiary">· {s.fn.name}</Text>
                  </Text>
                  {live ? <LiveTag /> : s.tentative ? <Tag label="Inquiry" dashed /> : done ? <Tag label="Done" tone="success" /> : null}
                </View>
                <View style={styles.meta}>
                  <Clock4 size={12} strokeWidth={1.6} color={theme.textSecondary} />
                  <Text variant="caption" tone="textSecondary">
                    {time(s.fn.start)} – {time(s.fn.end)}
                  </Text>
                  <MapPin size={12} strokeWidth={1.6} color={theme.textSecondary} style={{ marginLeft: 6 }} />
                  <Text variant="caption" tone="textSecondary" numberOfLines={1} style={{ flex: 1 }}>
                    {s.fn.venue}
                  </Text>
                </View>
                {s.fn.crew.length ? (
                  <AvatarStack names={s.fn.crew.map(memberName)} size={22} />
                ) : s.tentative ? null : (
                  <Flag text="No crew assigned" tone="warning" />
                )}
                {clash ? <Flag text={`${memberName(clash.member).split(' ')[0]} is double-booked with ${(clash.a === s ? clash.b : clash.a).booking.client}`} /> : null}
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

function FreeDay({ day, onBook }: { day: string; onBook?: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.free, { borderColor: theme.textTertiary }]}>
      <Text variant="title">{day < today ? 'Nothing was booked' : 'Free all day'}</Text>
      <Text variant="caption" tone="textSecondary" style={{ textAlign: 'center' }}>
        {day < today ? 'No shoots on this day.' : onBook ? 'No shoots and no one away. Good for a new booking.' : 'You’re not on any shoot this day.'}
      </Text>
      {day >= today && onBook ? <Button title="New booking" size="sm" onPress={onBook} style={{ marginTop: Space.sm }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.xxl },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: Space.lg },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Space.xs },
  day: { flex: 1, alignItems: 'center', gap: 4, paddingTop: 8, paddingBottom: 7, borderRadius: Radius.md },
  dot: { width: 5, height: 5, borderRadius: 3 },
  dueRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Space.sm },
  dueChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 11, borderRadius: Radius.pill, borderWidth: StyleSheet.hairlineWidth },
  lateDot: { width: 6, height: 6, borderRadius: 3 },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  gridHead: { width: `${100 / 7}%`, textAlign: 'center', paddingBottom: 6, fontSize: 11.5 },
  cell: { width: `${100 / 7}%`, height: 46, alignItems: 'center', paddingTop: 6, gap: 4, borderRadius: 14 },
  tlRow: { flexDirection: 'row', gap: 10 },
  hour: { width: 40, textAlign: 'right', fontSize: 11.5, paddingTop: 2 },
  card: { flex: 1, borderRadius: Radius.md, padding: Space.md, flexDirection: 'row', gap: Space.md, marginBottom: Space.sm },
  cardBar: { width: 2.5, borderRadius: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  gap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 50, marginTop: 2, marginBottom: 10 },
  dash: { flex: 1, borderTopWidth: 1, borderStyle: 'dashed' },
  nowRow: { flexDirection: 'row', alignItems: 'center', marginLeft: 44, marginBottom: Space.sm },
  nowDot: { width: 8, height: 8, borderRadius: 4 },
  // A plain row on the page; the grey shows only while pressed, a little wider than the row.
  laterRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, borderRadius: 14, paddingVertical: Space.md, paddingHorizontal: Space.sm, marginHorizontal: -Space.sm },
  free: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: Radius.lg, padding: Space.xl, alignItems: 'center', gap: 4 },
});
