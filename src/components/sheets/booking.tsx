import { Link as LinkIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { STUDIO, grouped, toPaise } from '@/components/sheets/money';
import { Button, Check, Chip, Label, List, ListRow, Sheet, Toggle } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { bookings, memberName, packages, team, today, type Booking, type Deliverable, type Fn, type Milestone } from '@/data/sample';
import { assignCrew, confirmBooking, markDelivered } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { splitAmounts } from '@/lib/ledger';
import { whatsapp } from '@/lib/contact';
import { daysBetween, inr, time } from '@/lib/format';
import { allShoots, dayState, isAway, minutes } from '@/lib/schedule';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const longDay = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const JOBS = ['Lead', 'Photo', 'Video'] as const;

/**
 * Assign crew to one function. People free that day come first; anyone away
 * or on an overlapping shoot is listed with the reason and can still be picked.
 */
export function CrewSheet({ booking, fn, visible, onClose }: { booking: Booking; fn: Fn; visible: boolean; onClose: () => void }) {
  const current = () => Object.fromEntries(fn.crew.map((c) => [c, fn.lead === c ? 'Lead' : fn.jobs?.[c]?.startsWith('Video') ? 'Video' : 'Photo'])) as Record<string, (typeof JOBS)[number]>;
  const [picked, setPicked] = useState(current);
  // Start from the saved crew each time the sheet opens (set during render, not in an effect).
  const [opened, setOpened] = useState(visible);
  if (opened !== visible) {
    setOpened(visible);
    if (visible) setPicked(current());
  }

  const shoots = allShoots(bookings).filter((s) => s.fn.id !== fn.id);
  const overlapping = (id: string) =>
    shoots.find((s) => !s.tentative && s.fn.date === fn.date && s.fn.crew.includes(id) && minutes(s.fn.start) < minutes(fn.end) && minutes(fn.start) < minutes(s.fn.end));
  const sameDay = (id: string) => shoots.filter((s) => !s.tentative && s.fn.crew.includes(id) && Math.abs(daysBetween(s.fn.date, fn.date)) <= 1);
  const weekCount = (id: string) => shoots.filter((s) => !s.tentative && s.fn.crew.includes(id) && Math.abs(daysBetween(s.fn.date, fn.date)) < 7).length;

  const shooters = team.filter((m) => m.role !== 'editor');
  const free = shooters.filter((m) => !isAway(m, fn.date) && !overlapping(m.id));
  const notFree = shooters.filter((m) => !free.includes(m));
  const editors = team.filter((m) => m.role === 'editor');

  const why = (id: string) => {
    const m = team.find((x) => x.id === id)!;
    if (isAway(m, fn.date)) return `Away · ${m.away.find((a) => a.from <= fn.date && fn.date <= a.to)?.reason ?? 'day off'}`;
    const o = overlapping(id);
    if (o) return `Shooting ${o.booking.client} · ${time(o.fn.start)} – ${time(o.fn.end)}`;
    const near = sameDay(id)[0];
    if (near) return near.fn.date === fn.date ? `Also shooting ${near.booking.client} that day` : `Shooting the day ${near.fn.date < fn.date ? 'before' : 'after'} till ${time(near.fn.end)}`;
    const n = weekCount(id);
    return n ? `${n} other shoot${n > 1 ? 's' : ''} this week` : 'Nothing else that week';
  };

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = { ...p };
      if (n[id]) delete n[id];
      else n[id] = Object.values(n).includes('Lead') ? 'Photo' : 'Lead';
      return n;
    });

  const ids = Object.keys(picked);
  const save = () => {
    const jobs = Object.fromEntries(ids.map((id) => [id, picked[id] === 'Lead' ? 'Photo · lead' : picked[id]]));
    assignCrew(fn.id, ids, jobs, ids.find((id) => picked[id] === 'Lead'));
    onClose();
  };

  const row = (m: (typeof team)[number], i: number, list: typeof team, dim?: boolean) => (
    <ListRow
      key={m.id}
      last={i === list.length - 1}
      dim={dim && !picked[m.id]}
      onPress={() => toggle(m.id)}
      left={<Check on={!!picked[m.id]} />}
      title={m.name}
      subtitle={why(m.id)}
      subtitleTone={dim ? 'alert' : 'textSecondary'}
      right={
        <Text variant="micro" tone={dayState(m, fn.date, allShoots(bookings)) === 'away' ? 'alert' : 'text'}>
          {dim ? '' : '○ Free'}
        </Text>
      }>
      {picked[m.id] ? (
        <View style={styles.jobs}>
          {JOBS.map((j) => (
            <Chip key={j} small label={j} on={picked[m.id] === j} onPress={() => setPicked((p) => ({ ...p, [m.id]: j }))} />
          ))}
        </View>
      ) : null}
    </ListRow>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={booking.client} subtitle={`${fn.name} · ${longDay(fn.date)} · ${time(fn.start)} – ${time(fn.end)} · ${booking.city}`}>
      <Label>Free that day</Label>
      {free.length ? <List>{free.map((m, i) => row(m, i, free))}</List> : <Text tone="textSecondary">No one is free. Check Not free below.</Text>}
      {notFree.length ? (
        <>
          <Label>Not free</Label>
          <List>{notFree.map((m, i) => row(m, i, notFree, true))}</List>
        </>
      ) : null}
      {editors.length ? (
        <>
          <Label right="rarely on shoots">Editors</Label>
          <List>{editors.map((m, i) => row(m, i, editors))}</List>
        </>
      ) : null}
      <Button title={ids.length ? `Assign ${ids.length} · notify them` : 'Pick at least one person'} disabled={!ids.length} onPress={save} style={{ marginTop: Space.lg }} />
    </Sheet>
  );
}

/** Inquiry → booking: a package fills price and split, and the advance is recorded. */
export function ConfirmSheet({ booking, visible, onClose }: { booking: Booking; visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const fits = packages.filter((p) => (booking.functions.length > 1 ? p.id.startsWith('wed') : true));
  const [pkgId, setPkgId] = useState<string | 'custom'>(fits[fits.length - 1]?.id ?? 'custom');
  const pkg = packages.find((p) => p.id === pkgId);
  const split = pkg?.split ?? [
    { label: 'Advance', pct: 50 },
    { label: 'Delivery', pct: 50 },
  ];
  // The quote in the inquiry wins over the package's list price; either way the owner can type the agreed price.
  const suggested = booking.pricePaise || pkg?.pricePaise || 0;
  const [priceText, setPriceText] = useState(suggested ? String(suggested / 100) : '');
  const [lastSuggested, setLastSuggested] = useState(suggested);
  if (lastSuggested !== suggested) {
    setLastSuggested(suggested);
    setPriceText(suggested ? String(suggested / 100) : '');
  }
  const price = toPaise(priceText);
  // Whole rupees, the last part taking the remainder: what the database will save.
  const amounts = splitAmounts(price, split);
  const advanceDefault = amounts[0];
  const [advance, setAdvance] = useState(String(advanceDefault / 100));
  const [method, setMethod] = useState<NonNullable<Milestone['method']>>('UPI');
  const [notify, setNotify] = useState(true);
  // A different package changes the suggested advance.
  const [lastDefault, setLastDefault] = useState(advanceDefault);
  if (lastDefault !== advanceDefault) {
    setLastDefault(advanceDefault);
    setAdvance(String(advanceDefault / 100));
  }

  const fn = booking.functions[0];
  const confirm = () => {
    confirmBooking(booking.id, { pricePaise: price, split, advancePaise: toPaise(advance), method });
    if (notify && booking.clientContact)
      void whatsapp(
        booking.clientContact.phone,
        `Hi ${booking.clientContact.name}, your booking with ${STUDIO.name} is confirmed for ${longDay(fn.date)}, ${time(fn.start)}. We've received the advance of ${inr(toPaise(advance))}. Looking forward to it!\n\n${STUDIO.owner}`
      );
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Confirm booking" subtitle={`${booking.client} · ${booking.type} · ${longDay(fn.date)} · ${time(fn.start)} – ${time(fn.end)}`}>
      <Label>Package</Label>
      <View style={styles.chips}>
        {fits.map((p) => (
          <Chip key={p.id} label={p.name} on={p.id === pkgId} onPress={() => setPkgId(p.id)} />
        ))}
        <Chip label="Custom" dashed={pkgId !== 'custom'} on={pkgId === 'custom'} onPress={() => setPkgId('custom')} />
      </View>
      <View style={[styles.sum, { backgroundColor: theme.surface }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" tone="textSecondary">
            Price
          </Text>
          {pkg && pkg.pricePaise !== price ? (
            <Text variant="caption" tone="textSecondary" style={{ textDecorationLine: 'line-through' }}>
              {inr(pkg.pricePaise)}
            </Text>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={styles.big}>₹</Text>
          <TextInput
            value={grouped(priceText)}
            onChangeText={(t) => setPriceText(t.replace(/[^\d.]/g, ''))}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={theme.textTertiary}
            accessibilityLabel="Agreed price in rupees"
            style={[styles.big, { flex: 1, color: theme.text, padding: 0, outlineStyle: 'none' } as object]}
          />
        </View>
        <Text variant="caption" tone="textSecondary">
          {!price
            ? 'Type the price you agreed with the client'
            : price === booking.pricePaise
              ? 'As quoted in the inquiry · tap to change'
              : pkg && price === pkg.pricePaise
                ? `${pkg.name} price · tap to change`
                : 'Agreed price'}
        </Text>
        <View style={styles.split}>
          {split.map((s, i) => (
            <View key={s.label} style={{ flex: s.pct, height: 6, borderRadius: 3, backgroundColor: i === 0 ? theme.ink : theme.track }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {split.map((s, i) => (
            <Text key={s.label} variant="micro" tone="textSecondary" style={{ fontFamily: Font.regular }}>
              {s.label} {inr(amounts[i])}
            </Text>
          ))}
        </View>
      </View>
      <Label>Advance received</Label>
      <List>
        <ListRow
          title={<Text tone="textSecondary">Amount (₹)</Text>}
          right={
            <TextInput
              value={grouped(advance)}
              onChangeText={(t) => setAdvance(t.replace(/[^\d.]/g, ''))}
              keyboardType="number-pad"
              style={[Type.headline, { color: theme.text, textAlign: 'right', minWidth: 100, padding: 0, outlineStyle: 'none' } as object]}
            />
          }
        />
        <ListRow title={<Text tone="textSecondary">Paid by</Text>} right={<View style={styles.chips}>{(['UPI', 'Cash'] as const).map((m) => <Chip key={m} small label={m} on={method === m} onPress={() => setMethod(m)} />)}</View>} />
        <ListRow last title={<Text>Send confirmation on WhatsApp</Text>} right={<Toggle value={notify} onChange={setNotify} />} />
      </List>
      <Text variant="caption" tone="textTertiary" style={{ marginTop: 8, marginHorizontal: 4 }}>
        Crew can be assigned after confirming. Until then the date shows as tentative on the calendar.
      </Text>
      <Button title={price ? 'Confirm booking' : 'Enter the price to confirm'} onPress={confirm} disabled={!price} style={{ marginTop: Space.lg }} />
    </Sheet>
  );
}

/** The last step of a job: gallery link out to the client, balance asked for if due. */
export function DeliverSheet({ booking, deliverable, visible, onClose }: { booking: Booking; deliverable: Deliverable; visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const [link, setLink] = useState('');
  const [send, setSend] = useState(true);
  const balance = booking.pricePaise - booking.paidPaise;
  const late = booking.paymentDue && booking.paymentDue < today;
  const [ask, setAsk] = useState(balance > 0);

  const deliver = () => {
    markDelivered(booking.id, deliverable.id, ask);
    if (send && booking.clientContact) {
      void whatsapp(
        booking.clientContact.phone,
        `Hi ${booking.clientContact.name}, your ${deliverable.title.toLowerCase()} ${deliverable.title.endsWith('s') ? 'are' : 'is'} ready: ${link}\n\nThank you for choosing ${STUDIO.name}!${ask && balance > 0 ? `\n\nThe balance of ${inr(balance)} is now due. UPI: ${STUDIO.upi}` : ''}\n\n${STUDIO.owner}`
      );
    }
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`Deliver ${deliverable.title.toLowerCase()}`}
      subtitle={`${booking.client} · ${deliverable.detail}${deliverable.editor ? ` · edited by ${memberName(deliverable.editor).split(' ')[0]}` : ''}`}>
      <View style={[styles.link, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <LinkIcon size={16} strokeWidth={1.7} color={theme.textSecondary} />
        <TextInput
          value={link}
          onChangeText={setLink}
          autoCapitalize="none"
          keyboardType="url"
          placeholder="Paste the gallery link"
          placeholderTextColor={theme.textTertiary}
          style={[Type.body, { flex: 1, color: theme.text, padding: 0, outlineStyle: 'none' } as object]}
        />
      </View>
      <List style={{ marginTop: Space.md }}>
        <ListRow title={<Text>Send to client on WhatsApp</Text>} right={<Toggle value={send} onChange={setSend} />} last={balance <= 0} />
        {balance > 0 ? (
          <ListRow
            last
            title={<Text>Ask for the balance</Text>}
            subtitle={`${inr(balance)}${late ? ` · overdue ${daysBetween(booking.paymentDue!, today)} days` : ''}`}
            subtitleTone={late ? 'alert' : 'textSecondary'}
            right={<Toggle value={ask} onChange={setAsk} />}
          />
        ) : null}
      </List>
      {balance > 0 ? (
        <Text variant="caption" tone="textTertiary" style={{ marginTop: 8, marginHorizontal: 4 }}>
          Only you see the balance line. Editors see “Delivered” and nothing about money.
        </Text>
      ) : null}
      <Button title="Mark delivered" disabled={send && !link.trim()} onPress={deliver} style={{ marginTop: Space.lg }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  jobs: { flexDirection: 'row', gap: 5, marginTop: 8 },
  sum: { borderRadius: 20, padding: 14, marginTop: 10 },
  big: { fontFamily: Font.medium, fontSize: 28, letterSpacing: -1, lineHeight: 34 },
  split: { flexDirection: 'row', gap: 2, marginTop: 10, marginBottom: 6 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: Radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, marginTop: Space.md },
});
