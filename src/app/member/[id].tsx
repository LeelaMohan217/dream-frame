import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, MessageCircle, Phone, Plane, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/primitives';
import { Avatar, Button, DateBlock, Label, List, ListRow, RowIcon, Segmented, Sheet, Stat } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space, Type } from '@/constants/theme';
import { bookings, member, team, today, type Role } from '@/data/sample';
import { addAway, removeMember, setRole, useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { call, whatsapp } from '@/lib/contact';
import { time } from '@/lib/format';
import { tapped } from '@/lib/haptics';
import { addDays, allShoots } from '@/lib/schedule';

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

      <AwaySheet visible={awaySheet} onClose={() => setAwaySheet(false)} onSave={(from, to, reason) => addAway(m.id, from, to, reason)} />
      <Sheet visible={removing} onClose={() => setRemoving(false)} title={`Remove ${m.name.split(' ')[0]}?`} subtitle="They lose access straight away and come off every shoot they're assigned to. Their past work stays.">
        <View style={{ flexDirection: 'row', gap: Space.sm, marginTop: Space.lg }}>
          <Button title="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setRemoving(false)} />
          <Button
            title="Remove"
            style={{ flex: 1 }}
            onPress={() => {
              setRemoving(false);
              removeMember(m.id);
              router.back();
            }}
          />
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

/** Days away: a start date and a length, with a reason the owner sees. */
export function AwaySheet({ visible, onClose, onSave }: { visible: boolean; onClose: () => void; onSave: (from: string, to: string, reason: string) => void }) {
  const theme = useTheme();
  const [from, setFrom] = useState(addDays(today, 1));
  const [days, setDays] = useState(1);
  const [reason, setReason] = useState('');
  const step = (t: string, f: () => void) => (
    <Pressable onPress={() => { tapped(); f(); }} hitSlop={4} style={[styles.stepBtn, { backgroundColor: theme.raised, borderColor: theme.border }]}>
      <Text style={{ fontSize: 16 }}>{t}</Text>
    </Pressable>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title="Days away" subtitle="Shows on the Team grid; you'll be warned before anyone assigns a shoot then.">
      <List style={{ marginTop: Space.md }}>
        <ListRow
          title={<Text tone="textSecondary">From</Text>}
          right={<View style={styles.stepRow}>{step('−', () => setFrom((d) => (d > today ? addDays(d, -1) : d)))}<Text variant="headline" style={styles.stepVal}>{day(from)}</Text>{step('+', () => setFrom((d) => addDays(d, 1)))}</View>}
        />
        <ListRow
          title={<Text tone="textSecondary">For</Text>}
          right={<View style={styles.stepRow}>{step('−', () => setDays((n) => Math.max(1, n - 1)))}<Text variant="headline" style={styles.stepVal}>{days} day{days > 1 ? 's' : ''}</Text>{step('+', () => setDays((n) => n + 1))}</View>}
        />
        <ListRow
          last
          title={
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Reason (optional)"
              placeholderTextColor={theme.textTertiary}
              style={[Type.body, { color: theme.text, padding: 0, outlineStyle: 'none' } as object]}
            />
          }
        />
      </List>
      <Button
        title="Save"
        style={{ marginTop: Space.lg }}
        onPress={() => {
          onSave(from, addDays(from, days - 1), reason.trim() || 'Day off');
          setReason('');
          onClose();
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: 80 },
  top: { flexDirection: 'row', marginBottom: Space.sm },
  name: { fontFamily: Font.medium, fontSize: 23, letterSpacing: -0.6, marginTop: 10 },
  acts: { flexDirection: 'row', gap: Space.sm, marginTop: Space.lg },
  stats: { flexDirection: 'row', gap: Space.sm, marginTop: 14 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepVal: { fontSize: 14, minWidth: 100, textAlign: 'center' },
});
