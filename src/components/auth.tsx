import { useRouter } from 'expo-router';
import { ChevronLeft, Eye, EyeOff } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Font, Radius, Space, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** The frame Register and Login share: back, a large title, the form, and a footer pinned above the keyboard. */
export function AuthScreen({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  const theme = useTheme();
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={styles.top}>
          <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/start'))} />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{title}</Text>
          <Text tone="textSecondary" style={styles.subtitle}>
            {subtitle}
          </Text>
          {children}
        </ScrollView>
        <View style={styles.dock}>{footer}</View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** A labelled input. Passwords get a show/hide eye. */
export function Field({ label, password, prefix, ...input }: { label: string; password?: boolean; prefix?: string } & TextInputProps) {
  const theme = useTheme();
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: Space.md }}>
      <Text variant="caption" tone="textSecondary" style={{ marginBottom: 6, marginLeft: 2 }}>
        {label}
      </Text>
      <View style={[styles.box, { backgroundColor: theme.surface, borderColor: focused ? theme.ink : 'transparent' }]}>
        {prefix ? (
          <>
            <Text style={{ fontFamily: Font.medium, fontSize: 15 }}>{prefix}</Text>
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
          </>
        ) : null}
        <TextInput
          placeholderTextColor={theme.textTertiary}
          autoCorrect={false}
          {...input}
          secureTextEntry={password && !shown}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[Type.body, { flex: 1, fontSize: 15, color: theme.text, fontFamily: Font.medium, padding: 0, outlineStyle: 'none' } as object]}
        />
        {password ? (
          <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'} onPress={() => setShown((s) => !s)} hitSlop={10}>
            {shown ? <EyeOff size={18} strokeWidth={1.7} color={theme.textSecondary} /> : <Eye size={18} strokeWidth={1.7} color={theme.textSecondary} />}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** "New here? Create an account" and the like. */
export function SwitchLink({ question, action, onPress }: { question: string; action: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ alignSelf: 'center', paddingVertical: Space.md, minHeight: 44 }}>
      <Text variant="caption" tone="textSecondary">
        {question} <Text variant="caption" style={{ fontFamily: Font.medium, color: theme.text }}>{action}</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: Space.lg, paddingTop: Space.sm },
  content: { paddingHorizontal: Space.xl + 4, paddingTop: Space.lg, paddingBottom: Space.lg },
  title: { fontFamily: Font.medium, fontSize: 30, lineHeight: 36, letterSpacing: -1 },
  subtitle: { fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: Space.xl },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 54, borderRadius: Radius.md, paddingHorizontal: 16, borderWidth: 1.5 },
  divider: { width: StyleSheet.hairlineWidth, height: 22 },
  dock: { paddingHorizontal: Space.xl + 4, paddingBottom: Space.sm },
});
