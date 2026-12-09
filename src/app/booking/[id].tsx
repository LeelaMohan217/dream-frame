import { useLocalSearchParams, useRouter } from 'expo-router';
import { BookOpen, ChevronLeft, Clapperboard, Image as ImageIcon, MessageCircle, Navigation, PenLine, Phone, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { ConfirmSheet, DeliverSheet } from '@/components/sheets/booking';
import { RecordPaymentSheet, ReminderSheet } from '@/components/sheets/money';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarStack, IconButton } from '@/components/ui/primitives';
import { Bar, Button, Check, Chip, DateBlock, Flag, Label, List, ListRow, LiveTag, RowIcon, Segmented, Sheet, Tag } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { booking as findBooking, memberName, today, type Booking, type Deliverable, type Fn } from '@/data/sample';
import { addShot, toggleShot, useStudio } from '@/data/store';
import { useMe } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';
import { call, directions, whatsapp } from '@/lib/contact';
import { inr, time } from '@/lib/format';
import { minutes } from '@/lib/schedule';

type Tab = 'overview' | 'shots' | 'payments';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const dd = (iso: string) => String(parse(iso).getDate());
const wk = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase();
const shortDate = (iso: string) => parse(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const longDay = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

const STATUS_LABEL: Record<Booking['status'], string> = {
  inquiry: 'Inquiry',
  booked: 'Booked',
  shot: 'Shot',
  editing: 'Editing',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** "8 – 12 Dec" across a booking's functions. */
function span(b: Booking) {
  const first = b.functions[0].date;
  const last = b.functions[b.functions.length - 1].date;
  if (first === last) return longDay(first);
  return first.slice(0, 7) === last.slice(0, 7) ? `${dd(first)} – ${shortDate(last)}` : `${shortDate(first)} – ${shortDate(last)}`;
}

export default function BookingScreen() {
  const { id, tab: initialTab, confirm } = useLocalSearchParams<{ id: string; tab?: Tab; confirm?: string }>();
  useStudio();
  const { owner, visible } = useMe();
  // Crew get their scoped copy: their functions, no money (RLS does the same).
  const b = owner ? findBooking(id) : visible.find((x) => x.id === id);
  const theme = useTheme();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(confirm === '1');
  const [tab, setTab] = useState<Tab>(initialTab ?? 'overview');

  if (!b) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text tone="textSecondary">This booking no longer exists.</Text>
      </SafeAreaView>
    );
  }

  const phone = b.clientContact?.phone;
  const place = b.functions.find((f) => f.date >= today)?.venue ?? b.functions[0].venue;
  const compact = !owner || tab !== 'overview';

  if (!owner) {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.top}>
            <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          </View>
          <Text variant="title" style={{ fontSize: 22, lineHeight: 26 }}>
            {b.client}
          </Text>
          <Text variant="caption" tone="textSecondary" style={{ marginBottom: Space.md }}>
            Shot list · {b.type} · {b.city}
          </Text>
          <ShotLists b={b} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/bookings'))} />
        </View>

        {compact ? (
          <>
            <Text variant="title" style={{ fontSize: 22, lineHeight: 26 }}>
              {b.client}
            </Text>
            <Text variant="caption" tone="textSecondary">
              {b.type} · {b.city}
            </Text>
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
              <Tag label={STATUS_LABEL[b.status]} ink={b.status !== 'inquiry'} dashed={b.status === 'inquiry'} />
              <Tag label={b.type} />
            </View>
            <Text style={styles.name}>{b.client}</Text>
            <Text variant="caption" tone="textSecondary" style={{ marginTop: 2, fontSize: 13 }}>
              {b.functions.length > 1 ? `${b.functions.length} functions · ` : ''}
              {span(b)} · {b.city}
            </Text>
            <View style={styles.acts}>
              <Action icon={Phone} label="Call" onPress={phone ? () => call(phone) : undefined} />
              <Action icon={MessageCircle} label="WhatsApp" onPress={phone ? () => whatsapp(phone) : undefined} />
              <Action icon={Navigation} label="Directions" onPress={() => directions(`${place}, ${b.city}`)} />
              <Action icon={PenLine} label="Edit" onPress={() => setEditing(true)} />
            </View>
            {b.status === 'inquiry' ? <Button title="Confirm booking" onPress={() => setConfirming(true)} style={{ marginBottom: 18 }} /> : null}
          </>
        )}

        <Segmented
          full
          value={tab}
          onChange={setTab}
          style={{ marginTop: compact ? Space.lg : 0 }}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'shots', label: 'Shot list' },
            { value: 'payments', label: 'Payments' },
          ]}
        />

        {tab === 'overview' ? <Overview b={b} /> : tab === 'shots' ? <ShotLists b={b} /> : <Payments b={b} />}
      </ScrollView>

      <ConfirmSheet booking={b} visible={confirming} onClose={() => setConfirming(false)} />
      <Sheet visible={editing} onClose={() => setEditing(false)} title="Edit booking" subtitle="Change a function's time, venue, run of show or crew.">
        <List style={{ marginTop: Space.md }}>
          {b.functions.map((f) => (
            <ListRow
              key={f.id}
              chevron
              title={f.name}
              subtitle={`${longDay(f.date)} · ${time(f.start)} – ${time(f.end)}`}
              onPress={() => {
                setEditing(false);
                router.push({ pathname: '/function/[id]', params: { id: f.id, booking: b.id } });
              }}
            />
          ))}
          <ListRow
            last
            left={<Plus size={16} strokeWidth={1.8} color={theme.textSecondary} />}
            title={<Text tone="textSecondary">Add a function</Text>}
            onPress={() => {
              setEditing(false);
              router.push({ pathname: '/function/[id]', params: { id: 'new', booking: b.id } });
            }}
          />
        </List>
      </Sheet>
    </SafeAreaView>
  );
}

function Action({ icon: Icon, label, onPress }: { icon: typeof Phone; label: string; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.act, { backgroundColor: theme.surface, opacity: !onPress ? 0.4 : pressed ? 0.6 : 1 }]}>
      <Icon size={17} strokeWidth={1.6} color={theme.text} />
      <Text style={{ fontFamily: Font.medium, fontSize: 11.5 }}>{label}</Text>
    </Pressable>
  );
}

function Overview({ b }: { b: Booking }) {
  const theme = useTheme();
  const router = useRouter();
  const [delivering, setDelivering] = useState<Deliverable>();
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const isDone = (f: Fn) => f.date < today || (f.date === today && minutes(f.end) <= nowMins);
  const isLive = (f: Fn) => f.date === today && minutes(f.start) <= nowMins && nowMins < minutes(f.end);

  return (
    <>
      <Label>Functions</Label>
      <List>
        {b.functions.map((f, i) => {
          const done = isDone(f);
          return (
            <ListRow
              key={f.id}
              last={i === b.functions.length - 1}
              dim={done}
              chevron
              onPress={() => router.push(`/shoot/${f.id}`)}
              left={<DateBlock top={dd(f.date)} bottom={wk(f.date)} plain />}
              title={
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text variant="headline">
                    {f.name}
                    {done ? <Text tone="textTertiary"> · Shot</Text> : null}
                  </Text>
                  {isLive(f) ? <LiveTag /> : null}
                </View>
              }
              subtitle={`${time(f.start)} – ${time(f.end)} · ${f.venue}`}>
              {f.crew.length ? (
                <View style={{ marginTop: 4 }}>
                  <AvatarStack names={f.crew.map(memberName)} size={22} />
                </View>
              ) : b.status === 'inquiry' ? null : (
                <View style={{ marginTop: 4 }}>
                  <Flag text="No crew assigned" />
                </View>
              )}
            </ListRow>
          );
        })}
      </List>

      {b.deliverables?.length ? (
        <>
          <Label>Deliverables</Label>
          <List>
            {b.deliverables.map((d, i) => (
              <ListRow
                key={d.id}
                last={i === b.deliverables!.length - 1}
                left={<RowIcon icon={ICON[d.kind]} />}
                title={d.title}
                subtitle={`${d.detail} · due ${shortDate(d.due)}`}
                onPress={d.step === 'review' ? () => setDelivering(d) : undefined}
                right={<Text variant="caption" tone="textSecondary" style={{ fontFamily: Font.medium }}>{STEP_LABEL(d)}</Text>}
              />
            ))}
          </List>
        </>
      ) : null}

      {b.clientContact ? (
        <>
          <Label>Client</Label>
          <List>
            <ListRow
              last
              title={b.clientContact.name}
              subtitle={`${b.clientContact.role} · ${b.clientContact.phone}`}
              right={<Button title="Call" size="sm" variant="outline" icon={Phone} onPress={() => call(b.clientContact!.phone)} />}
            />
          </List>
        </>
      ) : null}

      {b.notes ? (
        <>
          <Label>Notes</Label>
          <View style={[styles.note, { backgroundColor: theme.surface }]}>
            <Text style={{ lineHeight: 20 }}>{b.notes}</Text>
          </View>
        </>
      ) : null}
      {delivering ? <DeliverSheet booking={b} deliverable={delivering} visible onClose={() => setDelivering(undefined)} /> : null}
    </>
  );
}

const ICON = { photos: ImageIcon, album: BookOpen, film: Clapperboard, highlights: Clapperboard } as const;
const STEP_LABEL = (d: Deliverable) =>
  d.step === 'not_started' ? 'Not started' : d.step === 'editing' ? (d.progress ? `${d.progress.done}/${d.progress.total}` : 'Editing') : d.step === 'review' ? 'In review' : 'Delivered';

function ShotLists({ b }: { b: Booking }) {
  const theme = useTheme();
  const { member } = useMe();
  const withLists = b.functions.filter((f) => f.shots);
  const firstOpen = withLists.find((f) => f.shots!.some((s) => !s.doneBy)) ?? withLists[0];
  const [fnId, setFnId] = useState(firstOpen?.id);
  const [draft, setDraft] = useState('');
  const fn = withLists.find((f) => f.id === fnId);

  if (!fn) {
    return (
      <Text tone="textSecondary" style={{ marginTop: Space.xl, textAlign: 'center' }}>
        No shot lists yet.
      </Text>
    );
  }

  const shots = fn.shots!;
  const done = shots.filter((s) => s.doneBy).length;
  const toggle = (id: string) => {
    const now = new Date();
    toggleShot(fn.id, id, member?.id ?? '', `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
  };
  const add = () => {
    const title = draft.trim();
    if (!title) return;
    addShot(fn.id, title);
    setDraft('');
  };
  // Done shots sink to the top in the order they were ticked, as on the day.
  const ordered = [...shots.filter((s) => s.doneBy), ...shots.filter((s) => !s.doneBy)];

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {withLists.map((f) => {
          const xs = f.shots!;
          return <Chip key={f.id} label={`${f.name} ${xs.filter((s) => s.doneBy).length}/${xs.length}`} on={f.id === fnId} onPress={() => setFnId(f.id)} />;
        })}
      </ScrollView>
      <View style={styles.prog}>
        <Bar value={done / shots.length} style={{ flex: 1 }} />
        <Text variant="caption" tone="textSecondary">
          {done} of {shots.length}
        </Text>
      </View>
      <List>
        {ordered.map((s) => (
          <ListRow
            key={s.id}
            left={<Check square on={!!s.doneBy} onPress={() => toggle(s.id)} />}
            title={<Text style={[Type.body, s.doneBy && { color: theme.textTertiary, textDecorationLine: 'line-through' }]}>{s.title}</Text>}
            right={
              s.doneBy ? (
                <Text variant="caption" tone="textTertiary" style={{ fontStyle: 'italic', fontSize: 11 }}>
                  {memberName(s.doneBy).split(' ')[0]} · {time(s.doneAt ?? '00:00').replace(/ [AP]M/, '')}
                </Text>
              ) : null
            }
          />
        ))}
        <View style={styles.addRow}>
          <Plus size={16} strokeWidth={1.8} color={theme.textTertiary} />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            returnKeyType="done"
            placeholder="Add a shot"
            placeholderTextColor={theme.textTertiary}
            style={[Type.body, { flex: 1, color: theme.text, paddingVertical: 0, outlineStyle: 'none' } as object]}
          />
        </View>
      </List>
    </>
  );
}

function Payments({ b }: { b: Booking }) {
  const theme = useTheme();
  const milestones = b.milestones ?? [];
  const pending = b.pricePaise - b.paidPaise;
  const next = milestones.find((m) => !m.paidOn);
  const [sheet, setSheet] = useState<'record' | 'remind'>();

  return (
    <>
      <View style={[styles.summary, { backgroundColor: theme.surface }]}>
        <Text variant="caption" tone="textSecondary">
          Received
        </Text>
        <Text style={styles.big}>
          {inr(b.paidPaise)} <Text style={{ fontSize: 15, letterSpacing: 0, color: theme.textTertiary, fontFamily: Font.regular }}>of {inr(b.pricePaise)}</Text>
        </Text>
        <Bar value={b.paidPaise / b.pricePaise} style={{ marginTop: 12 }} />
        <View style={styles.mrow}>
          <Text variant="caption" tone="textSecondary">
            {Math.round((b.paidPaise / b.pricePaise) * 100)}% paid
          </Text>
          <Text variant="caption" tone="textSecondary">
            {pending > 0 ? `${inr(pending)} pending` : 'Fully paid'}
          </Text>
        </View>
      </View>

      {milestones.length ? (
        <>
          <Label>Milestones</Label>
          <List>
            {milestones.map((m, i) => {
              const late = !m.paidOn && m.due && m.due <= today;
              const soon = !m.paidOn && m.due === next?.due && !!m.due;
              return (
                <ListRow
                  key={m.id}
                  last={i === milestones.length - 1}
                  left={<Check on={!!m.paidOn} alert={!!late || soon} />}
                  title={m.label}
                  subtitle={m.paidOn ? `Paid ${shortDate(m.paidOn)}${m.method ? ` · ${m.method}` : ''}` : m.due ? `Due ${longDay(m.due)}` : m.dueText}
                  subtitleTone={!m.paidOn && (late || soon) ? 'alert' : 'textSecondary'}
                  right={<Text variant="headline" style={{ fontSize: 14 }}>{inr(m.amountPaise)}</Text>}
                />
              );
            })}
          </List>
        </>
      ) : null}

      {pending > 0 ? (
        <View style={styles.btnRow}>
          <Button
            title="Send reminder"
            icon={MessageCircle}
            variant="outline"
            style={{ flex: 1 }}
            onPress={() => setSheet('remind')}
          />
          <Button title="Record payment" icon={Plus} style={{ flex: 1 }} onPress={() => setSheet('record')} />
        </View>
      ) : null}

      {b.extras?.length ? (
        <>
          <Label>Extras</Label>
          <List>
            {b.extras.map((x, i) => (
              <ListRow
                key={x.label}
                last={i === b.extras!.length - 1}
                left={<RowIcon icon={BookOpen} />}
                title={x.label}
                subtitle={`Added ${shortDate(x.added)}`}
                right={<Text variant="headline" style={{ fontSize: 14 }}>{inr(x.amountPaise)}</Text>}
              />
            ))}
          </List>
        </>
      ) : null}

      <Text variant="caption" tone="textTertiary" style={{ textAlign: 'center', marginTop: Space.lg }}>
        Only you can see this tab.
      </Text>
      <RecordPaymentSheet booking={b} visible={sheet === 'record'} onClose={() => setSheet(undefined)} />
      <ReminderSheet booking={b} visible={sheet === 'remind'} onClose={() => setSheet(undefined)} />
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: 80 },
  top: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Space.lg },
  name: { fontFamily: Font.medium, fontSize: 28, lineHeight: 32, letterSpacing: -0.9 },
  acts: { flexDirection: 'row', gap: Space.sm, marginTop: Space.lg, marginBottom: 18 },
  act: { flex: 1, height: 58, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', gap: 4 },
  note: { borderRadius: Radius.md, paddingHorizontal: 14, paddingVertical: 12 },
  bleed: { marginHorizontal: -Space.xl, marginTop: Space.lg, flexGrow: 0 },
  chips: { paddingHorizontal: Space.xl, gap: 6 },
  prog: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: Space.md },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  summary: { borderRadius: 20, padding: Space.lg, marginTop: Space.lg },
  big: { fontFamily: Font.medium, fontSize: 30, letterSpacing: -1, lineHeight: 36 },
  mrow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  btnRow: { flexDirection: 'row', gap: Space.sm, marginTop: 14 },
});
