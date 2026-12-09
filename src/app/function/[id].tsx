import { useLocalSearchParams, useRouter } from 'expo-router';
import { MapPin, Plus, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CrewSheet } from '@/components/sheets/booking';
import { AvatarStack } from '@/components/ui/primitives';
import { Chip, Label, List, ListRow } from '@/components/ui/kit';
import { ConfirmDelete } from '@/components/ui/confirm';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { booking as findBooking, findFunction, memberName, today, type Fn, type Moment } from '@/data/sample';
import { deleteFunction, saveFunction, useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { time } from '@/lib/format';
import { tapped } from '@/lib/haptics';
import { newId } from '@/lib/id';
import { addDays, minutes } from '@/lib/schedule';

const NAMES = ['Haldi', 'Mehendi', 'Sangeet', 'Wedding', 'Reception'];
const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const longDay = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const hhmm = (m: number) => {
  const x = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
const nudge = (t: string, by: number) => hhmm(minutes(t) + by);

/** Add or edit one function: everything its call sheet shows is typed here once. */
export default function FunctionScreen() {
  const { id, booking: bookingId } = useLocalSearchParams<{ id: string; booking: string }>();
  useStudio();
  const theme = useTheme();
  const router = useRouter();
  const b = findBooking(bookingId);
  const existing = id === 'new' ? undefined : findFunction(id)?.fn;

  const [fn, setFn] = useState<Fn>(
    () =>
      existing ? { ...existing, runOfShow: [...(existing.runOfShow ?? [])], notes: [...(existing.notes ?? [])] } : {
        id: newId(),
        name: '',
        date: b?.functions[b.functions.length - 1]?.date ?? today,
        start: '18:00',
        end: '22:00',
        callTime: '17:00',
        venue: '',
        crew: [],
        runOfShow: [],
        notes: [],
      }
  );
  const [other, setOther] = useState(existing && !NAMES.includes(existing.name));
  const [moment, setMoment] = useState('');
  const [note, setNote] = useState('');
  const [crewing, setCrewing] = useState(false);
  /** The run-of-show moment waiting on "Remove?", by index. */
  const [dropMoment, setDropMoment] = useState<number>();
  const [dropOpen, setDropOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!b) return null;
  const set = (patch: Partial<Fn>) => setFn((f) => ({ ...f, ...patch }));
  const valid = fn.name.trim() && fn.venue.trim() && minutes(fn.end) > minutes(fn.start);
  const close = () => (router.canGoBack() ? router.back() : router.replace(`/booking/${b.id}`));

  const save = () => {
    if (!valid) return;
    saveFunction(b.id, { ...fn, name: fn.name.trim(), venue: fn.venue.trim(), runOfShow: [...(fn.runOfShow ?? [])].sort((x, y) => x.time.localeCompare(y.time)) });
    close();
  };

  const addMoment = () => {
    const title = moment.trim();
    if (!title) return;
    const last = fn.runOfShow?.[fn.runOfShow.length - 1]?.time ?? fn.start;
    set({ runOfShow: [...(fn.runOfShow ?? []), { time: fn.runOfShow?.length ? nudge(last, 60) : fn.start, title }] });
    setMoment('');
  };
  const setMomentTime = (i: number, by: number) =>
    set({ runOfShow: (fn.runOfShow ?? []).map((m, j) => (j === i ? { ...m, time: nudge(m.time, by) } : m)).sort((x, y) => x.time.localeCompare(y.time)) });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.top}>
        <Pressable onPress={close} hitSlop={10} style={{ width: 70 }}>
          <Text tone="textSecondary">Cancel</Text>
        </Pressable>
        <Text variant="headline" style={{ flex: 1, textAlign: 'center' }} numberOfLines={1}>
          {fn.name || 'New function'}
        </Text>
        <Pressable onPress={save} disabled={!valid} hitSlop={10} style={{ width: 70, alignItems: 'flex-end' }}>
          <Text variant="headline" tone={valid ? 'text' : 'textTertiary'}>
            Save
          </Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text variant="caption" tone="textSecondary" style={{ marginBottom: Space.sm, marginLeft: 4 }}>
            {b.client}
          </Text>
          <View style={styles.chips}>
            {NAMES.map((n) => (
              <Chip key={n} label={n} on={!other && fn.name === n} onPress={() => { setOther(false); set({ name: n }); }} />
            ))}
            <Chip label="Other" dashed={!other} on={other} onPress={() => { setOther(true); set({ name: '' }); }} />
          </View>
          {other ? <Field value={fn.name} onChange={(name) => set({ name })} placeholder="Name, e.g. Engagement" style={{ marginTop: Space.sm }} /> : null}

          <List style={{ marginTop: Space.md }}>
            <Stepper label="Date" value={longDay(fn.date)} onMinus={() => set({ date: addDays(fn.date, -1) })} onPlus={() => set({ date: addDays(fn.date, 1) })} />
            <Stepper label="Crew call" value={time(fn.callTime ?? fn.start)} onMinus={() => set({ callTime: nudge(fn.callTime ?? fn.start, -15) })} onPlus={() => set({ callTime: nudge(fn.callTime ?? fn.start, 15) })} />
            <Stepper label="Starts" value={time(fn.start)} onMinus={() => set({ start: nudge(fn.start, -15) })} onPlus={() => set({ start: nudge(fn.start, 15) })} />
            <Stepper
              label="Ends"
              value={time(fn.end)}
              alert={minutes(fn.end) <= minutes(fn.start)}
              last
              onMinus={() => set({ end: nudge(fn.end, -15) })}
              onPlus={() => set({ end: nudge(fn.end, 15) })}
            />
          </List>

          <List style={{ marginTop: Space.sm }}>
            <ListRow left={<MapPin size={16} strokeWidth={1.6} color={theme.textSecondary} />} title={<Inline value={fn.venue} onChange={(venue) => set({ venue })} placeholder="Venue" bold />} />
            <ListRow title={<Inline value={fn.address ?? ''} onChange={(address) => set({ address })} placeholder="Address or hall" />} />
            <ListRow title={<Text tone="textSecondary">Parking</Text>} right={<Inline value={fn.parking ?? ''} onChange={(parking) => set({ parking })} placeholder="Optional" right />} />
            <ListRow last title={<Text tone="textSecondary">Dress code</Text>} right={<Inline value={fn.dress ?? ''} onChange={(dress) => set({ dress })} placeholder="Optional" right />} />
          </List>

          <Label right="sorted by time">Run of show</Label>
          <List>
            {(fn.runOfShow ?? []).map((m: Moment, i) => (
              <View key={`${m.title}${i}`} style={[styles.ros, { borderBottomColor: theme.border }]}>
                <Pressable onPress={() => setMomentTime(i, -15)} hitSlop={6}>
                  <Text tone="textTertiary">−</Text>
                </Pressable>
                <Text variant="caption" tone="textSecondary" style={{ width: 62, textAlign: 'center' }}>
                  {time(m.time)}
                </Text>
                <Pressable onPress={() => setMomentTime(i, 15)} hitSlop={6}>
                  <Text tone="textTertiary">+</Text>
                </Pressable>
                <Text style={{ flex: 1, marginLeft: 6 }}>{m.title}</Text>
                <Pressable accessibilityLabel={`Remove ${m.title}`} hitSlop={8} onPress={() => {
                  setDropMoment(i);
                  setDropOpen(true);
                }}>
                  <X size={15} strokeWidth={1.7} color={theme.textTertiary} />
                </Pressable>
              </View>
            ))}
            <View style={styles.addRow}>
              <Plus size={15} strokeWidth={1.8} color={theme.textSecondary} />
              <Inline value={moment} onChange={setMoment} placeholder="Add a moment, e.g. Ring ceremony" onSubmit={addMoment} />
            </View>
          </List>

          <Label>Notes for the crew</Label>
          <List>
            {(fn.notes ?? []).map((n, i) => (
              <View key={`${n.text}${i}`} style={[styles.ros, { borderBottomColor: theme.border }]}>
                <Pressable
                  accessibilityLabel={n.important ? 'Mark as normal' : 'Mark as important'}
                  onPress={() => set({ notes: (fn.notes ?? []).map((x, j) => (j === i ? { ...x, important: !x.important } : x)) })}
                  style={[styles.noteDot, { backgroundColor: n.important ? theme.alert : theme.ink }]}
                />
                <Text style={{ flex: 1, fontSize: 13.5 }}>{n.text}</Text>
                <Pressable hitSlop={8} onPress={() => set({ notes: (fn.notes ?? []).filter((_, j) => j !== i) })}>
                  <X size={15} strokeWidth={1.7} color={theme.textTertiary} />
                </Pressable>
              </View>
            ))}
            <View style={styles.addRow}>
              <Plus size={15} strokeWidth={1.8} color={theme.textSecondary} />
              <Inline
                value={note}
                onChange={setNote}
                placeholder="Add a note"
                onSubmit={() => {
                  if (note.trim()) set({ notes: [...(fn.notes ?? []), { text: note.trim() }] });
                  setNote('');
                }}
              />
            </View>
          </List>
          {fn.notes?.length ? (
            <Text variant="caption" tone="textTertiary" style={{ margin: 6 }}>
              Tap a note’s dot to make it red: the crew can’t miss it.
            </Text>
          ) : null}

          <Label right={String(fn.crew.length)}>Crew</Label>
          <List>
            <ListRow
              last
              left={fn.crew.length ? <AvatarStack names={fn.crew.map(memberName)} size={22} /> : undefined}
              title={<Text tone="textSecondary">{fn.crew.length ? fn.crew.map((c) => memberName(c).split(' ')[0]).join(', ') : existing ? 'No one yet' : 'Assign after saving'}</Text>}
              right={existing ? <Text variant="headline" style={{ fontSize: 13 }}>Change</Text> : undefined}
              onPress={existing ? () => setCrewing(true) : undefined}
            />
          </List>

          {existing ? (
            b.functions.length > 1 ? (
              <List style={{ marginTop: Space.xl }}>
                <ListRow last left={<Trash2 size={16} strokeWidth={1.8} color={theme.alert} />} title={<Text tone="alert">Delete function</Text>} onPress={() => setDeleting(true)} />
              </List>
            ) : (
              <Text variant="caption" tone="textTertiary" style={{ marginTop: Space.xl, marginHorizontal: 6 }}>
                This is the booking’s only function. To remove it, delete the booking instead (Edit on the booking).
              </Text>
            )
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
      <ConfirmDelete
        visible={dropOpen}
        onClose={() => setDropOpen(false)}
        title="Remove this moment?"
        body={dropMoment !== undefined && fn.runOfShow?.[dropMoment] ? `${time(fn.runOfShow[dropMoment].time)} · ${fn.runOfShow[dropMoment].title} comes off the run of show when you save.` : ''}
        action="Remove moment"
        onConfirm={() => {
          const i = dropMoment;
          set({ runOfShow: (fn.runOfShow ?? []).filter((_, j) => j !== i) });
        }}
      />
      {existing ? (
        <ConfirmDelete
          visible={deleting}
          onClose={() => setDeleting(false)}
          title={`Delete ${existing.name}?`}
          body={`${existing.name} on ${longDay(existing.date)} at ${existing.venue} is deleted for everyone, with its crew and shot list. The rest of ${b.client}’s booking stays.`}
          action="Delete function"
          done={`${existing.name} deleted`}
          onConfirm={() => {
            deleteFunction(b.id, existing.id);
            close();
          }}
        />
      ) : null}
      {existing ? <CrewSheet booking={b} fn={existing} visible={crewing} onClose={() => { setCrewing(false); set({ crew: existing.crew, jobs: existing.jobs, lead: existing.lead }); }} /> : null}
    </SafeAreaView>
  );
}

function Stepper({ label, value, onMinus, onPlus, last, alert }: { label: string; value: string; onMinus: () => void; onPlus: () => void; last?: boolean; alert?: boolean }) {
  const theme = useTheme();
  const btn = (t: string, f: () => void) => (
    <Pressable
      accessibilityLabel={`${label} ${t === '−' ? 'earlier' : 'later'}`}
      hitSlop={4}
      onPress={() => {
        tapped();
        f();
      }}
      style={[styles.stepBtn, { backgroundColor: theme.raised, borderColor: theme.border }]}>
      <Text style={{ fontSize: 16 }}>{t}</Text>
    </Pressable>
  );
  return (
    <ListRow
      last={last}
      title={<Text tone="textSecondary">{label}</Text>}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {btn('−', onMinus)}
          <Text variant="headline" tone={alert ? 'alert' : 'text'} style={{ fontSize: 14, minWidth: 96, textAlign: 'center' }}>
            {value}
          </Text>
          {btn('+', onPlus)}
        </View>
      }
    />
  );
}

function Inline({ value, onChange, placeholder, bold, right, onSubmit }: { value: string; onChange: (v: string) => void; placeholder: string; bold?: boolean; right?: boolean; onSubmit?: () => void }) {
  const theme = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={theme.textTertiary}
      onSubmitEditing={onSubmit}
      returnKeyType={onSubmit ? 'done' : 'next'}
      style={[bold ? Type.headline : Type.body, { flex: 1, color: theme.text, padding: 0, textAlign: right ? 'right' : 'left', minWidth: 120, outlineStyle: 'none' } as object]}
    />
  );
}

function Field({ value, onChange, placeholder, style }: { value: string; onChange: (v: string) => void; placeholder: string; style?: object }) {
  const theme = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={theme.textTertiary}
      style={[Type.body, styles.field, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }, style, { outlineStyle: 'none' } as object]}
    />
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.xl, paddingTop: Space.md, paddingBottom: Space.md },
  content: { paddingHorizontal: Space.xl, paddingBottom: 80 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  ros: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  noteDot: { width: 10, height: 10, borderRadius: 5 },
  field: { height: 46, borderRadius: Radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, fontFamily: Font.regular },
});
