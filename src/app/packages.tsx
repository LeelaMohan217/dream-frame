import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Chip, Label, List, ListRow, Sheet } from '@/components/ui/kit';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Text } from '@/components/ui/text';
import { Font, Space, Type } from '@/constants/theme';
import { packages } from '@/data/sample';
import { addPackage, useStudio } from '@/data/store';
import { newId } from '@/lib/id';
import { toPaise } from '@/components/sheets/money';
import { useTheme } from '@/hooks/use-theme';
import { inr } from '@/lib/format';

/** Owner only. Picking one on a new booking fills in the price, split and deliverables. */
export default function PackagesScreen() {
  useStudio();
  const theme = useTheme();
  const [adding, setAdding] = useState(false);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader title="Packages" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text variant="caption" tone="textSecondary" style={{ marginHorizontal: 4, marginBottom: Space.md }}>
          Pick a package on a new booking and the price, payment split and deliverables fill in. You can still change them per booking.
        </Text>
        {packages.map((p) => (
          <View key={p.id} style={[styles.card, { borderBottomColor: theme.border }]}>
            <View style={styles.head}>
              <Text style={styles.strong}>{p.name}</Text>
              <Text style={styles.strong}>{inr(p.pricePaise)}</Text>
            </View>
            <Text variant="caption" tone="textSecondary" style={{ marginTop: 2 }}>
              {p.summary}
            </Text>
            {p.split.length > 1 ? (
              <>
                <View style={styles.split}>
                  {p.split.map((s, i) => (
                    <View key={s.label} style={{ flex: s.pct, height: 6, borderRadius: 3, backgroundColor: i === 0 ? theme.ink : i === 1 ? theme.textSecondary : theme.track }} />
                  ))}
                </View>
                <View style={styles.head}>
                  {p.split.map((s) => (
                    <Text key={s.label} variant="micro" tone="textSecondary" style={{ fontFamily: Font.regular }}>
                      {s.label} {s.pct}%
                    </Text>
                  ))}
                </View>
              </>
            ) : (
              <Text variant="micro" tone="textSecondary" style={{ fontFamily: Font.regular, marginTop: 10 }}>
                {p.split[0]?.label}
              </Text>
            )}
            <View style={styles.inc}>
              {p.includes.map((x) => (
                <Text key={x} style={[styles.pill, { backgroundColor: theme.raised, borderColor: theme.border }]}>
                  {x}
                </Text>
              ))}
            </View>
          </View>
        ))}
        {packages.length === 0 ? (
          <Text tone="textSecondary" style={{ textAlign: 'center', marginVertical: Space.lg }}>
            No packages yet.
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={[styles.add, { borderColor: theme.textTertiary }]}>
          <Plus size={15} strokeWidth={1.8} color={theme.textSecondary} />
          <Text tone="textSecondary" style={{ fontFamily: Font.medium, fontSize: 13.5 }}>
            New package
          </Text>
        </Pressable>
      </ScrollView>
      <NewPackageSheet visible={adding} onClose={() => setAdding(false)} />
    </SafeAreaView>
  );
}

const SPLITS = [
  { label: '50 / 50', split: [{ label: 'Advance', pct: 50 }, { label: 'Delivery', pct: 50 }] },
  { label: '33 / 45 / 22', split: [{ label: 'Advance', pct: 33 }, { label: 'Event day', pct: 45 }, { label: 'Delivery', pct: 22 }] },
  { label: 'Full upfront', split: [{ label: 'Full on booking', pct: 100 }] },
];

/** Name, price, how the money comes in, and what the client gets. */
function NewPackageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [split, setSplit] = useState(0);
  const [includes, setIncludes] = useState('');
  const ok = name.trim().length > 1 && toPaise(price) > 0;
  const input = (value: string, set: (v: string) => void, placeholder: string, numeric?: boolean) => (
    <TextInput
      value={value}
      onChangeText={set}
      placeholder={placeholder}
      placeholderTextColor={theme.textTertiary}
      keyboardType={numeric ? 'number-pad' : 'default'}
      style={[Type.body, { color: theme.text, padding: 0, outlineStyle: 'none' } as object]}
    />
  );
  const save = () => {
    const items = includes.split(',').map((x) => x.trim()).filter(Boolean);
    addPackage({ id: newId(), name: name.trim(), pricePaise: toPaise(price), summary: items[0] ?? '', split: SPLITS[split].split, includes: items });
    setName('');
    setPrice('');
    setIncludes('');
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="New package" footer={<Button title="Add package" disabled={!ok} onPress={save} />}>
      <List style={{ marginTop: Space.md }}>
        <ListRow title={input(name, setName, 'Name, e.g. Wedding · Full')} />
        <ListRow title={input(price, (t) => setPrice(t.replace(/[^\d]/g, '')), 'Price in ₹', true)} />
        <ListRow last title={input(includes, setIncludes, 'Includes, comma separated')} />
      </List>
      <Label>Payment split</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {SPLITS.map((x, i) => (
          <Chip key={x.label} label={x.label} on={split === i} onPress={() => setSplit(i)} />
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingBottom: 80 },
  // Plain on the page, a hairline between packages.
  card: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  strong: { fontFamily: Font.medium, fontSize: 15 },
  split: { flexDirection: 'row', gap: 2, marginTop: 12, marginBottom: 6 },
  inc: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 10 },
  pill: { fontSize: 11.5, paddingVertical: 5, paddingHorizontal: 9, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 999, borderWidth: 1, borderStyle: 'dashed', marginTop: 4 },
});
