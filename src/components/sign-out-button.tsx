import { LogOut } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Sheet } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Font, Space } from '@/constants/theme';
import { signOut } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';
import { tapped } from '@/lib/haptics';

/** A full-width "Sign out" with its icon, that asks once before signing out. */
export function SignOutButton() {
  const theme = useTheme();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          tapped();
          setAsking(true);
        }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          height: 54,
          borderRadius: 999,
          marginTop: Space.lg,
          backgroundColor: theme.alertSoft,
          opacity: pressed ? 0.7 : 1,
        })}>
        <LogOut size={18} strokeWidth={1.9} color={theme.alert} />
        <Text style={{ fontFamily: Font.medium, fontSize: 15, color: theme.alert }}>Sign out</Text>
      </Pressable>
      <Sheet visible={asking} onClose={() => setAsking(false)} title="Sign out?" subtitle="You’ll need your email or mobile number and password to log back in.">
        <View style={{ gap: Space.sm, marginTop: Space.lg }}>
          <Button
            title="Sign out"
            variant="danger"
            icon={LogOut}
            onPress={() => {
              setAsking(false);
              signOut();
            }}
          />
          <Button title="Cancel" variant="outline" onPress={() => setAsking(false)} />
        </View>
      </Sheet>
    </>
  );
}
