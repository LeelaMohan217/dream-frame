import { Trash2 } from 'lucide-react-native';
import { View } from 'react-native';

import { Button, Sheet } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { notify } from '@/components/ui/toast';

/**
 * The one "are you sure?" for every delete: a red icon, a question, exactly
 * what goes with it, a red button and a plain Cancel. On confirm it runs
 * `onConfirm` and shows `done` as a green toast.
 */
export function ConfirmDelete({
  visible,
  onClose,
  title,
  body,
  action,
  done,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  /** "Delete this booking?" */
  title: string;
  /** What goes with it, and anything that stays. */
  body: string;
  /** The red button: "Delete booking". */
  action: string;
  /** The toast afterwards: "Booking deleted". */
  done?: string;
  onConfirm: () => void;
}) {
  const theme = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: theme.alertSoft, alignItems: 'center', justifyContent: 'center', marginBottom: Space.md }}>
        <Trash2 size={19} strokeWidth={1.8} color={theme.alert} />
      </View>
      <Text variant="title">{title}</Text>
      <Text variant="body" tone="textSecondary" style={{ marginTop: 6 }}>
        {body}
      </Text>
      <Button
        title={action}
        variant="danger"
        style={{ marginTop: Space.lg }}
        onPress={() => {
          onClose();
          onConfirm();
          if (done) notify(done);
        }}
      />
      <Button title="Cancel" variant="outline" style={{ marginTop: Space.sm }} onPress={onClose} />
    </Sheet>
  );
}
