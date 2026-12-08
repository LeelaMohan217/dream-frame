import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/hooks/use-theme';

export default function TeamScreen() {
  const theme = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ padding: 20, gap: 4 }}>
        <Text variant="largeTitle">Team</Text>
        <Text tone="textSecondary">Coming next.</Text>
      </View>
    </SafeAreaView>
  );
}
