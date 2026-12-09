import { useRouter } from 'expo-router';
import { Bell, Clock4, Search } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ACTION_ICONS } from '@/components/alerts/icons';
import { AttentionRow } from '@/components/home/attention-row';
import { BookingCard } from '@/components/home/booking-card';
import { NextShootCard } from '@/components/home/next-shoot-card';
import { NoShootCard } from '@/components/home/no-shoot-card';
import { ScheduleCard } from '@/components/home/schedule-card';
import { IconButton, SectionHeader, Surface } from '@/components/ui/primitives';
import { Avatar } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { activity, bookings, joinRequests, memberName, today } from '@/data/sample';
import { actionItems } from '@/lib/attention';
import { useStudio } from '@/data/store';
import { useMe } from '@/data/session';
import { EditorHome } from '@/components/home/editor-home';
import { SetupCard } from '@/components/home/setup-card';
import { ShooterHome } from '@/components/home/shooter-home';
import { useTheme } from '@/hooks/use-theme';
import { call, directions } from '@/lib/contact';
import { longDate, shootCountdown, time } from '@/lib/format';

/** Each role gets its own Home: the owner runs the studio, crew see their work. */
export default function HomeScreen() {
  useStudio();
  const { member, role, visible } = useMe();
  if (!member) return null;
  if (role === 'shooter') return <ShooterHome me={member} visible={visible} />;
  if (role === 'editor') return <EditorHome me={member} visible={visible} />;
  return <OwnerHome name={member.name} />;
}

function OwnerHome({ name }: { name: string }) {
  const theme = useTheme();
  const router = useRouter();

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

  const inquiries = bookings.filter((b) => b.status === 'inquiry');
  const attention = actionItems(bookings, joinRequests, today);
  const hasUnread = activity.some((a) => a.unread) || attention.some((a) => a.urgent);

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" tone="textSecondary">
              {longDate(today)}
            </Text>
            <Text variant="largeTitle">Welcome, {name.split(' ')[0]}</Text>
          </View>
          <IconButton icon={Bell} label="Alerts" dot={hasUnread} onPress={() => router.push('/alerts')} />
          <Pressable accessibilityRole="button" accessibilityLabel="Profile" onPress={() => router.push('/profile')}>
            <Avatar name={name} size={40} />
          </Pressable>
        </View>

        {/* Search opens its own screen, with recent searches and grouped results. */}
        <Pressable
          accessibilityRole="search"
          onPress={() => router.push('/search')}
          style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Search size={16} strokeWidth={1.6} color={theme.textTertiary} />
          <Text tone="textTertiary">Search bookings, clients, venues…</Text>
        </Pressable>

        {next && countdown ? (
          <NextShootCard
            when={countdown.label}
            live={countdown.live}
            title={next.booking.client}
            fn={next.fn.name}
            venue={next.fn.venue}
            timeLabel={`${time(next.fn.start)} – ${time(next.fn.end)}`}
            crew={next.fn.crew.map(memberName)}
            onCallSheet={() => router.push(`/shoot/${next.fn.id}`)}
            onCall={next.booking.clientContact ? () => call(next.booking.clientContact!.phone) : undefined}
            onDirections={() => directions(`${next.fn.venue}, ${next.booking.city}`)}
          />
        ) : (
          <NoShootCard inquiries={inquiries.length} onAdd={() => router.push('/booking/new')} />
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
                    onPress={() => router.push(`/shoot/${fn.id}`)}
                  />
                );
              })}
            </View>
          </>
        ) : null}

        <SetupCard />

        {/* Upcoming bookings */}
        {upcoming.length ? <SectionHeader title="Upcoming" action="See all" onAction={() => router.push('/bookings')} /> : null}
        {upcoming.length ? <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.strip}>
          {upcoming.map((b) => (
            <BookingCard key={b.id} booking={b} onPress={() => router.push(`/booking/${b.id}`)} />
          ))}
        </ScrollView> : null}

        {/* Needs attention: the first few of what Alerts lists in full. */}
        {attention.length ? (
          <>
            <SectionHeader title="Needs attention" action="See all" onAction={() => router.push('/alerts')} />
            <Surface style={{ paddingVertical: Space.xs }}>
              {attention.slice(0, 4).map((item, i, xs) => (
                <AttentionRow
                  key={item.id}
                  icon={ACTION_ICONS[item.kind]}
                  title={item.title}
                  detail={item.detail}
                  meta={item.when}
                  urgent={item.urgent}
                  last={i === xs.length - 1}
                  onPress={() => router.push('/alerts')}
                />
              ))}
            </Surface>
          </>
        ) : null}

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
  bleed: { marginHorizontal: -Space.xl },
  strip: { paddingHorizontal: Space.xl, gap: Space.sm },
  footerNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: Space.xl },
});
