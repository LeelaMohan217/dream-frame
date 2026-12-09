import { useRouter } from 'expo-router';
import { CalendarDays, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DatePicker } from '@/components/sheets/date-picker';
import { grouped, toPaise } from '@/components/sheets/money';
import { Chip, Label, List, ListRow, Segmented } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Space, Type } from '@/constants/theme';
import { bookings, team, today, type Booking, type Fn } from '@/data/sample';
import { addBooking } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';
import { newId } from '@/lib/id';
import { addDays, allShoots, isAway } from '@/lib/schedule';

const TYPES = ['Wedding', 'Pre-wedding', 'Maternity', 'Birthday', 'Corporate', 'Other'];
const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const shortDate = (iso: string) => parse(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

type Draft = { key: string; name: string; date: string };

/**
 * A new booking starts as an inquiry: a name, a phone and a date are enough.
 * Choosing "Booked" saves it and goes straight to confirming the package and
 * advance, so a booked job always has its payment plan.
 */
export default function NewBookingScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [stage, setStage] = useState<'inquiry' | 'booked'>('inquiry');
  const [client, setClient] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [type, setType] = useState('Wedding');
  const [quote, setQuote] = useState('');
  const [notes, setNotes] = useState('');
  const [fns, setFns] = useState<Draft[]>([{ key: 'f0', name: 'Wedding', date: today }]);

  const shoots = allShoots(bookings);
  // Which function's date the calendar is open for.
  const [picking, setPicking] = useState<number | null>(null);
  const booked = new Set(shoots.filter((s) => !s.tentative).map((s) => s.fn.date));
  /** Who else is shooting that day, and who on the team is still free. */
  const clash = (date: string) => {
    const taken = shoots.filter((s) => !s.tentative && s.fn.date === date);
    if (!taken.length) return undefined;
    const busy = new Set(taken.flatMap((s) => s.fn.crew));
    const free = team.filter((m) => m.role !== 'editor' && !busy.has(m.id) && !isAway(m, date)).map((m) => m.name.split(' ')[0]);
    return `Clashes with ${taken[0].booking.client}${free.length ? ` · ${free.join(', ')} free` : ' · no one free'}`;
  };

  const valid = client.trim() && fns.length && fns.every((f) => f.name.trim());
  const close = () => (router.canGoBack() ? router.back() : router.replace('/bookings'));

  const save = () => {
    if (!valid) return;
    const id = newId();
    const functions: Fn[] = fns
      .map((f) => ({ id: newId(), name: f.name.trim(), date: f.date, start: '18:00', end: '22:00', venue: 'TBD', crew: [] }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const b: Booking = {
      id,
      client: client.trim(),
      type,
      city: city.trim() || 'Bengaluru',
      status: 'inquiry',
      functions,
      pricePaise: toPaise(quote),
      paidPaise: 0,
      clientContact: phone.trim() ? { name: client.trim().split(/[ &]/)[0], role: 'Client', phone: phone.trim() } : undefined,
      notes: notes.trim() || undefined,
    };
    addBooking(b);
    router.replace({ pathname: '/booking/[id]', params: stage === 'booked' ? { id, confirm: '1' } : { id } });
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.top}>
        <Pressable onPress={close} hitSlop={10} style={{ width: 70 }}>
          <Text tone="textSecondary">Cancel</Text>
        </Pressable>
        <Text variant="headline" style={{ flex: 1, textAlign: 'center' }}>
          New booking
        </Text>
        <Pressable onPress={save} disabled={!valid} hitSlop={10} style={{ width: 70, alignItems: 'flex-end' }}>
          <Text variant="headline" tone={valid ? 'text' : 'textTertiary'}>
            Save
          </Text>
        </Pressable>
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Segmented
            full
            value={stage}
            onChange={setStage}
            options={[
              { value: 'inquiry', label: 'Inquiry' },
              { value: 'booked', label: 'Booked' },
            ]}
          />

          <List style={{ marginTop: Space.md }}>
            <Row label="Client" value={client} onChange={setClient} placeholder="Ananya & Dev" autoFocus />
            <Row label="Phone" value={phone} onChange={setPhone} placeholder="+91" keyboardType="phone-pad" />
            <Row label="City" value={city} onChange={setCity} placeholder="Bengaluru" last />
          </List>

          <View style={[styles.chips, { marginTop: Space.md }]}>
            {TYPES.map((t) => (
              <Chip key={t} label={t} on={type === t} onPress={() => setType(t)} />
            ))}
          </View>

          <Label>Functions</Label>
          <List>
            {fns.map((f, i) => {
              const c = clash(f.date);
              return (
                <View key={f.key} style={[styles.fn, { borderBottomColor: theme.border }]}>
                  <View style={styles.dateStep}>
                    <Pressable hitSlop={6} onPress={() => { tapped(); setFns((xs) => xs.map((x, j) => (j === i ? { ...x, date: addDays(x.date, -1) } : x))); }}>
                      <Text tone="textTertiary">‹</Text>
                    </Pressable>
                    <Text variant="headline" style={{ fontSize: 12.5, width: 46, textAlign: 'center' }}>
                      {shortDate(f.date)}
                    </Text>
                    <Pressable hitSlop={6} onPress={() => { tapped(); setFns((xs) => xs.map((x, j) => (j === i ? { ...x, date: addDays(x.date, 1) } : x))); }}>
                      <Text tone="textTertiary">›</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Pick the date on a calendar"
                      hitSlop={6}
                      onPress={() => { tapped(); setPicking(i); }}
                      style={styles.calBtn}>
                      <CalendarDays size={16} strokeWidth={1.7} color={theme.text} />
                    </Pressable>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <TextInput
                      value={f.name}
                      onChangeText={(name) => setFns((xs) => xs.map((x, j) => (j === i ? { ...x, name } : x)))}
                      placeholder="Function"
                      placeholderTextColor={theme.textTertiary}
                      style={[Type.headline, { fontSize: 14, color: theme.text, padding: 0, outlineStyle: 'none' } as object]}
                    />
                    {c ? (
                      <Text variant="caption" tone="alert">
                        {c}
                      </Text>
                    ) : (
                      <Text variant="caption" tone="textTertiary">
                        Time and venue can wait
                      </Text>
                    )}
                  </View>
                  {fns.length > 1 ? (
                    <Pressable hitSlop={8} onPress={() => setFns((xs) => xs.filter((_, j) => j !== i))}>
                      <X size={15} strokeWidth={1.7} color={theme.textTertiary} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
            <Pressable
              style={styles.add}
              onPress={() => {
                tapped();
                setFns((xs) => [...xs, { key: `f${Date.now()}`, name: '', date: addDays(xs[xs.length - 1].date, 1) }]);
              }}>
              <Plus size={15} strokeWidth={1.8} color={theme.textSecondary} />
              <Text tone="textSecondary">Add a function</Text>
            </Pressable>
          </List>

          <List style={{ marginTop: Space.md }}>
            <Row label="Quote (₹)" value={grouped(quote)} onChange={(t) => setQuote(t.replace(/[^\d.]/g, ''))} placeholder="3,80,000" keyboardType="number-pad" />
            <Row label="Notes" value={notes} onChange={setNotes} placeholder="Found us on Instagram" last />
          </List>
          <Text variant="caption" tone="textTertiary" style={{ margin: 6 }}>
            {stage === 'inquiry'
              ? 'Price, milestones and crew can wait until it’s booked. The dates show as tentative on the calendar.'
              : 'After saving you’ll pick a package and record the advance.'}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
      <DatePicker
        visible={picking !== null}
        title="Pick the date"
        value={picking !== null ? fns[picking]?.date ?? today : today}
        busy={(d) => booked.has(d)}
        onClose={() => setPicking(null)}
        onPick={(date) => {
          const i = picking;
          setPicking(null);
          if (i !== null) setFns((xs) => xs.map((x, j) => (j === i ? { ...x, date } : x)));
        }}
      />
    </SafeAreaView>
  );
}

function Row({
  label,
  value,
  onChange,
  placeholder,
  last,
  keyboardType,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  last?: boolean;
  keyboardType?: 'phone-pad' | 'number-pad';
  autoFocus?: boolean;
}) {
  const theme = useTheme();
  return (
    <ListRow
      last={last}
      title={<Text tone="textSecondary">{label}</Text>}
      right={
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={theme.textTertiary}
          keyboardType={keyboardType}
          autoFocus={autoFocus}
          style={[Type.headline, { fontSize: 14, color: theme.text, textAlign: 'right', minWidth: 160, padding: 0, outlineStyle: 'none' } as object]}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.xl, paddingTop: Space.md, paddingBottom: Space.md },
  content: { paddingHorizontal: Space.xl, paddingBottom: 80 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fn: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  dateStep: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  calBtn: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', marginLeft: 2 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
});
