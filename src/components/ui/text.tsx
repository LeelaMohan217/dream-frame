import { Text as RNText, type TextProps } from 'react-native';

import { Type, type Palette } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = TextProps & {
  variant?: keyof typeof Type;
  tone?: keyof Palette;
};

export function Text({ variant = 'body', tone = 'text', style, ...rest }: Props) {
  const theme = useTheme();
  return <RNText style={[Type[variant], { color: theme[tone] }, style]} {...rest} />;
}
