import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, MessageCircle, Phone, Plane, Plus, Smartphone, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AwaySheet } from '@/components/sheets/away';
import { InviteSheet } from '@/components/sheets/invite';
import { MemberSheet, PayCrewSheet } from '@/components/sheets/ledger';
import { IconButton } from '@/components/ui/primitives';
import { Avatar, Button, DateBlock, Label, List, ListRow, RowIcon, Segmented, Stat } from '@/components/ui/kit';
import { ConfirmDelete } from '@/components/ui/confirm';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { booking as findBooking, bookings, crewPayments, member, team, today, type Role } from '@/data/sample';
import { addAway, removeMember, setRole, useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { call, whatsapp } from '@/lib/contact';
import { inr, time } from '@/lib/format';
import { memberPay } from '@/lib/ledger';
import { allShoots } from '@/lib/schedule';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const dd = (iso: string) => String(parse(iso).getDate());
const wk = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase();
const day = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const joined = (iso: string) => parse(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

/** One member: their shoots, days away and access. Only the owner opens this. */
export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useStudio();
  const theme = useTheme();
  const router = useRouter();
  const m = member(id);
  const [awaySheet, setAwaySheet] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [sheet, setSheet] = useState<'pay' | 'edit' | 'invite'>();

  if (!m) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text tone="textSecondary">No longer on the team.</Text>
      </SafeAreaView>
    );
  }

  const index = team.indexOf(m);
  const mine = allShoots(bookings).filter((s) => !s.tentative && s.fn.crew.includes(m.id));
  const upcoming = mine.filter((s) => s.fn.date >= today);
  const thisMonth = mine.filter((s) => s.fn.date.slice(0, 7) === today.slice(0, 7)).length;
  const ticks = bookings.flatMap((b) => b.functions.flatMap((f) => f.shots ?? []));
  const theirs = ticks.filter((s) => s.doneBy === m.id).length;
  const editing = bookings.flatMap((b) => (b.deliverables ?? []).filter((d) => d.editor === m.id && d.step !== 'delivered').map((d) => ({ b, d })));
  const away = m.away.filter((a) => a.to >= today);
  const pay = memberPay(m.id, bookings, crewPayments);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/team'))} />
        </View>
        <View style={{ alignItems: 'center' }}>
          <Avatar name={m.name} shade={index} size={68} />
          <Text style={styles.name}>{m.name}</Text>
          <Text variant="caption" tone="textSecondary">
            {m.role === 'editor' ? 'Editor' : 'Shooter'} · joined {joined(m.joined)}
          </Text>
        </View>
        <View style={styles.acts}>
          <Button title="Call" icon={Phone} variant="outline" style={{ flex: 1, height: 44 }} disabled={!m.phone} onPress={() => call(m.phone)} />
          <Button title="WhatsApp" icon={MessageCircle} variant="outline" style={{ flex: 1, height: 44 }} disabled={!m.phone} onPress={() => whatsapp(m.phone)} />
        </View>

        {!m.usesApp && m.role !== 'owner' ? (
          <View style={[styles.noApp, { backgroundColor: theme.surface }]}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Smartphone size={16} strokeWidth={1.7} color={theme.textSecondary} />
              <Text variant="caption" tone="textSecondary" style={{ flex: 1 }}>
                Doesn’t use the app. You assign and pay them here; they see nothing.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: Space.sm, marginTop: 12 }}>
              <Button title="Edit details" variant="outline" style={{ flex: 1, height: 40 }} onPress={() => setSheet('edit')} />
              <Button title="Invite to the app" style={{ flex: 1, height: 40 }} onPress={() => setSheet('invite')} />
            </View>
          </View>
        ) : null}

        <View style={styles.stats}>
          {m.role === 'editor' ? (
            <>
              <Stat label="In editing" value={String(editing.length)} />
              <Stat label="Delivered" value={String(bookings.flatMap((b) => b.deliverables ?? []).filter((d) => d.editor === m.id && d.step === 'delivered').length)} />
            </>
          ) : (
            <>
              <Stat label="This month" value={`${thisMonth} shoot${thisMonth === 1 ? '' : 's'}`} />
              <Stat label="Upcoming" value={String(upcoming.length)} />
              <Stat label="Shots ticked" value={String(theirs)} />
            </>
          )}
        </View>

        {m.role === 'editor' ? (
          <>
            <Label>Editing</Label>
            <List>
              {editing.length ? (
                editing.map(({ b, d }, i) => (
                  <ListRow key={b.id + d.id} last={i === editing.length - 1} chevron onPress={() => router.push(`/booking/${b.id}`)} title={`${b.client} · ${d.title}`} subtitle={d.progress ? `${d.progress.done} of ${d.progress.total} · due ${day(d.due)}` : `Due ${day(d.due)}`} />
                ))
              ) : (
                <ListRow last title={<Text tone="textSecondary">Nothing in editing</Text>} />
              )}
            </List>
          </>
        ) : (
          <>
            <Label>Upcoming shoots</Label>
            <List>
              {upcoming.length ? (
                upcoming.map((s, i) => (
                  <ListRow
                    key={s.fn.id}
                    last={i === upcoming.length - 1}
                    left={<DateBlock top={dd(s.fn.date)} bottom={wk(s.fn.date)} plain />}
                    title={`${s.booking.client} · ${s.fn.name}`}
                    subtitle={`${time(s.fn.start)} · ${s.fn.venue}`}
                    chevron
                    onPress={() => router.push(`/shoot/${s.fn.id}`)}
                  />
                ))
              ) : (
                <ListRow last title={<Text tone="textSecondary">No shoots coming up</Text>} />
              )}
            </List>
          </>
        )}

        {m.role !== 'owner' ? (
          <>
            <Label right={pay.owed > 0 ? `${inr(pay.owed)} owed` : pay.earned ? 'All paid' : undefined}>Pay</Label>
            <List>
              {pay.jobs.map((j) => (
                <ListRow
                  key={j.booking.id}
                  left={<RowIcon icon={Wallet} />}
                  title={j.booking.client}
                  subtitle={j.paidPaise >= j.feePaise ? `Fee ${inr(j.feePaise)} · paid` : `Fee ${inr(j.feePaise)} · paid ${inr(j.paidPaise)}`}
                  subtitleTone={j.paidPaise < j.feePaise ? 'alert' : 'textSecondary'}
                  right={
                    <Text variant="headline" style={{ fontSize: 14 }}>
                      {j.paidPaise >= j.feePaise ? 'Settled' : `${inr(j.feePaise - j.paidPaise)} due`}
                    </Text>
                  }
                  chevron
                  onPress={() => router.push({ pathname: '/booking/[id]', params: { id: j.booking.id, tab: 'payments' } })}
                />
              ))}
              {pay.jobs.length === 0 ? <ListRow title={<Text tone="textSecondary">No fees yet. Set them on a booking’s Money tab.</Text>} /> : null}
              <ListRow
                last
                left={<Plus size={16} strokeWidth={1.8} color={theme.textSecondary} />}
                title={<Text tone="textSecondary">Pay {m.name.split(' ')[0]}</Text>}
                onPress={() => setSheet('pay')}
              />
            </List>
            <View style={styles.stats}>
              <Stat label="Earned" value={inr(pay.earned)} />
              <Stat label="Paid" value={inr(pay.paid)} />
              <Stat label="Owed" value={inr(Math.max(pay.owed, 0))} />
            </View>
            {pay.owed < 0 ? (
              <Text variant="caption" tone="textSecondary" style={{ margin: 6 }}>
                Paid {inr(-pay.owed)} ahead of their fees, as an advance.
              </Text>
            ) : null}

            {pay.payments.length ? (
              <>
                <Label>Payments</Label>
                <List>
                  {pay.payments.map((p, i) => (
                    <ListRow
                      key={p.id}
                      last={i === pay.payments.length - 1}
                      title={inr(p.amountPaise)}
                      subtitle={[day(p.paidOn), p.method, p.booking ? findBooking(p.booking)?.client : (p.note ?? 'Advance')].filter(Boolean).join(' · ')}
                    />
                  ))}
                </List>
              </>
            ) : null}
          </>
        ) : null}

        <Label>Away</Label>
        <List>
          {away.map((a) => (
            <ListRow key={a.from} left={<RowIcon icon={Plane} />} title={a.from === a.to ? day(a.from) : `${day(a.from)} – ${day(a.to)}`} subtitle={a.reason} />
          ))}
          <ListRow last left={<Plus size={16} strokeWidth={1.8} color={theme.textSecondary} />} title={<Text tone="textSecondary">Add days away</Text>} onPress={() => setAwaySheet(true)} />
        </List>

        {m.role !== 'owner' ? (
          <>
            <Label>Access</Label>
            <List>
              <ListRow
                title={<Text tone="textSecondary">Role</Text>}
                right={
                  <Segmented
                    value={m.role}
                    onChange={(r: Role) => setRole(m.id, r)}
                    options={[
                      { value: 'shooter', label: 'Shooter' },
                      { value: 'editor', label: 'Editor' },
                    ]}
                  />
                }
              />
              <ListRow last title={<Text tone="alert">Remove from team</Text>} onPress={() => setRemoving(true)} />
            </List>
            <Text variant="caption" tone="textTertiary" style={{ margin: 6 }}>
              Shooters see only the shoots you assign them. Editors also see everything in editing. Neither ever sees prices or payments.
            </Text>
          </>
        ) : null}
      </ScrollView>

      <PayCrewSheet memberId={m.id} visible={sheet === 'pay'} onClose={() => setSheet(undefined)} />
      <MemberSheet memberId={m.id} visible={sheet === 'edit'} onClose={() => setSheet(undefined)} />
      <InviteSheet memberId={m.id} visible={sheet === 'invite'} onClose={() => setSheet(undefined)} />
      <AwaySheet visible={awaySheet} onClose={() => setAwaySheet(false)} onSave={(from, to, reason) => addAway(m.id, from, to, reason)} />
      <ConfirmDelete
        visible={removing}
        onClose={() => setRemoving(false)}
        title={`Remove ${m.name.split(' ')[0]} from the team?`}
        body={`${m.name} loses access straight away and comes off every shoot they’re assigned to. Their past work and pay history stay.`}
        action="Remove from team"
        done={`${m.name.split(' ')[0]} removed from the team`}
        onConfirm={() => {
          removeMember(m.id);
          router.back();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: 80 },
  top: { flexDirection: 'row', marginBottom: Space.sm },
  name: { fontFamily: Font.medium, fontSize: 23, lineHeight: 28, letterSpacing: -0.6, marginTop: 10 },
  acts: { flexDirection: 'row', gap: Space.sm, marginTop: Space.lg },
  stats: { flexDirection: 'row', gap: Space.sm, marginTop: 14 },
  noApp: { borderRadius: 18, padding: 14, marginTop: 14 },
});
