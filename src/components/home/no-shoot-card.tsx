import { CalendarPlus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { PillButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Where the Next shoot card goes when nothing is booked ahead. Outlined
 * rather than black: an empty calendar should not shout.
 */
export function NoShootCard({ inquiries, onAdd }: { inquiries: number; onAdd?: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      <View style={[styles.icon, { backgroundColor: theme.raised }]}>
        <CalendarPlus size={18} strokeWidth={1.6} color={theme.text} />
      </View>
      <Text variant="title" style={{ marginTop: Space.md }}>
        No shoots coming up
      </Text>
      <Text tone="textSecondary" style={{ marginTop: 2 }}>
        {inquiries
          ? `${inquiries} ${inquiries === 1 ? 'inquiry is' : 'inquiries are'} waiting for a reply.`
          : 'Your calendar is clear.'}
      </Text>
      <PillButton title="New booking" onPress={onAdd} style={{ marginTop: Space.lg }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: Space.lg },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
