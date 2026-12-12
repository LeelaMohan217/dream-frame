import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { grouped } from '@/components/sheets/money';
import { Button, Chip, Label, ListRow, Segmented, Sheet, Toggle } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { bookings, crewPayments, memberName, team, today, type Booking, type BookingContact, type ExpenseCategory } from '@/data/sample';
import { addExpense, addMember, deleteContact, payCrew, saveContact, setCrewFee, updateBookingDetails, updateMember } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { inr } from '@/lib/format';
import { newId } from '@/lib/id';
import { EXPENSE_LABELS, memberPay } from '@/lib/ledger';
import { parseAmount } from '@/lib/money';

const METHODS = ['UPI', 'Cash', 'Bank transfer'] as const;
const CATEGORIES = Object.keys(EXPENSE_LABELS) as ExpenseCategory[];

const dayBefore = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Resets a sheet's fields each time it opens (during render, not in an effect). */
function useOnOpen(visible: boolean, reset: () => void) {
  const [opened, setOpened] = useState(false);
  if (opened !== visible) {
    setOpened(visible);
    if (visible) reset();
  }
}

/** The big ₹ box the money sheets share. */
function Amount({ value, onChange, hint, bad }: { value: string; onChange: (s: string) => void; hint?: string; bad?: boolean }) {
  const theme = useTheme();
  return (
    <>
      <View style={styles.amountRow}>
        <Text style={[styles.amount, { color: theme.text }]}>₹</Text>
        <TextInput
          value={grouped(value)}
          onChangeText={(t) => onChange(t.replace(/[^\d.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={theme.textTertiary}
          selectTextOnFocus
          style={[styles.amount, { color: theme.text, minWidth: 60, outlineStyle: 'none' } as object]}
        />
      </View>
      {hint ? (
        <Text variant="caption" tone={bad ? 'alert' : 'textSecondary'} style={{ textAlign: 'center' }}>
          {hint}
        </Text>
      ) : null}
    </>
  );
}

export function Field({ label, value, onChange, placeholder, phone }: { label: string; value: string; onChange: (s: string) => void; placeholder?: string; phone?: boolean }) {
  const theme = useTheme();
  return (
    <>
      <Label>{label}</Label>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={theme.textTertiary}
        keyboardType={phone ? 'phone-pad' : 'default'}
        style={[Type.body, styles.input, { backgroundColor: theme.surface, color: theme.text, outlineStyle: 'none' } as object]}
      />
    </>
  );
}

// ------------------------------------------------------------ expenses

/** Something spent from this booking's money: cab, food, a rented lens, the album print. */
export function ExpenseSheet({ booking, visible, onClose }: { booking: Booking; visible: boolean; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('travel');
  const [label, setLabel] = useState('');
  const [daysAgo, setDaysAgo] = useState(0);
  useOnOpen(visible, () => {
    setAmount('');
    setCategory('travel');
    setLabel('');
    setDaysAgo(0);
  });

  const paise = parseAmount(amount);
  const save = () => {
    if (!paise) return;
    addExpense(booking.id, { id: newId(), category, label: label.trim() || EXPENSE_LABELS[category], amountPaise: paise, spent: dayBefore(today, daysAgo) });
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Add expense" subtitle={`Spent from ${booking.client}'s money`} footer={<Button title={paise ? `Add ${inr(paise)}` : 'Add expense'} disabled={!paise} onPress={save} />}>
      <Amount value={amount} onChange={setAmount} bad={!!amount && !paise} hint={amount && !paise ? 'Enter an amount in rupees' : undefined} />
      <Label>What for</Label>
      <View style={styles.chips}>
        {CATEGORIES.map((c) => (
          <Chip key={c} label={EXPENSE_LABELS[c]} on={c === category} onPress={() => setCategory(c)} />
        ))}
      </View>
      <Field label="Note" value={label} onChange={setLabel} placeholder={EXPENSE_LABELS[category]} />
      <Label>When</Label>
      <View style={styles.chips}>
        <Chip label="Today" on={daysAgo === 0} onPress={() => setDaysAgo(0)} />
        <Chip label="Yesterday" on={daysAgo === 1} onPress={() => setDaysAgo(1)} />
        <Chip label="2 days ago" on={daysAgo === 2} onPress={() => setDaysAgo(2)} />
      </View>
    </Sheet>
  );
}

// ------------------------------------------------------------ fees

/** What one person earns for this booking. Clearing the amount removes the fee. */
export function FeeSheet({ booking, memberId, visible, onClose }: { booking: Booking; memberId?: string; visible: boolean; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const current = memberId ? booking.crewFees?.[memberId] : undefined;
  useOnOpen(visible, () => setAmount(current ? String(current / 100) : ''));
  if (!memberId) return null;

  const paise = parseAmount(amount);
  const clearing = amount.trim() === '' && current !== undefined;
  const save = () => {
    setCrewFee(booking.id, memberId, clearing ? 0 : (paise ?? 0));
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={`${memberName(memberId)}'s fee`} subtitle={`What they earn for ${booking.client}, all functions together`} footer={<Button title={clearing ? 'Remove fee' : paise ? `Save ${inr(paise)}` : 'Save fee'} disabled={!paise && !clearing} onPress={save} />}>
      <Amount value={amount} onChange={setAmount} bad={!!amount && !paise} hint={amount && !paise ? 'Enter an amount in rupees' : undefined} />
    </Sheet>
  );
}

// ------------------------------------------------------------ paying the team

/**
 * Money handed to a team member. Opened from a booking (the booking is set)
 * or from the person (the person is set); the amount starts at what is owed.
 */
export function PayCrewSheet({ memberId, bookingId, visible, onClose }: { memberId?: string; bookingId?: string; visible: boolean; onClose: () => void }) {
  const [who, setWho] = useState(memberId);
  const [forBooking, setForBooking] = useState<string | undefined>(bookingId);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]>('UPI');
  const [note, setNote] = useState('');

  const owedFor = (m?: string, b?: string) => {
    if (!m) return 0;
    const pay = memberPay(m, bookings, crewPayments);
    if (!b) return Math.max(pay.owed, 0);
    const job = pay.jobs.find((j) => j.booking.id === b);
    return job ? Math.max(job.feePaise - job.paidPaise, 0) : 0;
  };
  const fill = (m?: string, b?: string) => {
    const owed = owedFor(m, b);
    setAmount(owed ? String(owed / 100) : '');
  };

  useOnOpen(visible, () => {
    // Opened from a booking without a person: start with the first one owed.
    const b = bookingId ? bookings.find((x) => x.id === bookingId) : undefined;
    const first = memberId ?? Object.keys(b?.crewFees ?? {}).find((m) => owedFor(m, bookingId) > 0) ?? Object.keys(b?.crewFees ?? {})[0];
    setWho(first);
    setForBooking(bookingId);
    setMethod('UPI');
    setNote('');
    fill(first, bookingId);
  });

  // Who can be picked: the people with a fee on this booking, or the whole team.
  const booking = bookingId ? bookings.find((x) => x.id === bookingId) : undefined;
  const people = booking ? Object.keys(booking.crewFees ?? {}) : team.filter((m) => m.role !== 'owner').map((m) => m.id);
  // Which booking it is for, when paying a person: the ones they are owed for.
  const jobs = who && !bookingId ? memberPay(who, bookings, crewPayments).jobs.filter((j) => j.feePaise > j.paidPaise) : [];

  const paise = parseAmount(amount);
  const save = () => {
    if (!paise || !who) return;
    payCrew({ id: newId(), member: who, booking: forBooking, amountPaise: paise, paidOn: today, method, note: note.trim() || undefined });
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Pay team member" subtitle={booking ? `For ${booking.client}` : who ? memberName(who) : undefined} footer={<Button title={paise && who ? `Pay ${memberName(who).split(' ')[0]} ${inr(paise)}` : 'Record payment'} disabled={!paise || !who} onPress={save} />}>
      {booking && people.length === 0 ? (
        <Text variant="caption" tone="textSecondary" style={{ marginTop: Space.md }}>
          Set a fee for someone on this booking first.
        </Text>
      ) : null}
      {!memberId && people.length ? (
        <>
          <Label>Who</Label>
          <View style={styles.chips}>
            {people.map((m) => (
              <Chip
                key={m}
                label={memberName(m).split(' ')[0]}
                on={m === who}
                onPress={() => {
                  setWho(m);
                  fill(m, forBooking);
                }}
              />
            ))}
          </View>
        </>
      ) : null}
      <Amount
        value={amount}
        onChange={setAmount}
        bad={!!amount && !paise}
        hint={amount && !paise ? 'Enter an amount in rupees' : who ? `${inr(owedFor(who, forBooking))} owed${forBooking ? ' for this booking' : ' in all'}` : undefined}
      />
      {jobs.length ? (
        <>
          <Label>For</Label>
          <View style={styles.chips}>
            <Chip
              label="No booking (advance)"
              on={!forBooking}
              onPress={() => {
                setForBooking(undefined);
                fill(who, undefined);
              }}
            />
            {jobs.map((j) => (
              <Chip
                key={j.booking.id}
                label={j.booking.client}
                on={j.booking.id === forBooking}
                onPress={() => {
                  setForBooking(j.booking.id);
                  fill(who, j.booking.id);
                }}
              />
            ))}
          </View>
        </>
      ) : null}
      <Label>Paid by</Label>
      <View style={styles.chips}>
        {METHODS.map((m) => (
          <Chip key={m} label={m} on={m === method} onPress={() => setMethod(m)} />
        ))}
      </View>
      <Field label="Note" value={note} onChange={setNote} placeholder="Optional" />
    </Sheet>
  );
}

// ------------------------------------------------------------ crew without the app

/**
 * Add someone who doesn't use the app, or edit one already added. They can be
 * assigned and paid like anyone else; invite them later and they keep it all.
 */
export function MemberSheet({ memberId, visible, onClose }: { memberId?: string; visible: boolean; onClose: () => void }) {
  const existing = memberId ? team.find((m) => m.id === memberId) : undefined;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'shooter' | 'editor'>('shooter');
  useOnOpen(visible, () => {
    setName(existing?.name ?? '');
    setPhone(existing?.phone ?? '');
    setRole(existing?.role === 'editor' ? 'editor' : 'shooter');
  });

  const valid = name.trim().length > 0;
  const save = () => {
    if (!valid) return;
    if (existing) updateMember(existing.id, name, phone);
    else addMember({ id: newId(), name, phone, role });
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={existing ? 'Edit details' : 'Add without the app'}
      subtitle={existing ? undefined : 'For crew who won’t install Dream Frame. You can still assign and pay them, and invite them later.'} footer={<Button title={existing ? 'Save' : 'Add to team'} disabled={!valid} onPress={save} />}>
      <Field label="Name" value={name} onChange={setName} placeholder="Ravi Kumar" />
      <Field label="Phone" value={phone} onChange={setPhone} placeholder="98860 12345" phone />
      {existing ? null : (
        <>
          <Label>Works as</Label>
          <Segmented
            full
            value={role}
            onChange={setRole}
            options={[
              { value: 'shooter', label: 'Shooter' },
              { value: 'editor', label: 'Editor' },
            ]}
          />
        </>
      )}
    </Sheet>
  );
}

/** The client's name and phone, and the city: who the booking is for. */
export function BookingDetailsSheet({ booking, visible, onClose }: { booking: Booking; visible: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  useOnOpen(visible, () => {
    setName(booking.client);
    setCity(booking.city);
  });

  const valid = name.trim().length > 0;
  const save = () => {
    if (!valid) return;
    updateBookingDetails(booking.id, { client: name, city });
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Booking name and city"
      subtitle="Phone numbers are under Contacts on the booking."
      footer={<Button title="Save" disabled={!valid} onPress={save} />}>
      <Field label="Name" value={name} onChange={setName} placeholder="Ananya & Rohan" />
      <Field label="City" value={city} onChange={setCity} placeholder="Bengaluru" />
    </Sheet>
  );
}

/** Who someone is to the booking. Anything else is typed under Other. */
const RELATIONS = ['Bride', 'Groom', 'Bride’s father', 'Bride’s mother', 'Groom’s father', 'Groom’s mother', 'Brother', 'Sister', 'Planner'];

/** Add or edit one of a booking's contacts, or make them the main one. */
export function ContactSheet({ booking, contact, visible, onClose }: { booking: Booking; contact?: BookingContact; visible: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('');
  const [other, setOther] = useState(false);
  const [main, setMain] = useState(false);
  const first = !booking.contacts?.length;
  useOnOpen(visible, () => {
    setName(contact?.name ?? '');
    setPhone(contact?.phone ?? '');
    setRelation(contact?.relation ?? '');
    setOther(!!contact?.relation && !RELATIONS.includes(contact.relation));
    setMain(contact?.main ?? first);
  });

  const current = booking.contacts?.find((c) => c.main);
  const valid = name.trim().length > 0 && phone.replace(/\D/g, '').length >= 6;
  const save = () => {
    if (!valid) return;
    saveContact(booking.id, { id: contact?.id ?? newId(), name, phone, relation, main });
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={contact ? 'Edit contact' : 'Add a contact'}
      subtitle={`Someone you may need to reach for ${booking.client}`}
      footer={
        <View style={{ gap: Space.sm }}>
          <Button title={contact ? 'Save' : 'Add contact'} disabled={!valid} onPress={save} />
          {contact ? (
            <Button
              title="Remove contact"
              variant="outline"
              onPress={() => {
                deleteContact(booking.id, contact.id);
                onClose();
              }}
            />
          ) : null}
        </View>
      }>
      <Field label="Name" value={name} onChange={setName} placeholder="Ramesh" />
      <Field label="Phone" value={phone} onChange={setPhone} placeholder="98860 12345" phone />
      <Label>Who are they</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
        {RELATIONS.map((r) => (
          <Chip
            key={r}
            label={r}
            on={!other && relation === r}
            onPress={() => {
              setOther(false);
              setRelation(relation === r ? '' : r);
            }}
          />
        ))}
        <Chip
          label="Other"
          on={other}
          onPress={() => {
            setOther(true);
            if (RELATIONS.includes(relation)) setRelation('');
          }}
        />
      </View>
      {other ? <Field label="Relation" value={relation} onChange={setRelation} placeholder="Uncle, photographer’s contact…" /> : null}
      <View style={{ height: Space.md }} />
      <ListRow
        last
        title={<Text>Main contact</Text>}
        subtitle={
          contact?.main
            ? 'Call and WhatsApp at the top of the booking reach them.'
            : current
              ? `Call and WhatsApp at the top reach them instead of ${current.name}.`
              : 'Call and WhatsApp at the top of the booking reach them.'
        }
        right={<Toggle value={main} onChange={contact?.main || first ? () => {} : setMain} />}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  amountRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 14 },
  amount: { fontFamily: Font.medium, fontSize: 44, letterSpacing: -1.6, lineHeight: 52, padding: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: { borderRadius: Radius.md, paddingHorizontal: 14, height: 46 },
});
