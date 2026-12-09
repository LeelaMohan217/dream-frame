import { MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Chip, Label, List, ListRow, Sheet, Toggle } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space, Type } from '@/constants/theme';
import { STUDIO, today, type Booking, type Milestone } from '@/data/sample';
import { recordPayment } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { whatsapp } from '@/lib/contact';
import { inr, inrShort } from '@/lib/format';
import { reminderText, type ReminderTone } from '@/lib/whatsapp';

const METHODS: NonNullable<Milestone['method']>[] = ['UPI', 'Bank transfer', 'Cash', 'Card'];
const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const longDay = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** Studio details used in messages, until Profile → Studio details stores them. */
export { STUDIO };

/** Rupees typed by a person → integer paise. Commas and spaces are ignored. */
export const toPaise = (text: string) => Math.round(Number(text.replace(/[^\d.]/g, '') || 0) * 100);

/** "64649" → "64,649" while typing, Indian grouping; a decimal part is kept as typed. */
export function grouped(text: string): string {
  if (!text) return '';
  const [whole, ...rest] = text.split('.');
  const n = whole ? new Intl.NumberFormat('en-IN').format(Number(whole)) : '';
  return rest.length ? `${n}.${rest.join('').slice(0, 2)}` : n;
}

/**
 * Record payment. The amount starts at the next unpaid milestone; change it
 * for a part payment. Paise in, paise out: rupees exist only in the text box.
 */
export function RecordPaymentSheet({ booking, visible, onClose }: { booking: Booking; visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const unpaid = (booking.milestones ?? []).filter((m) => !m.paidOn);
  const [milestoneId, setMilestoneId] = useState(unpaid[0]?.id);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<NonNullable<Milestone['method']>>('UPI');
  const [receipt, setReceipt] = useState(true);

  const balance = booking.pricePaise - booking.paidPaise;
  // Reset each time the sheet opens (set during render, not in an effect).
  const [opened, setOpened] = useState(false);
  if (opened !== visible) {
    setOpened(visible);
    if (visible) {
      setMilestoneId(unpaid[0]?.id);
      setAmount(String((unpaid[0]?.amountPaise ?? balance) / 100));
    }
  }

  const paise = toPaise(amount);
  const left = Math.max(0, balance - paise);
  const valid = paise > 0 && paise <= balance;

  const save = () => {
    recordPayment(booking.id, { amountPaise: paise, milestoneId, method });
    if (receipt && booking.clientContact) {
      void whatsapp(
        booking.clientContact.phone,
        `Hi ${booking.clientContact.name}, we've received ${inr(paise)} by ${method} for ${booking.client}. ${left ? `Balance: ${inr(left)}.` : 'You are fully paid. Thank you!'}\n\n${STUDIO.owner} · ${STUDIO.name}`
      );
    }
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="headline" style={{ textAlign: 'center' }}>
        Record payment
      </Text>
      <View style={styles.amountRow}>
        <Text style={[styles.amount, { color: theme.text }]}>₹</Text>
        <TextInput
          value={grouped(amount)}
          onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ''))}
          keyboardType="number-pad"
          selectTextOnFocus
          style={[styles.amount, { color: theme.text, minWidth: 60, outlineStyle: 'none' } as object]}
        />
      </View>
      <Text variant="caption" tone={valid || !paise ? 'textSecondary' : 'alert'} style={{ textAlign: 'center' }}>
        {paise > balance ? `More than the ${inr(balance)} pending` : `${booking.client} · ${left ? `${inr(left)} left after this` : 'fully paid after this'}`}
      </Text>

      {unpaid.length ? (
        <>
          <Label>For</Label>
          <View style={styles.chips}>
            {unpaid.map((m) => (
              <Chip
                key={m.id}
                label={`${m.label} · ${inrShort(m.amountPaise)}`}
                on={m.id === milestoneId}
                onPress={() => {
                  setMilestoneId(m.id);
                  setAmount(String(m.amountPaise / 100));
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

      <List style={{ marginTop: Space.md }}>
        <ListRow title={<Text tone="textSecondary">Date</Text>} right={<Text variant="headline" style={{ fontSize: 14 }}>Today, {longDay(today).split(', ')[1] ?? longDay(today)}</Text>} />
        <ListRow last title={<Text>Send receipt on WhatsApp</Text>} right={<Toggle value={receipt} onChange={setReceipt} />} />
      </List>
      <Button title={valid ? `Record ${inr(paise)}` : 'Record payment'} disabled={!valid} onPress={save} style={{ marginTop: Space.lg }} />
    </Sheet>
  );
}

/** The reminder, shown before WhatsApp opens. Tone follows how late it is. */
export function ReminderSheet({ booking, visible, onClose }: { booking: Booking; visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const m = (booking.milestones ?? []).find((x) => !x.paidOn);
  const due = m?.due ?? booking.paymentDue;
  const autoTone: ReminderTone = !due ? 'friendly' : due < today ? 'overdue' : due === today ? 'today' : 'friendly';
  const contact = booking.clientContact;
  const amount = m?.amountPaise ?? booking.pricePaise - booking.paidPaise;
  const draft = (t: ReminderTone) =>
    reminderText({
      name: contact?.name ?? booking.client,
      amount: inr(amount),
      due: due ? longDay(due) : 'delivery',
      tone: t,
      what: `the ${booking.type.toLowerCase()} photography`,
      upi: STUDIO.upi,
      from: `${STUDIO.owner} · ${STUDIO.name}`,
    });
  const [tone, setToneState] = useState<ReminderTone>(autoTone);
  const [text, setText] = useState(() => draft(autoTone));
  // Picking a tone rewrites the message; edits to the text are kept until then.
  const setTone = (t: ReminderTone) => {
    setToneState(t);
    setText(draft(t));
  };
  const [opened, setOpened] = useState(visible);
  if (opened !== visible) {
    setOpened(visible);
    if (visible) setTone(autoTone);
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Payment reminder">
      {contact ? (
        <ListRow title={`${contact.name} · ${contact.role.toLowerCase()}`} subtitle={contact.phone} last />
      ) : (
        <Text tone="alert" variant="caption">
          No phone number for this client yet.
        </Text>
      )}
      <View style={[styles.chips, { marginBottom: Space.md }]}>
        <Chip label="Friendly" on={tone === 'friendly'} onPress={() => setTone('friendly')} />
        <Chip label="Due today" on={tone === 'today'} onPress={() => setTone('today')} />
        <Chip label="Overdue" on={tone === 'overdue'} onPress={() => setTone('overdue')} />
      </View>
      <View style={[styles.chat, { backgroundColor: theme.sunken }]}>
        <TextInput
          multiline
          value={text}
          onChangeText={setText}
          style={[Type.body, styles.bubble, { backgroundColor: theme.raised, color: theme.text, outlineStyle: 'none' } as object]}
        />
        <Text variant="caption" tone="textSecondary" style={{ textAlign: 'right', marginTop: 8, fontSize: 12 }}>
          Tap the message to edit
        </Text>
      </View>
      <Button
        title="Open in WhatsApp"
        icon={MessageCircle}
        disabled={!contact}
        style={{ marginTop: Space.lg }}
        onPress={() => {
          if (contact) void whatsapp(contact.phone, text);
          onClose();
        }}
      />
      <Text variant="caption" tone="textTertiary" style={{ textAlign: 'center', marginTop: 10 }}>
        Nothing is sent until you press send in WhatsApp.
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  amountRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 14 },
  amount: { fontFamily: Font.medium, fontSize: 44, letterSpacing: -1.6, lineHeight: 52, padding: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chat: { borderRadius: 20, padding: 14 },
  bubble: { borderRadius: 16, borderBottomRightRadius: 4, padding: 12, marginLeft: 24, lineHeight: 21, minHeight: 140, textAlignVertical: 'top' },
});
