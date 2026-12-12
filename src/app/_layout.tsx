// Per-weight imports: the package's index requires all 18 font files, which
// would all be bundled into the app.
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AuthLinks } from '@/components/auth-links';
import { Toaster } from '@/components/ui/toast';
import { appearanceReady, useColorScheme } from '@/hooks/use-color-scheme';
import { useMe, useSession } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme();
  const theme = useTheme();
  const session = useSession();
  const { owner, role } = useMe();
  const [loaded, error] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold });
  const [themed, setThemed] = useState(false);
  useEffect(() => {
    void appearanceReady.then(() => setThemed(true));
  }, []);

  // The splash stays up while the saved appearance is read, and while a saved
  // sign-in is checked and its studio loads.
  const ready = (loaded || !!error) && themed && session.phase !== 'loading';
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // A font that fails to load falls back to the system font rather than
  // leaving the app on its splash screen.
  if (!ready) return null;

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: theme.background } }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {/*
        Which screens exist depends on who is signed in. When a guard turns
        false the screen is removed and the first screen still allowed shows,
        so each group lists its landing screen first. This is navigation only:
        the database's RLS is what keeps data from the wrong people.
      */}
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={session.phase === 'in'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="shoot/[id]" />
          <Stack.Screen name="booking/[id]" />
          <Stack.Protected guard={owner}>
            <Stack.Screen name="alerts" />
            <Stack.Screen name="booking/new" />
            <Stack.Screen name="function/[id]" />
            <Stack.Screen name="member/[id]" />
            <Stack.Screen name="profile" />
            <Stack.Screen name="revenue" />
            <Stack.Screen name="due" />
            <Stack.Screen name="packages" />
          </Stack.Protected>
          <Stack.Protected guard={role === 'editor'}>
            <Stack.Screen name="job/[id]" />
          </Stack.Protected>
        </Stack.Protected>
        <Stack.Protected guard={session.phase === 'out'}>
          <Stack.Screen name="start" />
          <Stack.Screen name="register" />
          <Stack.Screen name="login" />
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="code" />
        </Stack.Protected>
        <Stack.Protected guard={session.phase === 'new'}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={session.phase === 'waiting'}>
          <Stack.Screen name="waiting" />
        </Stack.Protected>
      </Stack>
      <AuthLinks />
      <Toaster />
    </ThemeProvider>
    </GestureHandlerRootView>
  );
}
