import { StyleSheet, TextInput, View, type KeyboardTypeOptions, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fontFamilies, radii, spacing, textStyles } from '@/theme';
import { Text } from './Text';

interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  /** Already translated error message; marks the field. */
  error?: string | null;
  hint?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  /** Centered, short value (scores, bonuses). */
  numeric?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words';
  maxLength?: number;
  /** Screen reader label when the visible label is not enough on its own ("Total"). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Labelled input with an inline error. Labels sit above the field, as screen readers expect. */
export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  hint,
  keyboardType,
  multiline = false,
  numeric = false,
  autoCapitalize = 'sentences',
  maxLength,
  accessibilityLabel,
  style,
}: TextFieldProps) {
  return (
    <View style={[styles.container, style]}>
      <Text variant="label" color="textMuted" numberOfLines={2}>
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={error ?? hint}
        selectionColor={colors.accent}
        cursorColor={colors.accent}
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        autoCapitalize={autoCapitalize}
        autoCorrect={!numeric}
        maxLength={maxLength}
        style={[
          styles.input,
          multiline && styles.multiline,
          numeric && styles.numeric,
          error ? styles.inputError : null,
        ]}
      />
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textFaint">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fontFamilies.body,
    fontSize: textStyles.body.fontSize,
  },
  multiline: { minHeight: 104, lineHeight: textStyles.body.lineHeight },
  numeric: { textAlign: 'center', paddingHorizontal: spacing.xs },
  inputError: { borderColor: colors.danger },
});
