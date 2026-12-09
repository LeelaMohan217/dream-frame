import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check as CheckIcon, ChevronLeft, Copy, ListChecks, Navigation, Phone, Share2 } from 'lucide-react-native';
import { useState } from 'react';

import { CrewSheet } from '@/components/sheets/booking';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/primitives';
import { Avatar, Button, Check, InkCard, Label, List, ListRow, LiveTag, RoundIcon, Sheet, Tag } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space } from '@/constants/theme';
import { findFunction, member, memberName, team, today, type Fn } from '@/data/sample';
import { useStudio, wrapFunction } from '@/data/store';
import { useMe } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';
import { call, directions } from '@/lib/contact';
import { shootCountdown, time } from '@/lib/format';
import { tapped } from '@/lib/haptics';
import { minutes } from '@/lib/schedule';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const longDay = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const short = (hhmm: string) => time(hhmm).replace(/ [AP]M$/, '');

/** Plain-text call sheet for sharing to the crew's WhatsApp group. */
function asText(client: string, fn: Fn) {
  const lines = [
    `${client} · ${fn.name}`,
    `${longDay(fn.date)} · ${time(fn.start)} – ${time(fn.end)}`,
    fn.callTime ? `Crew call ${time(fn.callTime)}` : '',
    `${fn.venue}${fn.address ? `, ${fn.address}` : ''}${fn.parking ? ` (parking: ${fn.parking})` : ''}`,
    fn.dress ? `Dress: ${fn.dress}` : '',
    '',
    ...(fn.runOfShow ?? []).map((m) => `${time(m.time)}  ${m.title}`),
    '',
    ...fn.crew.map((c) => `${memberName(c)}${fn.jobs?.[c] ? ` · ${fn.jobs[c]}` : ''}`),
    ...(fn.notes ?? []).map((n) => `• ${n.text}`),
  ];
  return lines.filter((l, i, xs) => l !== '' || xs[i - 1] !== '').join('\n').trim();
}

export default function CallSheetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useStudio();
  const { owner, visible } = useMe();
  // Shooters open only the shoots they're crewed on (their scoped bookings).
  const found = owner ? findFunction(id) : (() => {
    const b = visible.find((x) => x.functions.some((f) => f.id === id));
    return b ? { booking: b, fn: b.functions.find((f) => f.id === id)! } : undefined;
  })();
  const [crewing, setCrewing] = useState(false);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [wrap, setWrap] = useState(found?.fn.wrap);
  const [wrapping, setWrapping] = useState(false);

  if (!found) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text tone="textSecondary">This shoot no longer exists.</Text>
      </SafeAreaView>
    );
  }
  const { booking: b, fn } = found;

  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const over = fn.date < today || (fn.date === today && minutes(fn.end) <= nowMins);
  const countdown = shootCountdown(fn.date, fn.start, fn.end, today, nowMins);
  const index = b.functions.indexOf(fn) + 1;
  const shots = fn.shots ?? [];
  const shotsDone = shots.filter((s) => s.doneBy).length;

  // The run-of-show step happening now: the last one that has started.
  const ros = fn.runOfShow ?? [];
  const curIdx = fn.date === today ? ros.reduce((acc, m, i) => (minutes(m.time) <= nowMins ? i : acc), -1) : -1;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Text variant="headline" style={{ flex: 1, textAlign: 'center' }}>
          Call sheet
        </Text>
        <IconButton icon={Share2} label="Share call sheet" onPress={() => Share.share({ message: asText(b.client, fn) })} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 120 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <InkCard>
          <View style={styles.heroTop}>
            <View style={[styles.badge]}>
              {countdown.live ? <View style={[styles.liveDot, { backgroundColor: theme.onInk }]} /> : null}
              <Text variant="micro" style={{ color: theme.onInk }}>
                {wrap ? 'Shot' : over ? 'Finished' : countdown.label}
              </Text>
            </View>
            <Text variant="caption" style={{ color: theme.onInk, opacity: 0.6 }}>
              {longDay(fn.date)}
            </Text>
          </View>
          <Text style={[styles.heroTitle, { color: theme.onInk }]}>{fn.name}</Text>
          <Pressable onPress={() => router.push(`/booking/${b.id}`)}>
            <Text style={{ color: theme.onInk, opacity: 0.6, fontSize: 13.5 }}>
              {b.client}
              {b.functions.length > 1 ? ` · function ${index} of ${b.functions.length}` : ''}
            </Text>
          </Pressable>
          <View style={[styles.hgrid, { borderTopColor: 'rgba(127,127,127,0.35)' }]}>
            {fn.callTime ? <Fact label="Crew call" value={time(fn.callTime)} /> : null}
            <Fact label="Shoot" value={`${short(fn.start)} – ${short(fn.end)}`} />
            {fn.dress ? <Fact label="Dress" value={fn.dress.split(',')[0]} /> : null}
          </View>
        </InkCard>

        {wrap ? (
          <View style={[styles.wrapped, { backgroundColor: theme.surface }]}>
            <CheckIcon size={16} strokeWidth={2} color={theme.text} />
            <Text variant="caption" style={{ flex: 1 }}>
              Shot · {wrap.cards} cards · {wrap.backedUp ? 'backed up' : 'backup pending'}
              {wrap.editor ? ` · with ${memberName(wrap.editor).split(' ')[0]}` : ''}
            </Text>
          </View>
        ) : null}

        <Label>Venue</Label>
        <List>
          <ListRow title={fn.venue} subtitle={[fn.address, fn.parking && `Park at ${fn.parking.toLowerCase()}`].filter(Boolean).join(' · ') || b.city} last />
          <View style={styles.venueBtns}>
            <Button title="Directions" icon={Navigation} size="sm" onPress={() => directions(`${fn.venue}, ${fn.address ?? b.city}`)} style={{ alignSelf: 'flex-start' }} />
            <Button
              title="Copy address"
              icon={Copy}
              size="sm"
              variant="outline"
              onPress={() => Clipboard.setStringAsync(`${fn.venue}, ${fn.address ?? b.city}`)}
              style={{ alignSelf: 'flex-start' }}
            />
          </View>
        </List>

        {ros.length ? (
          <>
            <Label>Run of show</Label>
            <List>
              {ros.map((m, i) => {
                const done = fn.date < today || (curIdx > i);
                const cur = i === curIdx && !over;
                return (
                  <View key={m.time + m.title} style={[styles.ros, i < ros.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]}>
                    <View style={[styles.rosDot, { backgroundColor: cur ? theme.ink : done ? theme.textTertiary : theme.track }]} />
                    <Text variant="caption" style={{ width: 64, color: done ? theme.textTertiary : theme.textSecondary }}>
                      {time(m.time)}
                    </Text>
                    <Text style={{ flex: 1, fontSize: 14, fontFamily: cur ? Font.medium : Font.regular, color: done ? theme.textTertiary : theme.text }}>{m.title}</Text>
                    {cur ? <LiveTag /> : null}
                  </View>
                );
              })}
            </List>
          </>
        ) : null}

        <Label right={String(fn.crew.length)}>Crew</Label>
        {fn.crew.length ? (
          <List>
            {fn.crew.map((c, i) => {
              const m = member(c);
              return (
                <ListRow
                  key={c}
                  last={i === fn.crew.length - 1}
                  left={<Avatar name={memberName(c)} shade={i} />}
                  title={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text variant="headline" style={{ fontSize: 14 }}>
                        {memberName(c)}
                      </Text>
                      {fn.lead === c ? <Tag label="Lead" /> : null}
                    </View>
                  }
                  subtitle={fn.jobs?.[c] ?? (m?.role === 'editor' ? 'Editor' : 'Photo')}
                  right={m ? <RoundIcon icon={Phone} label={`Call ${m.name}`} onPress={() => call(m.phone)} /> : null}
                />
              );
            })}
          </List>
        ) : (
          <List>
            <ListRow last title="No crew yet" subtitle="Assign people so they get this call sheet" subtitleTone="alert" right={owner ? <Button title="Assign" size="sm" onPress={() => setCrewing(true)} /> : undefined} />
          </List>
        )}

        {owner ? <View style={styles.editRow}>
          {fn.crew.length ? <Button title="Change crew" size="sm" variant="outline" onPress={() => setCrewing(true)} /> : null}
          <Button title="Edit details" size="sm" variant="outline" onPress={() => router.push({ pathname: '/function/[id]', params: { id: fn.id, booking: b.id } })} />
        </View> : null}

        {fn.contacts?.length ? (
          <>
            <Label>On the day</Label>
            <List>
              {fn.contacts.map((c, i) => (
                <ListRow
                  key={c.name}
                  last={i === fn.contacts!.length - 1}
                  title={`${c.name} · ${c.role.split(' · ')[0].toLowerCase()}`}
                  subtitle={c.role.split(' · ')[1] ?? c.phone}
                  right={<RoundIcon icon={Phone} label={`Call ${c.name}`} onPress={() => call(c.phone)} />}
                />
              ))}
            </List>
          </>
        ) : null}

        {fn.gear?.length ? (
          <>
            <Label>Gear</Label>
            <View style={[styles.gear, { backgroundColor: theme.surface }]}>
              {fn.gear.map((g) => (
                <View key={g} style={[styles.g, { backgroundColor: theme.raised, borderColor: theme.border }]}>
                  <Text style={{ fontSize: 12.5 }}>{g}</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {fn.notes?.length ? (
          <>
            <Label>Notes</Label>
            <List>
              {fn.notes.map((n, i) => (
                <View key={n.text} style={[styles.noteRow, i < fn.notes!.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]}>
                  <View style={[styles.noteDot, { backgroundColor: n.important ? theme.alert : theme.ink }]} />
                  <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>{n.text}</Text>
                </View>
              ))}
            </List>
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 16) + 10, backgroundColor: theme.background }]}>
        <Button
          title={shots.length ? `Shot list ${shotsDone}/${shots.length}` : 'Shot list'}
          icon={ListChecks}
          variant="outline"
          style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id, tab: 'shots' } })}
        />
        {wrap ? (
          <Button title="Wrap-up" icon={CheckIcon} variant="outline" style={{ flex: 1 }} onPress={() => setWrapping(true)} />
        ) : (
          <Button title="Mark as shot" icon={CheckIcon} style={{ flex: 1 }} onPress={() => setWrapping(true)} disabled={fn.date > today || (fn.date === today && nowMins < minutes(fn.start))} />
        )}
      </View>

      <CrewSheet booking={b} fn={fn} visible={crewing} onClose={() => setCrewing(false)} />
      <WrapUp
        visible={wrapping}
        fn={fn}
        initial={wrap}
        onClose={() => setWrapping(false)}
        onDone={(w) => {
          setWrap(w);
          setWrapping(false);
          wrapFunction(fn.id, w);
        }}
      />
    </SafeAreaView>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text variant="micro" style={{ color: theme.onInk, opacity: 0.55, fontFamily: Font.regular }}>
        {label}
      </Text>
      <Text variant="headline" style={{ color: theme.onInk, marginTop: 2 }}>
        {value}
      </Text>
    </View>
  );
}

/**
 * "Mark as shot": the three things that stop footage getting lost, then the
 * hand-off to an editor. The button stays disabled until the backup is ticked.
 */
function WrapUp({
  visible,
  fn,
  initial,
  onClose,
  onDone,
}: {
  visible: boolean;
  fn: Fn;
  initial?: Fn['wrap'];
  onClose: () => void;
  onDone: (w: NonNullable<Fn['wrap']>) => void;
}) {
  const theme = useTheme();
  const shots = fn.shots ?? [];
  const done = shots.filter((s) => s.doneBy).length;
  const editors = team.filter((m) => m.role === 'editor');
  const [cards, setCards] = useState(initial?.cards ?? 4);
  const [backedUp, setBackedUp] = useState(initial?.backedUp ?? false);
  const [editor, setEditor] = useState<string | undefined>(initial?.editor ?? editors[0]?.id);

  return (
    <Sheet visible={visible} onClose={onClose} title={`Wrap up ${fn.name}`} subtitle={`${longDay(fn.date)} · ${time(fn.start)} – ${time(fn.end)}`}>
      <List style={{ marginTop: Space.md }}>
        <ListRow left={<Check on={shots.length === 0 || done === shots.length} />} title="Shot list" subtitle={shots.length ? `${done} of ${shots.length} ticked` : 'No list for this function'} />
        <ListRow left={<Check on={cards > 0} />} title="Cards used">
          <View style={[styles.stepper, { borderColor: theme.border }]}>
            <Pressable onPress={() => { tapped(); setCards((c) => Math.max(0, c - 1)); }} style={[styles.stepBtn, { backgroundColor: theme.raised }]}>
              <Text style={{ fontSize: 16 }}>−</Text>
            </Pressable>
            <Text style={[styles.stepVal, { backgroundColor: theme.raised }]}>{cards}</Text>
            <Pressable onPress={() => { tapped(); setCards((c) => c + 1); }} style={[styles.stepBtn, { backgroundColor: theme.raised }]}>
              <Text style={{ fontSize: 16 }}>+</Text>
            </Pressable>
          </View>
        </ListRow>
        <ListRow left={<Check on={backedUp} square onPress={() => setBackedUp((x) => !x)} />} title="Backed up to two drives" subtitle="Don't format the cards until this is ticked" onPress={() => setBackedUp((x) => !x)} />
        <ListRow last left={<Check on={!!editor} />} title="Hand to editor">
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {editors.map((m) => (
              <Pressable
                key={m.id}
                onPress={() => { tapped(); setEditor(editor === m.id ? undefined : m.id); }}
                style={[styles.editor, { borderColor: editor === m.id ? theme.ink : theme.border, backgroundColor: theme.raised }]}>
                <Avatar name={m.name} size={24} shade={1} />
                <Text variant="headline" style={{ fontSize: 13.5 }}>
                  {m.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </ListRow>
      </List>
      <View style={{ flexDirection: 'row', gap: Space.sm, marginTop: Space.lg }}>
        <Button title="Later" variant="outline" style={{ flex: 0.6 }} onPress={onClose} />
        <Button title="Mark as shot" style={{ flex: 1 }} disabled={!backedUp} onPress={() => onDone({ cards, backedUp, editor })} />
      </View>
      {!backedUp ? (
        <Text variant="caption" tone="textSecondary" style={{ textAlign: 'center', marginTop: 10 }}>
          Tick the backup to finish
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.md },
  content: { paddingHorizontal: Space.xl },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: 'rgba(127,127,127,0.3)' },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  heroTitle: { fontFamily: Font.medium, fontSize: 24, lineHeight: 28, letterSpacing: -0.7 },
  hgrid: { flexDirection: 'row', marginTop: Space.lg, paddingTop: Space.md, borderTopWidth: StyleSheet.hairlineWidth },
  wrapped: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: Radius.md, padding: Space.md, marginTop: Space.sm },
  editRow: { flexDirection: 'row', gap: 6, marginTop: Space.sm },
  venueBtns: { flexDirection: 'row', gap: 6, paddingBottom: Space.md },
  ros: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 10 },
  rosDot: { width: 7, height: 7, borderRadius: 4 },
  gear: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, borderRadius: 20, padding: 14 },
  g: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: Radius.pill, borderWidth: StyleSheet.hairlineWidth },
  noteRow: { flexDirection: 'row', gap: 10, paddingVertical: 11 },
  noteDot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: Space.sm, paddingHorizontal: Space.xl, paddingTop: Space.md },
  stepper: { flexDirection: 'row', marginTop: 8, alignSelf: 'flex-start', borderRadius: Radius.pill, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  stepBtn: { width: 36, height: 32, alignItems: 'center', justifyContent: 'center' },
  stepVal: { width: 44, height: 32, textAlign: 'center', lineHeight: 32, fontFamily: Font.medium },
  editor: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1, paddingVertical: 7, paddingHorizontal: 10 },
});
