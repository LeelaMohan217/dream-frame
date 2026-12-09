import { useRouter } from 'expo-router';
import { UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { InviteSheet } from '@/components/sheets/invite';
import { IconButton } from '@/components/ui/primitives';
import { Avatar, Button, InkCard, Label, List, ListRow, Tag } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { bookings, joinRequests, team, today, type Member } from '@/data/sample';
import { answerJoin, useStudio } from '@/data/store';
import { useMe } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';
import { allShoots, dayState, weekOf } from '@/lib/schedule';

const ROLE: Record<Member['role'], string> = { owner: 'Owner', shooter: 'Shooter', editor: 'Editor' };
const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const short = (iso: string) => parse(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const wd = (iso: string) => parse(iso).toLocaleDateString('en-IN', { weekday: 'short' });

export default function TeamScreen() {
  const ME = useMe().member?.id;
  useStudio();
  const theme = useTheme();
  const router = useRouter();
  const [inviting, setInviting] = useState(false);

  const shoots = allShoots(bookings);
  const week = weekOf(today);
  const onShoots = team.filter((m) => m.role !== 'editor');

  /** "2 shoots this week · away Thu–Fri" */
  const summary = (m: Member) => {
    if (m.role === 'editor') {
      const jobs = bookings.flatMap((b) => b.deliverables ?? []).filter((d) => d.editor === m.id && d.step !== 'delivered').length;
      return jobs ? `${jobs} job${jobs > 1 ? 's' : ''} in editing` : 'Nothing in editing';
    }
    const n = shoots.filter((s) => !s.tentative && week.includes(s.fn.date) && s.fn.crew.includes(m.id)).length;
    const away = m.away.find((a) => a.to >= week[0] && a.from <= week[6]);
    return [`${n} shoot${n === 1 ? '' : 's'} this week`, away && `away ${wd(away.from)}${away.from !== away.to ? `–${wd(away.to)}` : ''}`].filter(Boolean).join(' · ');
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" tone="textSecondary">
              Dream Frame Studio
            </Text>
            <Text variant="largeTitle">Team</Text>
          </View>
          <IconButton icon={UserPlus} label="Invite" onPress={() => setInviting(true)} />
        </View>

        {joinRequests.map((r) => (
          <InkCard key={r.id} style={{ marginBottom: Space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
              <View style={[styles.reqAv]}>
                <Text style={{ color: theme.onInk, fontFamily: Font.medium }}>{r.name[0]}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="headline" style={{ color: theme.onInk }}>
                  {r.name} wants to join
                </Text>
                <Text variant="caption" style={{ color: theme.onInk, opacity: 0.6 }}>
                  As {r.role} · used your code {r.requestedOn === today ? 'today' : short(r.requestedOn)}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: Space.sm, marginTop: Space.md }}>
              <Button title="Decline" variant="outline" fg={theme.onInk} style={[styles.reqBtn, { backgroundColor: 'transparent', borderColor: 'rgba(127,127,127,0.5)' }]} onPress={() => answerJoin(r.id, false)} />
              <Button title="Approve" fg={theme.ink} style={[styles.reqBtn, { backgroundColor: theme.onInk }]} onPress={() => answerJoin(r.id, true)} />
            </View>
          </InkCard>
        ))}

        <Label right={`${short(week[0])} – ${short(week[6])}`}>This week</Label>
        <View style={[styles.grid, { backgroundColor: theme.surface }]}>
          <View style={styles.gridRow}>
            <View style={styles.who} />
            {week.map((d) => (
              <Text key={d} style={[styles.head, { color: d === today ? theme.text : theme.textTertiary, fontFamily: d === today ? Font.semibold : Font.regular }]}>
                {wd(d)[0]}
              </Text>
            ))}
          </View>
          {onShoots.map((m) => (
            <View key={m.id} style={styles.gridRow}>
              <Text variant="headline" style={[styles.who, { fontSize: 13 }]} numberOfLines={1}>
                {m.name.split(' ')[0]}
              </Text>
              {week.map((d) => {
                const st = dayState(m, d, shoots);
                return (
                  <View key={d} style={styles.cellWrap}>
                    <View
                      style={[
                        styles.cell,
                        st === 'busy'
                          ? { backgroundColor: theme.ink, borderColor: theme.ink }
                          : st === 'away'
                            ? { backgroundColor: theme.sunken, borderColor: theme.textTertiary, borderStyle: 'dashed' }
                            : { backgroundColor: theme.raised, borderColor: theme.border },
                      ]}>
                      {st === 'away' ? <Text style={{ fontSize: 10, color: theme.textTertiary }}>✕</Text> : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ))}
          <View style={styles.key}>
            <Key fill={theme.ink} label="Shooting" />
            <Key fill={theme.raised} border={theme.border} label="Free" />
            <Key fill={theme.sunken} border={theme.textTertiary} label="Away" />
          </View>
        </View>

        <Label right={String(team.length)}>Members</Label>
        <List>
          {team.map((m, i) => (
            <ListRow
              key={m.id}
              last={i === team.length - 1}
              left={<Avatar name={m.name} shade={i} />}
              title={
                <Text variant="headline" style={{ fontSize: 14 }}>
                  {m.name}
                  {m.id === ME ? <Text tone="textTertiary" style={{ fontFamily: Font.regular }}> · you</Text> : null}
                </Text>
              }
              subtitle={summary(m)}
              right={<Tag label={ROLE[m.role]} />}
              chevron={m.id !== ME}
              onPress={m.id !== ME ? () => router.push(`/member/${m.id}`) : undefined}
            />
          ))}
        </List>
      </ScrollView>
      <InviteSheet visible={inviting} onClose={() => setInviting(false)} />
    </SafeAreaView>
  );
}

function Key({ fill, border, label }: { fill: string; border?: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: fill, borderWidth: border ? 1 : 0, borderColor: border }} />
      <Text variant="micro" tone="textSecondary" style={{ fontFamily: Font.regular }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: 140 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: Space.lg },
  reqAv: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(127,127,127,0.3)', alignItems: 'center', justifyContent: 'center' },
  reqBtn: { flex: 1, height: 40 },
  grid: { borderRadius: 20, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, gap: 10 },
  gridRow: { flexDirection: 'row', alignItems: 'center' },
  who: { width: 64 },
  head: { flex: 1, textAlign: 'center', fontSize: 10.5 },
  cellWrap: { flex: 1, alignItems: 'center' },
  cell: { width: 22, height: 22, borderRadius: 7, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  key: { flexDirection: 'row', gap: 14, marginTop: 2 },
});
