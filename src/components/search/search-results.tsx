import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Clock4, MapPin } from 'lucide-react-native';
import { useSyncExternalStore } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar, DateBlock, Label, List, ListRow, RowIcon } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { today } from '@/data/sample';
import { useMe } from '@/data/session';
import { useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { time } from '@/lib/format';
import { allShoots } from '@/lib/schedule';

// Recent searches live on this device only, newest first. A search counts
// once you open one of its results.
const KEY = 'dreamframe.recentSearches';
const MAX = 5;
let recent: string[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const save = () => void AsyncStorage.setItem(KEY, JSON.stringify(recent)).catch(() => {});

void AsyncStorage.getItem(KEY)
  .then((raw) => {
    const saved: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(saved) && !recent.length) {
      recent = saved.filter((s): s is string => typeof s === 'string').slice(0, MAX);
      emit();
    }
  })
  .catch(() => {});

function remember(q: string) {
  const term = q.trim();
  if (!term) return;
  recent = [term, ...recent.filter((r) => r.toLowerCase() !== term.toLowerCase())].slice(0, MAX);
  emit();
  save();
}

function clearRecent() {
  recent = [];
  emit();
  save();
}

function useRecent() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => recent,
    () => recent,
  );
}

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const status = {
  inquiry: 'inquiry',
  booked: 'booked',
  shot: 'shot',
  editing: 'in editing',
  delivered: 'delivered',
  cancelled: 'cancelled',
} as const;

/** Clients, venues, shoots and phone numbers, grouped by what they are. Empty query shows recent searches. */
export function SearchResults({ q, setQ }: { q: string; setQ: (q: string) => void }) {
  useStudio();
  const { visible: bookings, owner } = useMe();
  const theme = useTheme();
  const router = useRouter();
  const recents = useRecent();
  const needle = q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, '');
  const has = (s?: string) => !!s && s.toLowerCase().includes(needle);

  const open = (href: string) => {
    remember(q);
    router.push(href as never);
  };

  if (!needle) {
    if (!recents.length) {
      return (
        <Text tone="textTertiary" style={{ textAlign: 'center', marginTop: Space.xl }}>
          Search by client, venue or phone number.
        </Text>
      );
    }
    return (
      <>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          <Label>Recent</Label>
          <Pressable accessibilityRole="button" onPress={clearRecent} hitSlop={8}>
            <Text variant="caption" tone="textSecondary" style={{ fontFamily: Font.medium }}>
              Clear
            </Text>
          </Pressable>
        </View>
        <List>
          {recents.map((r, i) => (
            <ListRow
              key={r}
              last={i === recents.length - 1}
              left={<Clock4 size={15} strokeWidth={1.7} color={theme.textTertiary} />}
              title={r}
              onPress={() => setQ(r)}
            />
          ))}
        </List>
      </>
    );
  }

  const shoots = allShoots(bookings).filter((s) => has(s.booking.client) || has(s.fn.name) || has(s.fn.venue));
  shoots.sort((a, b) => Number(a.fn.date < today) - Number(b.fn.date < today) || a.fn.date.localeCompare(b.fn.date));

  const venueMap = new Map<string, { address?: string; total: number; past: number }>();
  for (const s of allShoots(bookings)) {
    if (!has(s.fn.venue)) continue;
    const v = venueMap.get(s.fn.venue) ?? {
      address: s.fn.address,
      total: 0,
      past: 0,
    };
    v.total += 1;
    if (s.fn.date < today) v.past += 1;
    venueMap.set(s.fn.venue, v);
  }
  const venues = [...venueMap];

  const clients = bookings.filter(
    (b) => has(b.client) || has(b.clientContact?.name) || (digits.length >= 3 && (b.clientContact?.phone ?? '').replace(/\D/g, '').includes(digits)),
  );

  if (!shoots.length && !venues.length && !clients.length) {
    return (
      <Text tone="textSecondary" style={{ textAlign: 'center', marginTop: Space.xl }}>
        Nothing matches “{q.trim()}”.
      </Text>
    );
  }

  return (
    <>
      {shoots.length ? (
        <>
          <Label right={String(shoots.length)}>Shoots</Label>
          <List>
            {shoots.slice(0, 8).map((s, i, all) => (
              <ListRow
                key={s.fn.id}
                last={i === all.length - 1}
                dim={s.fn.date < today}
                left={
                  <DateBlock
                    top={String(parse(s.fn.date).getDate())}
                    bottom={parse(s.fn.date).toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase()}
                    plain
                  />
                }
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
    </>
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
