import { useLocalSearchParams, useRouter } from 'expo-router';
import { BookOpen, ChevronLeft, Receipt, Trash2, Users, Clapperboard, Image as ImageIcon, MessageCircle, Navigation, PenLine, Phone, Plus, UserRound, Check as CheckIcon } from 'lucide-react-native';
import { useState } from 'react';

import { ConfirmSheet, DeliverSheet } from '@/components/sheets/booking';
import { BookingDetailsSheet, ContactSheet, ExpenseSheet, FeeSheet, PayCrewSheet } from '@/components/sheets/ledger';
import { RecordPaymentSheet, ReminderSheet } from '@/components/sheets/money';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarStack, IconButton } from '@/components/ui/primitives';
import { Avatar, Bar, Button, Check, Chip, DateBlock, Flag, Label, List, ListRow, LiveTag, RoundIcon, RowIcon, Segmented, Sheet } from '@/components/ui/kit';
import { ConfirmDelete } from '@/components/ui/confirm';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { booking as findBooking, crewPayments, memberName, team, today, type Booking, type BookingContact, type Deliverable, type Expense, type Fn } from '@/data/sample';
import { addShot, deleteBooking, removeExpense, toggleShot, useStudio } from '@/data/store';
import { useMe } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';
import { call, directions, whatsapp } from '@/lib/contact';
import { inr, time } from '@/lib/format';
import { bookingMoney, EXPENSE_LABELS } from '@/lib/ledger';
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
  const [deleting, setDeleting] = useState(false);
  const [details, setDetails] = useState(false);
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
            {/* The name, with its status beside it; a long name pushes the badge to the next line. */}
            <View style={styles.nameRow}>
              <Text style={styles.name}>{b.client}</Text>
              <StatusBadge status={b.status} />
            </View>
            <Text tone="textSecondary" style={{ marginTop: 4, fontSize: 14 }}>
              {[b.type, b.functions.length > 1 ? `${b.functions.length} functions` : '', span(b), b.city].filter(Boolean).join(' · ')}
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
            { value: 'payments', label: 'Money' },
          ]}
        />

        {tab === 'overview' ? <Overview b={b} /> : tab === 'shots' ? <ShotLists b={b} /> : <Payments b={b} />}
      </ScrollView>

      <ConfirmSheet booking={b} visible={confirming} onClose={() => setConfirming(false)} />
      <BookingDetailsSheet booking={b} visible={details} onClose={() => setDetails(false)} />
      <Sheet visible={editing} onClose={() => setEditing(false)} title="Edit booking" subtitle="Change the client, or a function's time, venue, run of show or crew.">
        <List style={{ marginTop: Space.md }}>
          <ListRow
            last
            chevron
            left={<UserRound size={16} strokeWidth={1.8} color={theme.textSecondary} />}
            title={b.client}
            subtitle={b.city || 'Booking name and city'}
            onPress={() => {
              setEditing(false);
              // iOS shows one sheet at a time: open the next once this one has gone.
              setTimeout(() => setDetails(true), 350);
            }}
          />
        </List>
        <List style={{ marginTop: Space.sm }}>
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
        <List style={{ marginTop: Space.sm }}>
          <ListRow
            last
            left={<Trash2 size={16} strokeWidth={1.8} color={theme.alert} />}
            title={<Text tone="alert">Delete booking</Text>}
            onPress={() => {
              setEditing(false);
              // iOS shows one sheet at a time: open the next once this one has gone.
              setTimeout(() => setDeleting(true), 350);
            }}
          />
        </List>
      </Sheet>
      <ConfirmDelete
        visible={deleting}
        onClose={() => setDeleting(false)}
        title="Delete this booking?"
        body={`${b.client}’s ${b.functions.length > 1 ? `${b.functions.length} functions` : 'function'}, crew assignments, shot lists, payments and expenses are deleted for everyone. Payouts already made to the crew stay in their pay history. This can’t be undone.`}
        action="Delete booking"
        done="Booking deleted"
        onConfirm={() => {
          deleteBooking(b.id);
          router.replace('/bookings');
        }}
      />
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

const BADGE: Record<Booking['status'], { tone?: 'success' | 'warning' | 'alert'; ink?: boolean; dashed?: boolean }> = {
  inquiry: { dashed: true },
  booked: { tone: 'success' },
  shot: { tone: 'warning' },
  editing: { tone: 'warning' },
  delivered: { ink: true },
  cancelled: { tone: 'alert' },
};

/** The booking's status as a small badge beside its name. */
function StatusBadge({ status }: { status: Booking['status'] }) {
  const theme = useTheme();
  const look = BADGE[status];
  const color = look.tone ? theme[look.tone] : look.ink ? theme.onInk : theme.textSecondary;
  return (
    <View
      style={[
        styles.badge,
        look.tone
          ? { backgroundColor: theme[`${look.tone}Soft`] }
          : look.ink
            ? { backgroundColor: theme.ink }
            : { borderWidth: 1, borderStyle: 'dashed', borderColor: theme.textTertiary },
      ]}>
      {status === 'booked' || status === 'delivered' ? <CheckIcon size={13} strokeWidth={2.4} color={color} /> : null}
      <Text style={{ fontFamily: Font.medium, fontSize: 12, color }}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}

/** Everyone to reach about the booking. The main one is who Call and WhatsApp at the top reach. */
function Contacts({ b }: { b: Booking }) {
  const theme = useTheme();
  const [editing, setEditing] = useState<BookingContact | 'new' | null>(null);
  const list = b.contacts ?? [];
  return (
    <>
      <View style={styles.labelRow}>
        <Label style={{ flex: 1 }}>Contacts</Label>
        <Pressable accessibilityRole="button" accessibilityLabel="Add a contact" hitSlop={8} onPress={() => setEditing('new')}>
          <Text style={{ fontFamily: Font.medium, fontSize: 14 }}>+ Add</Text>
        </Pressable>
      </View>
      <List>
        {list.length ? (
          list.map((c, i) => (
            <ListRow
              key={c.id}
              last={i === list.length - 1}
              onPress={() => setEditing(c)}
              left={<Avatar name={c.name} size={38} shade={c.main ? 0 : 3} />}
              title={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text numberOfLines={1} style={{ flexShrink: 1 }}>
                    {c.name}
                  </Text>
                  {c.main ? (
                    <View style={[styles.mainTag, { backgroundColor: theme.ink }]}>
                      <Text style={{ fontFamily: Font.medium, fontSize: 11, color: theme.onInk }}>Main</Text>
                    </View>
                  ) : null}
                </View>
              }
              subtitle={[c.relation, c.phone].filter(Boolean).join(' · ')}
              right={
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <RoundIcon icon={Phone} label={`Call ${c.name}`} onPress={() => call(c.phone)} />
                  <RoundIcon icon={MessageCircle} label={`WhatsApp ${c.name}`} onPress={() => whatsapp(c.phone)} />
                </View>
              }
            />
          ))
        ) : (
          <ListRow last title={<Text tone="textSecondary">No contacts yet</Text>} subtitle="Add the couple, parents or a planner" onPress={() => setEditing('new')} />
        )}
      </List>
      <ContactSheet booking={b} contact={editing && editing !== 'new' ? editing : undefined} visible={!!editing} onClose={() => setEditing(null)} />
    </>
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
                  <Flag text="No crew assigned" tone="warning" />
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

      <Contacts b={b} />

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
  const money = bookingMoney(b, crewPayments);
  const [sheet, setSheet] = useState<'record' | 'remind' | 'expense' | 'pay'>();
  // The expense being asked about stays set while its sheet slides away, so the text doesn't blank out.
  const [dropping, setDropping] = useState<Expense>();
  const [dropOpen, setDropOpen] = useState(false);
  const [feeFor, setFeeFor] = useState<string>();

  // Everyone who works on this booking, plus anyone with a fee for it.
  const people = [...new Set([...b.functions.flatMap((f) => f.crew), ...Object.keys(b.crewFees ?? {})])].filter(
    (m) => team.find((x) => x.id === m)?.role !== 'owner',
  );
  const paidTo = (m: string) => crewPayments.filter((p) => p.booking === b.id && p.member === m).reduce((t, p) => t + p.amountPaise, 0);

  return (
    <>
      <View style={[styles.summary, { backgroundColor: theme.surface }]}>
        <Text variant="caption" tone="textSecondary">
          Received
        </Text>
        <Text style={styles.big}>
          {inr(b.paidPaise)} <Text style={{ fontSize: 15, letterSpacing: 0, color: theme.textTertiary, fontFamily: Font.regular }}>of {inr(b.pricePaise)}</Text>
        </Text>
        <Bar value={b.pricePaise ? b.paidPaise / b.pricePaise : 0} style={{ marginTop: 12 }} />
        <View style={styles.mrow}>
          <Text variant="caption" tone="textSecondary">
            {b.pricePaise ? Math.round((b.paidPaise / b.pricePaise) * 100) : 0}% paid
          </Text>
          <Text variant="caption" tone="textSecondary">
            {pending > 0 ? `${inr(pending)} pending` : 'Fully paid'}
          </Text>
        </View>
      </View>

      {/* Where the booking's money went, and what is left for the studio. */}
      <List style={{ marginTop: Space.md }}>
        <ListRow title={<Text tone="textSecondary">Spent</Text>} right={<Amount paise={-money.spent} />} />
        <ListRow
          title={<Text tone="textSecondary">Paid to team</Text>}
          subtitle={money.owedToTeam ? `${inr(money.owedToTeam)} still to pay` : undefined}
          subtitleTone="alert"
          right={<Amount paise={-money.paidToTeam} />}
        />
        <ListRow title="Left with you now" right={<Amount paise={money.inHand} strong />} />
        <ListRow last title={<Text tone="textSecondary">Profit when all settled</Text>} subtitle="Full price, less expenses and every fee" right={<Amount paise={money.profit} />} />
      </List>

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
          <Button title="Send reminder" icon={MessageCircle} variant="outline" style={{ flex: 1 }} onPress={() => setSheet('remind')} />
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

      <Label right={money.spent ? inr(money.spent) : undefined}>Spent</Label>
      <List>
        {(b.expenses ?? []).map((e) => (
          <ListRow
            key={e.id}
            left={<RowIcon icon={Receipt} />}
            title={e.label}
            subtitle={`${EXPENSE_LABELS[e.category]} · ${shortDate(e.spent)}`}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text variant="headline" style={{ fontSize: 14 }}>
                  {inr(e.amountPaise)}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${e.label}`} hitSlop={8} onPress={() => {
                    setDropping(e);
                    setDropOpen(true);
                  }}>
                  <Trash2 size={15} strokeWidth={1.7} color={theme.textTertiary} />
                </Pressable>
              </View>
            }
          />
        ))}
        <ListRow last left={<Plus size={16} strokeWidth={1.8} color={theme.textSecondary} />} title={<Text tone="textSecondary">Add expense</Text>} onPress={() => setSheet('expense')} />
      </List>

      <Label right={money.fees ? `${inr(money.paidToTeam)} of ${inr(money.fees)} paid` : undefined}>Team pay</Label>
      <List>
        {people.map((m, i) => {
          const fee = b.crewFees?.[m];
          const paid = paidTo(m);
          return (
            <ListRow
              key={m}
              last={i === people.length - 1}
              left={<RowIcon icon={Users} />}
              title={memberName(m)}
              subtitle={fee === undefined ? 'Tap to set their fee' : paid >= fee ? `Paid ${inr(paid)}` : `Fee ${inr(fee)} · paid ${inr(paid)}`}
              subtitleTone={fee !== undefined && paid < fee ? 'alert' : 'textSecondary'}
              right={
                fee !== undefined ? (
                  <Text variant="headline" style={{ fontSize: 14 }}>
                    {paid >= fee ? 'Settled' : `${inr(fee - paid)} due`}
                  </Text>
                ) : undefined
              }
              chevron
              onPress={() => setFeeFor(m)}
            />
          );
        })}
        {people.length === 0 ? <ListRow last title={<Text tone="textSecondary">Assign crew to a function to set their pay.</Text>} /> : null}
      </List>
      {money.owedToTeam > 0 ? (
        <View style={styles.btnRow}>
          <Button title="Pay team member" icon={Plus} variant="outline" style={{ flex: 1 }} onPress={() => setSheet('pay')} />
        </View>
      ) : null}

      <Text variant="caption" tone="textTertiary" style={{ textAlign: 'center', marginTop: Space.lg }}>
        Only you can see this tab.
      </Text>
      <RecordPaymentSheet booking={b} visible={sheet === 'record'} onClose={() => setSheet(undefined)} />
      <ReminderSheet booking={b} visible={sheet === 'remind'} onClose={() => setSheet(undefined)} />
      <ExpenseSheet booking={b} visible={sheet === 'expense'} onClose={() => setSheet(undefined)} />
      <PayCrewSheet bookingId={b.id} visible={sheet === 'pay'} onClose={() => setSheet(undefined)} />
      <FeeSheet booking={b} memberId={feeFor} visible={!!feeFor} onClose={() => setFeeFor(undefined)} />
      <ConfirmDelete
        visible={dropOpen}
        onClose={() => setDropOpen(false)}
        title="Delete this expense?"
        body={dropping ? `${dropping.label}, ${inr(dropping.amountPaise)} on ${shortDate(dropping.spent)}. The booking’s profit goes up by that much.` : ''}
        action="Delete expense"
        done="Expense deleted"
        onConfirm={() => dropping && removeExpense(b.id, dropping.id)}
      />
    </>
  );
}

/** A signed rupee amount for the money breakdown: outgoings in minus. */
function Amount({ paise, strong }: { paise: number; strong?: boolean }) {
  const text = paise < 0 ? `− ${inr(-paise)}` : inr(paise);
  return (
    <Text variant="headline" tone={paise < 0 && strong ? 'alert' : 'text'} style={{ fontSize: strong ? 16 : 14 }}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: 80 },
  top: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Space.lg },
  name: { fontFamily: Font.medium, fontSize: 28, lineHeight: 32, letterSpacing: -0.9, flexShrink: 1 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 10, borderRadius: 13 },
  labelRow: { flexDirection: 'row', alignItems: 'center' },
  mainTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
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
