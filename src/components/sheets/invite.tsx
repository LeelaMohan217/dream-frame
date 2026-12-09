import * as Clipboard from 'expo-clipboard';
import { Copy, MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { STUDIO } from '@/components/sheets/money';
import { Button, Segmented, Sheet } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { member } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';
import { whatsappShare } from '@/lib/contact';
import { humanError } from '@/lib/errors';
import { live, supabase } from '@/lib/supabase';

type InviteRole = 'shooter' | 'editor';

/** Sample mode has no server to issue codes, so it shows these. */
const SAMPLE_CODES = { shooter: 'DF7K2Q', editor: 'DF7M4E' } as const;
const pretty = (c: string) => {
  const s = c.replace(/[^A-Za-z0-9]/g, '');
  return `${s.slice(0, 3)}·${s.slice(3)}`;
};

/**
 * Invite to the team. Live, each code comes from the database: one person,
 * seven days. With `memberId` it invites someone already on the team who
 * doesn't use the app yet; joining links them to their existing shoots and pay.
 */
export function InviteSheet({ visible, onClose, memberId }: { visible: boolean; onClose: () => void; memberId?: string }) {
  const theme = useTheme();
  const person = memberId ? member(memberId) : undefined;
  const [role, setRole] = useState<InviteRole>('shooter');
  const [codes, setCodes] = useState<Partial<Record<InviteRole | 'member', string>>>({});
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);

  const key = person ? 'member' : role;
  const code = live ? codes[key] : SAMPLE_CODES[person?.role === 'editor' ? 'editor' : role];

  async function issue(k: InviteRole | 'member') {
    if (!live) return;
    setError(undefined);
    const { data, error: e } =
      k === 'member' ? await supabase.rpc('invite_member', { p_member: memberId }) : await supabase.rpc('create_invite', { p_role: k });
    if (e) setError(humanError(e));
    else setCodes((c) => ({ ...c, [k]: data as string }));
  }

  // A fresh code each time the sheet opens (set during render, not in an effect).
  const [opened, setOpened] = useState(false);
  if (opened !== visible) {
    setOpened(visible);
    if (visible) {
      setCodes({});
      setCopied(false);
      setError(undefined);
      void issue(person ? 'member' : role);
    }
  }

  const name = person?.name.split(' ')[0];
  const as = (person?.role ?? role) === 'editor' ? 'an editor' : 'a shooter';
  const typed = code ? pretty(code).replace('·', '-') : '';
  const message = `${name ? `Hi ${name}, join` : 'Join'} ${STUDIO.name} on Dream Frame as ${as}.\n\n1. Install Dream Frame (I'll send you the app)\n2. Open it, choose "Join a team" and enter the code ${typed}\n\nThe code works once, for 7 days.`;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={person ? `Invite ${name} to the app` : 'Invite to the team'}
      subtitle={person ? 'They keep their shoots and pay history when they join.' : "They'll join as"}>
      {person ? null : (
        <Segmented
          full
          value={role}
          onChange={(r) => {
            setRole(r);
            setCopied(false);
            if (!codes[r]) void issue(r);
          }}
          style={{ marginVertical: Space.md }}
          options={[
            { value: 'shooter', label: 'Shooter' },
            { value: 'editor', label: 'Editor' },
          ]}
        />
      )}
      <View style={[styles.code, { backgroundColor: theme.surface, marginTop: person ? Space.md : 0 }]}>
        <Text tone="textSecondary" style={{ fontSize: 11, letterSpacing: 0.6 }}>
          INVITE CODE
        </Text>
        <Text style={styles.codeText} numberOfLines={1} adjustsFontSizeToFit>
          {code ? pretty(code) : error ? '—' : '···'}
        </Text>
        <Text variant="caption" tone={error ? 'alert' : 'textTertiary'} style={{ textAlign: 'center' }}>
          {error ?? 'Works once, for 7 days · you approve the request'}
        </Text>
      </View>
      <View style={{ gap: 8, marginTop: 14, marginHorizontal: 4 }}>
        {[
          'They install Dream Frame from the file you send them.',
          'They choose “Join a team” and enter the code. You get a join request.',
          'Approve it and they see only the shoots you assign them.',
        ].map((t, i) => (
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
          disabled={!code}
          onPress={() => {
            void Clipboard.setStringAsync(typed);
            setCopied(true);
          }}
        />
        <Button title="Share on WhatsApp" icon={MessageCircle} style={{ flex: 1 }} disabled={!code} onPress={() => whatsappShare(message)} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  code: { borderRadius: 20, padding: 18, alignItems: 'center' },
  codeText: { fontFamily: Font.medium, fontSize: 34, lineHeight: 42, letterSpacing: 4, marginVertical: 6 },
  n: { width: 20, height: 20, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
