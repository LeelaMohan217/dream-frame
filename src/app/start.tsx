import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { getStarted, signInMode } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';

const photo = require('@/../assets/images/get-started.jpg');

/** The first screen anyone sees: what the app is for, then Register or Log in. */
export default function StartScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const begin = async () => {
    if (signInMode === 'email') return router.push('/register');
    if (signInMode === 'phone') return router.push('/sign-in');
    // Anonymous: no account to make, just this phone's.
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setProblem(await getStarted());
    setBusy(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.hero}>
        <Image source={photo} resizeMode="cover" style={styles.photo} accessibilityIgnoresInvertColors />
        <LinearGradient colors={['transparent', theme.background]} locations={[0.45, 0.92]} style={StyleSheet.absoluteFill} />
      </View>

      <SafeAreaView edges={['bottom']} style={[styles.body, { backgroundColor: theme.background }]}>
        <View style={{ marginBottom: Space.xl + 4 }}>
          <Text style={styles.headline}>
            All your events{'\n'}in one place.
          </Text>
          <Text tone="textSecondary" style={styles.lede}>
            Easily manage all your events from a single dashboard, keeping everything organized in one place.
          </Text>
        </View>

        <View>
          <Button title={busy ? 'Starting…' : 'Get Started'} disabled={busy} onPress={() => void begin()} style={styles.cta} />
          {problem ? (
            <Text variant="caption" tone="alert" style={{ textAlign: 'center', marginTop: Space.sm }}>
              {problem}
            </Text>
          ) : null}
          {signInMode === 'email' ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/login')} style={styles.link}>
              <Text variant="caption" tone="textSecondary">
                Already have an account? <Text variant="caption" style={{ fontFamily: Font.medium, color: theme.text }}>Log in</Text>
              </Text>
            </Pressable>
          ) : (
            <View style={styles.link} />
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, width: '100%', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  // Overlaps the photo by 2px so no hairline shows where they meet.
  body: { paddingHorizontal: Space.xl + 4, marginTop: -2 },
  headline: { fontFamily: Font.medium, fontSize: 32, lineHeight: 38, letterSpacing: -1.1 },
  lede: { fontSize: 14.5, lineHeight: 21, marginTop: Space.md, maxWidth: 330 },
  cta: { height: 56, borderRadius: 999 },
  link: { alignSelf: 'center', paddingVertical: Space.md, minHeight: 44 },
});
