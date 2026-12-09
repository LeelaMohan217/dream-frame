import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, List, ListRow, Sheet } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Space, Type } from '@/constants/theme';
import { today } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';
import { addDays } from '@/lib/schedule';

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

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
    <Sheet visible={visible} onClose={onClose} title="Days away"
      subtitle="Shows on the Team grid; you'll be warned before anyone assigns a shoot then."
      footer={
        <Button
          title="Save"
          onPress={() => {
            onSave(from, addDays(from, days - 1), reason.trim() || 'Day off');
            setReason('');
            onClose();
          }}
        />
      }>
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
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stepBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepVal: { fontSize: 14, minWidth: 100, textAlign: 'center' },
});
