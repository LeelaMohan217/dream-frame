import { Bell, CalendarDays, Clock4, IndianRupee, MessageCircle, Package, Search, SlidersHorizontal, UserRoundX } from 'lucide-react-native';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AttentionRow } from '@/components/home/attention-row';
import { BookingCard } from '@/components/home/booking-card';
import { NextShootCard } from '@/components/home/next-shoot-card';
import { NoShootCard } from '@/components/home/no-shoot-card';
import { ScheduleCard } from '@/components/home/schedule-card';
import { IconButton, SectionHeader, Surface } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { bookings, memberName, today } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';
import { daysBetween, inr, longDate, relativeDay, shootCountdown, time } from '@/lib/format';

export default function HomeScreen() {
  const theme = useTheme();

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // Every booked shoot, one per function: a three-day wedding is three shoots.
  const shoots = bookings
    .filter((b) => b.status === 'booked')
    .flatMap((b) => b.functions.map((fn) => ({ booking: b, fn })))
    .sort((x, y) => (x.fn.date + x.fn.start).localeCompare(y.fn.date + y.fn.start));
  const isOver = (f: { date: string; end: string }) => f.date < today || (f.date === today && f.end <= nowHHMM);

  // The card at the top: the shoot in progress, else the next one, however
  // far away. Nothing ahead at all shows the empty card instead.
  const next = shoots.find(({ fn }) => !isOver(fn));
  const countdown = next ? shootCountdown(next.fn.date, next.fn.start, next.fn.end, today, nowMinutes) : null;

  // The rest of today, minus the one already on the card.
  const restOfToday = shoots.filter(({ fn }) => fn.date === today && fn !== next?.fn);

  const upcoming = bookings
    .filter((b) => b.status === 'booked' || b.status === 'inquiry')
    .sort((a, b) => a.functions[0].date.localeCompare(b.functions[0].date));

  const overduePayment = bookings.find((b) => b.paymentDue && b.paymentDue < today && b.paidPaise < b.pricePaise);
  const nextDelivery = bookings
    .filter((b) => b.deliveryDue && b.status === 'editing')
    .sort((a, b) => a.deliveryDue!.localeCompare(b.deliveryDue!))[0];
  const inquiries = bookings.filter((b) => b.status === 'inquiry');
  const unstaffed = shoots.find(({ fn }) => fn.crew.length === 0 && !isOver(fn));

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" tone="textSecondary">
              {longDate(today)}
            </Text>
            <Text variant="largeTitle">Welcome, Asha</Text>
          </View>
          <IconButton icon={Bell} label="Notifications" dot />
          <IconButton icon={CalendarDays} label="Calendar" />
        </View>

        {/* Search */}
        <View style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Search size={16} strokeWidth={1.6} color={theme.textTertiary} />
          <TextInput
            placeholder="Search bookings, clients, venues…"
            placeholderTextColor={theme.textTertiary}
            style={[Type.body, styles.searchInput, { color: theme.text }]}
          />
          <SlidersHorizontal size={16} strokeWidth={1.6} color={theme.textSecondary} />
        </View>

        {next && countdown ? (
          <NextShootCard
            when={countdown.label}
            live={countdown.live}
            title={next.booking.client}
            fn={next.fn.name}
            venue={next.fn.venue}
            timeLabel={`${time(next.fn.start)} – ${time(next.fn.end)}`}
            crew={next.fn.crew.map(memberName)}
          />
        ) : (
          <NoShootCard inquiries={inquiries.length} />
        )}

        {/* The rest of today. Hidden on a day with nothing else on it. */}
        {restOfToday.length ? (
          <>
            <SectionHeader title={next?.fn.date === today ? 'Also today' : 'Earlier today'} />
            <View style={{ gap: Space.sm }}>
              {restOfToday.map(({ booking, fn }) => {
                const done = isOver(fn);
                return (
                  <ScheduleCard
                    key={fn.id}
                    title={booking.client}
                    subtitle={fn.name}
                    state={done ? 'Done' : 'Upcoming'}
                    venue={fn.venue}
                    crew={fn.crew.map(memberName)}
                    timeLabel={`${time(fn.start)} – ${time(fn.end)}`}
                    done={done}
                  />
                );
              })}
            </View>
          </>
        ) : null}

        {/* Upcoming bookings */}
        <SectionHeader title="Upcoming" action="See all" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.strip}>
          {upcoming.map((b) => (
            <BookingCard key={b.id} booking={b} />
          ))}
        </ScrollView>

        {/* Needs attention */}
        <SectionHeader title="Needs attention" />
        <Surface style={{ paddingVertical: Space.xs }}>
          {overduePayment ? (
            <AttentionRow
              icon={IndianRupee}
              title={`${overduePayment.client} balance`}
              detail={inr(overduePayment.pricePaise - overduePayment.paidPaise)}
              meta={`${daysBetween(overduePayment.paymentDue!, today)}d overdue`}
              urgent
            />
          ) : null}
          {nextDelivery ? (
            <AttentionRow
              icon={Package}
              title={`${nextDelivery.client} delivery`}
              detail={nextDelivery.deliverable ?? 'Gallery'}
              meta={`Due ${relativeDay(nextDelivery.deliveryDue!, today).toLowerCase()}`}
              urgent={nextDelivery.deliveryDue! <= today}
            />
          ) : null}
          {unstaffed ? (
            <AttentionRow
              icon={UserRoundX}
              title={`${unstaffed.booking.client} ${unstaffed.fn.name.toLowerCase()}`}
              detail="No crew assigned"
              meta={relativeDay(unstaffed.fn.date, today)}
            />
          ) : null}
          <AttentionRow
            icon={MessageCircle}
            title={`${inquiries.length} new ${inquiries.length === 1 ? 'inquiry' : 'inquiries'}`}
            detail={inquiries.map((b) => b.client).join(', ')}
            meta="Reply"
            last
          />
        </Surface>

        <View style={styles.footerNote}>
          <Clock4 size={12} strokeWidth={1.6} color={theme.textTertiary} />
          <Text variant="micro" tone="textTertiary" style={{ fontFamily: Font.regular }}>
            Sample data
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: 130 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, marginBottom: Space.lg },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    height: 46,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Space.lg,
    marginBottom: Space.md,
  },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, outlineStyle: 'none' } as object,
  bleed: { marginHorizontal: -Space.xl },
  strip: { paddingHorizontal: Space.xl, gap: Space.sm },
  footerNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: Space.xl },
});
