import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';

/** Back on the left, title centred, one optional control on the right. */
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  const router = useRouter();
  return (
    <View style={styles.bar}>
      <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Text variant="title" style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.side}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.xl, paddingTop: Space.sm, paddingBottom: Space.md },
  title: { flex: 1, textAlign: 'center' },
  side: { width: 40, alignItems: 'flex-end' },
});
