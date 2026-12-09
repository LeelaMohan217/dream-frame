import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, FolderOpen, Link2 } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { dueLabel } from '@/components/home/editor-home';
import { IconButton } from '@/components/ui/primitives';
import { Button, Check, Label, List, ListRow, RowIcon, Sheet, Steps } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space, Type } from '@/constants/theme';
import { STUDIO, today } from '@/data/sample';
import { useMe } from '@/data/session';
import { setProgress, setStep, useStudio } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const STEP_AT = { not_started: 0, editing: 1, review: 2, delivered: 3 } as const;
const longDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** One deliverable, step by step, for the editor. Still no price or payments. */
export default function JobScreen() {
  const { id, booking: bookingId } = useLocalSearchParams<{ id: string; booking: string }>();
  useStudio();
  const theme = useTheme();
  const router = useRouter();
  const { member, visible } = useMe();
  const [updating, setUpdating] = useState(false);
  const [count, setCount] = useState('');

  const b = visible.find((x) => x.id === bookingId);
  const d = b?.deliverables?.find((x) => x.id === id);
  if (!b || !d || !member) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text tone="textSecondary">This job isn’t yours to open.</Text>
      </SafeAreaView>
    );
  }

  const mine = d.editor === member.id;
  const p = d.progress;
  const culled = !!p && p.done > 0;
  const where = b.functions.map((f) => f.venue.split(',')[0]).filter((v, i, xs) => xs.indexOf(v) === i)[0];
  const folder = `/${b.functions[0].date.slice(0, 4)}/${b.client.replace(/ & /g, '-').replace(/\s+/g, '-')}`;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', marginBottom: Space.md }}>
          <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
        <Text variant="caption" tone={d.due < today && d.step !== 'delivered' ? 'alert' : 'textSecondary'}>
          {d.due <= today ? dueLabel(d.due) : `Due ${longDay(d.due)}`}
        </Text>
        <Text style={styles.name}>{b.client}</Text>
        <Text variant="caption" tone="textSecondary" style={{ fontSize: 13 }}>
          {d.title} · {d.detail} · {b.type}, {where}
        </Text>

        <View style={{ marginTop: Space.lg }}>
          <Steps steps={['Shot', 'Editing', 'Review', 'Delivered']} at={STEP_AT[d.step]} />
        </View>

        <Label>Steps</Label>
        <List>
          <ListRow left={<Check on={culled} />} title="Cull" subtitle={p ? `${p.total} picked` : 'Pick the keepers'} strike={culled} />
          <ListRow
            left={<Check on={!!p && p.done >= p.total} />}
            title="Colour & retouch"
            subtitle={p ? `${p.done} of ${p.total}` : undefined}
            right={mine && p && d.step === 'editing' ? <Button title="Update" size="sm" variant="outline" onPress={() => { setCount(String(p.done)); setUpdating(true); }} /> : undefined}
            last={d.kind !== 'album'}
          />
          {d.kind === 'album' ? <ListRow last left={<Check on={d.step === 'review' || d.step === 'delivered'} />} title="Album layout" subtitle={d.detail.split('·')[1]?.trim() ?? 'Spreads'} /> : null}
        </List>

        <Label>Files</Label>
        <List>
          <ListRow left={<RowIcon icon={FolderOpen} />} title="Raw files" subtitle={`Studio drive B · ${folder}`} />
          <ListRow last left={<RowIcon icon={Link2} />} title="Client gallery" subtitle="Add a link when it’s ready" subtitleTone="textTertiary" />
        </List>

        {b.notes ? (
          <>
            <Label>{`From ${STUDIO.owner}`}</Label>
            <View style={[styles.note, { backgroundColor: theme.surface }]}>
              <Text style={{ lineHeight: 20 }}>{b.notes}</Text>
            </View>
          </>
        ) : null}
      </ScrollView>

      <View style={styles.dock}>
        {d.step === 'not_started' ? (
          <Button title="Start editing" onPress={() => setStep(b.id, d.id, 'editing', member.id)} />
        ) : d.step === 'editing' ? (
          <Button title="Send for review" disabled={!mine} onPress={() => setStep(b.id, d.id, 'review')} />
        ) : (
          <Button title={d.step === 'review' ? `Waiting on ${STUDIO.owner}’s approval` : 'Delivered'} variant="outline" disabled />
        )}
      </View>

      <Sheet visible={updating} onClose={() => setUpdating(false)} title="Update progress"
        subtitle={`How many of the ${p?.total ?? 0} are finished?`}
        footer={
          <Button
            title="Save"
            onPress={() => {
              setProgress(b.id, d.id, Number(count || 0));
              setUpdating(false);
            }}
          />
        }>
        <List style={{ marginTop: Space.md }}>
          <ListRow
            last
            title={<Text tone="textSecondary">Finished</Text>}
            right={
              <TextInput
                value={count}
                onChangeText={(t) => setCount(t.replace(/\D/g, ''))}
                keyboardType="number-pad"
                autoFocus
                style={[Type.body, { fontFamily: Font.medium, fontSize: 17, color: theme.text, textAlign: 'right', minWidth: 80, padding: 0, outlineStyle: 'none' } as object]}
              />
            }
          />
        </List>
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: 40 },
  name: { fontFamily: Font.medium, fontSize: 26, lineHeight: 32, letterSpacing: -0.8, marginTop: 2 },
  note: { borderRadius: 20, padding: 14 },
  dock: { paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.sm },
});
