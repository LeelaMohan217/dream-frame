import * as Clipboard from 'expo-clipboard';
import { Copy, MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { STUDIO } from '@/components/sheets/money';
import { Button, Segmented, Sheet } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { whatsappShare } from '@/lib/contact';

/** Sample codes; the backend issues one per role that expires in 7 days. */
const CODES = { shooter: 'DF7K2Q', editor: 'DF7M4E' } as const;
const pretty = (c: string) => `${c.slice(0, 3)}·${c.slice(3)}`;

export function InviteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const [role, setRole] = useState<'shooter' | 'editor'>('shooter');
  const [copied, setCopied] = useState(false);
  const code = CODES[role];
  const message = `Join ${STUDIO.name} on Dream Frame as ${role === 'shooter' ? 'a shooter' : 'an editor'}.\n\n1. Install Dream Frame and sign up with your phone\n2. Enter the code ${code}\n\nThe code works for 7 days.`;

  return (
    <Sheet visible={visible} onClose={onClose} title="Invite to the team" subtitle="They'll join as">
      <Segmented
        full
        value={role}
        onChange={(r) => {
          setRole(r);
          setCopied(false);
        }}
        style={{ marginVertical: Space.md }}
        options={[
          { value: 'shooter', label: 'Shooter' },
          { value: 'editor', label: 'Editor' },
        ]}
      />
      <View style={[styles.code, { backgroundColor: theme.surface }]}>
        <Text tone="textSecondary" style={{ fontSize: 11, letterSpacing: 0.6 }}>
          INVITE CODE
        </Text>
        <Text style={styles.codeText}>{pretty(code)}</Text>
        <Text variant="caption" tone="textTertiary">
          Works for 7 days · you approve each person
        </Text>
      </View>
      <View style={{ gap: 8, marginTop: 14, marginHorizontal: 4 }}>
        {['They install Dream Frame and sign up with their phone.', 'They enter the code. You get a join request.', 'Approve it and they see only the shoots you assign them.'].map((t, i) => (
          <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
            <View style={[styles.n, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={{ fontSize: 11, fontFamily: Font.medium }}>{i + 1}</Text>
            </View>
            <Text variant="caption" tone="textSecondary" style={{ flex: 1, fontSize: 13 }}>
              {t}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: Space.sm, marginTop: Space.lg }}>
        <Button
          title={copied ? 'Copied' : 'Copy'}
          icon={Copy}
          variant="outline"
          style={{ flex: 0.55 }}
          onPress={() => {
            void Clipboard.setStringAsync(code);
            setCopied(true);
          }}
        />
        <Button title="Share on WhatsApp" icon={MessageCircle} style={{ flex: 1 }} onPress={() => whatsappShare(message)} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  code: { borderRadius: 20, padding: 18, alignItems: 'center' },
  codeText: { fontFamily: Font.medium, fontSize: 34, letterSpacing: 4, marginVertical: 6 },
  n: { width: 20, height: 20, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
