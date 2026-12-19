import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/ui';
import { useT } from '@/i18n';
import { colors, fontFamilies, radii, spacing, textStyles } from '@/theme';

interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  /** Default: the grimoire's spell search texts. */
  placeholder?: string;
  accessibilityLabel?: string;
}

export function SearchField({ value, onChangeText, placeholder, accessibilityLabel }: SearchFieldProps) {
  const { t } = useT();
  return (
    <View style={styles.field}>
      <Icon name="search" color={colors.textFaint} size={20} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? t('grimoire.searchPlaceholder')}
        placeholderTextColor={colors.textFaint}
        accessibilityLabel={accessibilityLabel ?? t('grimoire.searchLabel')}
        selectionColor={colors.accent}
        cursorColor={colors.accent}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="search"
        clearButtonMode="never"
        style={styles.input}
      />
      {value !== '' ? (
        <Pressable
          onPress={() => onChangeText('')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('grimoire.clearSearch')}
          style={styles.clear}
        >
          <Icon name="close" color={colors.textMuted} size={16} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    paddingVertical: 0,
    color: colors.text,
    fontFamily: fontFamilies.body,
    fontSize: textStyles.body.fontSize,
  },
  clear: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
});
