import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { colors, textStyles, type ColorToken, type TextVariant } from '@/theme';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: ColorToken;
}

/** Themed text: a variant from the type scale and a colour token. */
export function Text({ variant = 'body', color = 'text', style, ...props }: TextProps) {
  return <RNText {...props} style={[textStyles[variant], { color: colors[color] }, style]} />;
}
