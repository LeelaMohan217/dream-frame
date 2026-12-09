import { useRouter } from 'expo-router';
import { Clock4, MapPin, Search as SearchIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, DateBlock, Label, List, ListRow, RowIcon } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space, Type } from '@/constants/theme';
import { today } from '@/data/sample';
import { useMe } from '@/data/session';
import { useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { time } from '@/lib/format';
import { allShoots } from '@/lib/schedule';

// Kept for the session; the real app keeps a few on the device.
const recent = ['Kapoor', 'Coorg', '98860'];

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const status = { inquiry: 'inquiry', booked: 'booked', shot: 'shot', editing: 'in editing', delivered: 'delivered', cancelled: 'cancelled' } as const;

/** Clients, venues, shoots and phone numbers, grouped by what they are. */
export default function SearchScreen() {
  useStudio();
  const { visible: bookings, owner } = useMe();
  const theme = useTheme();
  const router = useRouter();
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, '');
  const has = (s?: string) => !!s && s.toLowerCase().includes(needle);

  const open = (href: string) => {
    if (needle && !recent.some((r) => r.toLowerCase() === needle)) {
      recent.unshift(q.trim());
      recent.length = Math.min(recent.length, 5);
    }
    router.push(href as never);
  };

  const shoots = needle ? allShoots(bookings).filter((s) => has(s.booking.client) || has(s.fn.name) || has(s.fn.venue)) : [];
  shoots.sort((a, b) => Number(a.fn.date < today) - Number(b.fn.date < today) || a.fn.date.localeCompare(b.fn.date));

  const venueMap = new Map<string, { address?: string; total: number; past: number }>();
  if (needle) {
    for (const s of allShoots(bookings)) {
      if (!has(s.fn.venue)) continue;
      const v = venueMap.get(s.fn.venue) ?? { address: s.fn.address, total: 0, past: 0 };
      v.total += 1;
      if (s.fn.date < today) v.past += 1;
      venueMap.set(s.fn.venue, v);
    }
  }
  const venues = [...venueMap];

  const clients = needle
    ? bookings.filter((b) => has(b.client) || has(b.clientContact?.name) || (digits.length >= 3 && (b.clientContact?.phone ?? '').replace(/\D/g, '').includes(digits)))
    : [];

  const nothing = needle && !shoots.length && !venues.length && !clients.length;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.bar}>
        <View style={[styles.input, { backgroundColor: theme.raised, borderColor: theme.ink }]}>
          <SearchIcon size={16} strokeWidth={1.7} color={theme.textSecondary} />
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder="Clients, venues, phone numbers"
            placeholderTextColor={theme.textTertiary}
            returnKeyType="search"
            style={[Type.body, { flex: 1, fontSize: 15, color: theme.text, padding: 0, outlineStyle: 'none' } as object]}
          />
        </View>
        <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={8}>
          <Text style={{ fontFamily: Font.medium }}>Cancel</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!needle ? (
          <>
            <Label>Recent</Label>
            <List>
              {recent.map((r, i) => (
                <ListRow key={r} last={i === recent.length - 1} left={<Clock4 size={15} strokeWidth={1.7} color={theme.textTertiary} />} title={r} onPress={() => setQ(r)} />
              ))}
            </List>
          </>
        ) : null}

        {shoots.length ? (
          <>
            <Label right={String(shoots.length)}>Shoots</Label>
            <List>
              {shoots.slice(0, 8).map((s, i, all) => (
                <ListRow
                  key={s.fn.id}
                  last={i === all.length - 1}
                  dim={s.fn.date < today}
                  left={<DateBlock top={String(parse(s.fn.date).getDate())} bottom={parse(s.fn.date).toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase()} plain />}
                  title={<Hl text={`${s.booking.client} · ${s.fn.name}`} q={needle} />}
                  subtitle={`${s.fn.venue} · ${time(s.fn.start)}`}
                  chevron
                  onPress={() => open(s.tentative ? `/booking/${s.booking.id}` : `/shoot/${s.fn.id}`)}
                />
              ))}
            </List>
          </>
        ) : null}

        {venues.length ? (
          <>
            <Label>Venues</Label>
            <List>
              {venues.map(([name, v], i) => (
                <ListRow
                  key={name}
                  last={i === venues.length - 1}
                  left={<RowIcon icon={MapPin} />}
                  title={<Hl text={name} q={needle} />}
                  subtitle={`${v.address ? `${v.address.split(',')[0]} · ` : ''}${v.total} shoot${v.total === 1 ? '' : 's'}${v.past ? `, ${v.past} past` : ''}`}
                  onPress={() => setQ(name)}
                />
              ))}
            </List>
          </>
        ) : null}

        {clients.length ? (
          <>
            <Label>Clients</Label>
            <List>
              {clients.map((b, i) => (
                <ListRow
                  key={b.id}
                  last={i === clients.length - 1}
                  left={<Avatar name={b.client} size={34} shade={i + 1} />}
                  title={<Hl text={b.client} q={needle} />}
                  subtitle={`${b.type} · ${status[b.status]}${b.clientContact?.phone ? ` · ${b.clientContact.phone}` : ''}`}
                  chevron
                  onPress={() => open(owner ? `/booking/${b.id}` : `/shoot/${b.functions[0].id}`)}
                />
              ))}
            </List>
          </>
        ) : null}

        {nothing ? (
          <Text tone="textSecondary" style={{ textAlign: 'center', marginTop: Space.xl }}>
            Nothing matches “{q.trim()}”.
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** The matched part gets a soft grey mark. */
function Hl({ text, q }: { text: string; q: string }) {
  const theme = useTheme();
  const i = text.toLowerCase().indexOf(q);
  if (!q || i < 0) return <Text variant="headline">{text}</Text>;
  return (
    <Text variant="headline" numberOfLines={1}>
      {text.slice(0, i)}
      <Text variant="headline" style={{ backgroundColor: theme.track }}>
        {text.slice(i, i + q.length)}
      </Text>
      {text.slice(i + q.length)}
    </Text>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.sm },
  input: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 999, borderWidth: 1, paddingHorizontal: 16 },
  content: { paddingHorizontal: Space.xl, paddingBottom: 80 },
});
