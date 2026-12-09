import { Hourglass } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Button } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { STUDIO } from '@/data/sample';
import { approvedForSample, cancelJoin, signOut, useSession } from '@/data/session';
import { live } from '@/lib/supabase';
import { useTheme } from '@/hooks/use-theme';

/** After a valid code: wait here until the owner approves on their Team screen. */
export default function WaitingScreen() {
  const theme = useTheme();
  const { pending, guest } = useSession();
  const role = pending?.role === 'editor' ? 'Editor' : 'Shooter';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.wrap}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <View style={[styles.icon, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Hourglass size={26} strokeWidth={1.5} color={theme.text} />
          </View>
          <Text style={styles.title}>Waiting for approval</Text>
          <Text tone="textSecondary" style={{ fontSize: 15, lineHeight: 21, textAlign: 'center' }}>
            {STUDIO.owner} will see your request on the Team screen. We’ll let you know as soon as you’re in.
          </Text>
          <View style={[styles.card, { backgroundColor: theme.surface }]}>
            <Avatar name={STUDIO.name} size={44} />
            <View style={{ flex: 1 }}>
              <Text variant="headline">{STUDIO.name}</Text>
              <Text variant="caption" tone="textSecondary">
                Joining as {role} · {pending?.name}
              </Text>
            </View>
          </View>
        </View>

        {/* Sample only: stands in for the owner tapping Approve on another phone. Live, approval is picked up by itself. */}
        {!live ? (
          <Pressable onPress={approvedForSample} style={[styles.sample, { borderColor: theme.textTertiary }]}>
            <Text variant="caption" tone="textSecondary">
              Sample: approve this request now
            </Text>
          </Pressable>
        ) : null}
        <Button title="Use a different code" variant="outline" onPress={() => void cancelJoin()} />
        {!guest ? (
          <Pressable onPress={signOut} style={{ alignSelf: 'center', padding: Space.md }}>
            <Text variant="caption" tone="textSecondary">
              Sign out
            </Text>
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: Space.xl, paddingBottom: Space.sm },
  icon: { width: 64, height: 64, borderRadius: 32, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: Space.lg },
  title: { fontFamily: Font.medium, fontSize: 26, lineHeight: 32, letterSpacing: -0.8, textAlign: 'center', marginBottom: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 14, marginTop: Space.xl },
  sample: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 999, height: 40, alignItems: 'center', justifyContent: 'center', marginBottom: Space.sm },
});
