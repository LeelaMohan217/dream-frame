import { Bell, CalendarDays, Clock4, IndianRupee, MessageCircle, Package, Search, SlidersHorizontal, UserRoundX } from 'lucide-react-native';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AttentionRow } from '@/components/home/attention-row';
import { BookingCard } from '@/components/home/booking-card';
import { EarningsCard } from '@/components/home/earnings-card';
import { ScheduleCard } from '@/components/home/schedule-card';
import { IconButton, SectionHeader, Surface } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { bookings, memberName, today, weeklyCollectionsPaise } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';
import { daysBetween, inr, longDate, monthName, relativeDay, time } from '@/lib/format';

export default function HomeScreen() {
  const theme = useTheme();

  // Today's shoots, in order, across every booking's functions.
  const todays = bookings
    .flatMap((b) => b.functions.map((f) => ({ booking: b, fn: f })))
    .filter(({ fn }) => fn.date === today)
    .sort((a, b) => a.fn.start.localeCompare(b.fn.start));

  const upcoming = bookings
    .filter((b) => b.status === 'booked' || b.status === 'inquiry')
    .sort((a, b) => a.functions[0].date.localeCompare(b.functions[0].date));

  const booked = bookings.filter((b) => b.status !== 'inquiry' && b.status !== 'cancelled');
  const bookedPaise = booked.reduce((s, b) => s + b.pricePaise, 0);
  const collectedPaise = booked.reduce((s, b) => s + b.paidPaise, 0);

  const overduePayment = bookings.find((b) => b.paymentDue && b.paymentDue < today && b.paidPaise < b.pricePaise);
  const nextDelivery = bookings
    .filter((b) => b.deliveryDue && b.status === 'editing')
    .sort((a, b) => a.deliveryDue!.localeCompare(b.deliveryDue!))[0];
  const inquiries = bookings.filter((b) => b.status === 'inquiry');
  const unstaffed = bookings.flatMap((b) => b.functions.map((f) => ({ b, f }))).find(({ f }) => f.crew.length === 0 && f.date >= today);

  const now = new Date();
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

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

        <EarningsCard
          month={monthName(today)}
          collectedPaise={collectedPaise}
          bookedPaise={bookedPaise}
          weekly={weeklyCollectionsPaise}
          changePct={12.4}
        />

        {/* Today */}
        <SectionHeader title="Today" action="See all" />
        <View style={{ gap: Space.sm }}>
          {todays.length ? (
            todays.map(({ booking, fn }) => {
              const done = fn.end <= nowHHMM;
              const live = !done && fn.start <= nowHHMM;
              return (
                <ScheduleCard
                  key={fn.id}
                  title={booking.client}
                  subtitle={fn.name}
                  state={done ? 'Done' : live ? 'Shooting now' : 'Upcoming'}
                  venue={fn.venue}
                  crew={fn.crew.map(memberName)}
                  timeLabel={`${time(fn.start)} – ${time(fn.end)}`}
                  done={done}
                />
              );
            })
          ) : (
            <Surface>
              <Text tone="textSecondary">No shoots today.</Text>
            </Surface>
          )}
        </View>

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
              title={`${unstaffed.b.client} ${unstaffed.f.name.toLowerCase()}`}
              detail="No crew assigned"
              meta={relativeDay(unstaffed.f.date, today)}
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
