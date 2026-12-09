import { Plus } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ui/screen-header';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { packages } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';
import { inr } from '@/lib/format';

/** Owner only. Picking one on a new booking fills in the price, split and deliverables. */
export default function PackagesScreen() {
  const theme = useTheme();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader title="Packages" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text variant="caption" tone="textSecondary" style={{ marginHorizontal: 4, marginBottom: Space.md }}>
          Pick a package on a new booking and the price, payment split and deliverables fill in. You can still change them per booking.
        </Text>
        {packages.map((p) => (
          <View key={p.id} style={[styles.card, { backgroundColor: theme.surface }]}>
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
        <View style={[styles.add, { borderColor: theme.textTertiary }]}>
          <Plus size={15} strokeWidth={1.8} color={theme.textSecondary} />
          <Text tone="textSecondary" style={{ fontFamily: Font.medium, fontSize: 13.5 }}>
            New package
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingBottom: 80 },
  card: { borderRadius: 20, padding: 14, marginBottom: 8 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  strong: { fontFamily: Font.medium, fontSize: 15 },
  split: { flexDirection: 'row', gap: 2, marginTop: 12, marginBottom: 6 },
  inc: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 10 },
  pill: { fontSize: 11.5, paddingVertical: 5, paddingHorizontal: 9, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 999, borderWidth: 1, borderStyle: 'dashed', marginTop: 4 },
});
