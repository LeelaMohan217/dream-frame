import { useRouter } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { ListRow } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font } from '@/constants/theme';
import { today } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';
import { daysBetween, inr } from '@/lib/format';
import { tapped } from '@/lib/haptics';
import type { Due } from '@/lib/ledger';

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export function dueLine({ milestone: m, kind }: Due) {
  if (kind === 'overdue' && m.due) {
    const late = daysBetween(m.due, today);
    return `Overdue ${late} day${late === 1 ? '' : 's'}`;
  }
  if (m.due) return `${day(m.due)} · ${m.label.replace(/^On the /, '').toLowerCase()}`;
  return m.dueText ?? m.label;
}

/** One balance: who, when, how much, and a WhatsApp reminder. Overdue ones get the black button. */
export function DueRow({ due, last, onRemind }: { due: Due; last?: boolean; onRemind: () => void }) {
  const theme = useTheme();
  const router = useRouter();
  const late = due.kind === 'overdue';
  return (
    <ListRow
      last={last}
      title={due.booking.client}
      subtitle={dueLine(due)}
      subtitleTone={late ? 'alert' : 'textSecondary'}
      onPress={() => router.push(`/booking/${due.booking.id}?tab=payments`)}
      right={
        <View style={styles.right}>
          <Text style={styles.amt}>{inr(due.milestone.amountPaise)}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remind ${due.booking.client} on WhatsApp`}
            hitSlop={6}
            onPress={() => {
              tapped();
              onRemind();
            }}
            style={[styles.wa, late ? { backgroundColor: theme.ink, borderColor: theme.ink } : { backgroundColor: theme.raised, borderColor: theme.border }]}>
            <MessageCircle size={15} strokeWidth={1.7} color={late ? theme.onInk : theme.text} />
          </Pressable>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  amt: { fontFamily: Font.medium, fontSize: 14 },
  wa: { width: 34, height: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
