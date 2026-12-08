import { Bell, CalendarDays, Clock4, IndianRupee, MessageCircle, Package, Search, SlidersHorizontal, UserRoundX } from 'lucide-react-native';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AttentionRow } from '@/components/home/attention-row';
import { BookingCard } from '@/components/home/booking-card';
import { MonthOverview } from '@/components/home/month-overview';
import { NextShootCard } from '@/components/home/next-shoot-card';
import { SummaryChips } from '@/components/home/summary-chips';
import { WeekStrip } from '@/components/home/week-strip';
import { ScheduleCard } from '@/components/home/schedule-card';
import { IconButton, SectionHeader, Surface } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { bookings, memberName, today } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';
import { daysBetween, inr, longDate, monthName, relativeDay, time } from '@/lib/format';

export default function HomeScreen() {
  const theme = useTheme();
  // Design review only: ?v=1|2|3 switches the block under the search bar.
  const { v } = useLocalSearchParams<{ v?: string }>();

  // Today's shoots, in order, across every booking's functions.
  const todays = bookings
    .flatMap((b) => b.functions.map((f) => ({ booking: b, fn: f })))
    .filter(({ fn }) => fn.date === today)
    .sort((a, b) => a.fn.start.localeCompare(b.fn.start));

  const upcoming = bookings
    .filter((b) => b.status === 'booked' || b.status === 'inquiry')
    .sort((a, b) => a.functions[0].date.localeCompare(b.functions[0].date));

  const now = new Date();
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // The month at a glance. Shoots are counted per function: a three-day
  // wedding is three shoots on the calendar.
  const month = today.slice(0, 7);
  const allFns = bookings.filter((b) => b.status !== 'cancelled' && b.status !== 'inquiry').flatMap((b) => b.functions);
  const isOver = (f: { date: string; end: string }) => f.date < today || (f.date === today && f.end <= nowHHMM);
  const thisMonth = allFns.filter((f) => f.date.startsWith(month));
  const shootsAhead = thisMonth.filter((f) => !isOver(f)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const shotThisMonth = thisMonth.filter(isOver).length;
  const inEditing = bookings.filter((b) => b.status === 'shot' || b.status === 'editing');
  const dueThisWeek = inEditing.filter((b) => b.deliveryDue && daysBetween(today, b.deliveryDue) < 7).length;
  const deliveredThisMonth = bookings.filter((b) => b.deliveredOn?.startsWith(month));

  // Next shoot (or the one in progress), across every booking.
  const nextFn = bookings
    .filter((b) => b.status === 'booked')
    .flatMap((b) => b.functions.map((f) => ({ b, f })))
    .filter(({ f }) => !isOver(f))
    .sort((x, y) => (x.f.date + x.f.start).localeCompare(y.f.date + y.f.start))[0];
  const nextWhen = (() => {
    if (!nextFn) return '';
    const { f } = nextFn;
    if (f.date === today && f.start <= nowHHMM) return 'Shooting now';
    if (f.date === today) {
      const [h, m] = f.start.split(':').map(Number);
      const mins = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
      return `In ${Math.floor(mins / 60) ? `${Math.floor(mins / 60)}h ` : ''}${mins % 60}m`;
    }
    return relativeDay(f.date, today);
  })();

  // This week, Monday to Sunday.
  const shootsByDay: Record<string, number> = {};
  for (const f of allFns) shootsByDay[f.date] = (shootsByDay[f.date] ?? 0) + 1;
  const t = new Date(`${today}T00:00:00`);
  const mon = new Date(t);
  mon.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const isoD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const weekShoots = allFns.filter((f) => f.date >= isoD(mon) && f.date <= isoD(sun)).length;

  const overduePayment = bookings.find((b) => b.paymentDue && b.paymentDue < today && b.paidPaise < b.pricePaise);
  const nextDelivery = bookings
    .filter((b) => b.deliveryDue && b.status === 'editing')
    .sort((a, b) => a.deliveryDue!.localeCompare(b.deliveryDue!))[0];
  const inquiries = bookings.filter((b) => b.status === 'inquiry');
  const unstaffed = bookings.flatMap((b) => b.functions.map((f) => ({ b, f }))).find(({ f }) => f.crew.length === 0 && f.date >= today);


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

        {v === '1' && nextFn ? (
          <NextShootCard
            when={nextWhen}
            title={nextFn.b.client}
            fn={nextFn.f.name}
            venue={nextFn.f.venue}
            timeLabel={`${time(nextFn.f.start)} – ${time(nextFn.f.end)}`}
            crew={nextFn.f.crew.map(memberName)}
          />
        ) : v === '2' ? (
          <WeekStrip
            today={today}
            selected={today}
            shootsByDay={shootsByDay}
            summary={`${weekShoots} shoots this week`}
          />
        ) : v === '3' ? (
          <SummaryChips
            chips={[
              { value: weekShoots, label: 'shoots this week', dark: true },
              { value: inEditing.length, label: 'to deliver' },
              { value: inquiries.length, label: inquiries.length === 1 ? 'inquiry' : 'inquiries' },
              { value: deliveredThisMonth.length, label: 'delivered' },
            ]}
          />
        ) : (
          <MonthOverview
            month={monthName(today)}
            stats={[
              { value: shootsAhead.length, label: 'Upcoming', hint: shootsAhead[0] ? `Next ${relativeDay(shootsAhead[0].date, today).toLowerCase()}` : 'None left' },
              { value: inEditing.length, label: 'In editing', hint: `${dueThisWeek} due this week` },
              { value: deliveredThisMonth.length, label: 'Delivered', hint: `${shotThisMonth} shoots done` },
            ]}
          />
        )}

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
