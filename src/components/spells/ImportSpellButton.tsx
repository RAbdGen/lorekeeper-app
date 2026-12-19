import { StyleSheet } from 'react-native';

import { PressableScale, Text } from '@/components/ui';
import { useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

/**
 * Whether the "Import a spell" entry point is shown. The AideDD import is the
 * next slice: flip this and give the button its `onPress` then.
 */
export const IMPORT_SPELL_ENABLED = false;

/** Slot of the import button in the grimoire header. Renders nothing until the import exists. */
export function ImportSpellButton({ onPress }: { onPress?: () => void }) {
  const { t } = useT();
  if (!IMPORT_SPELL_ENABLED || !onPress) return null;
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" style={styles.button}>
      <Text variant="label" color="accent">
        {t('grimoire.importSpell')}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.accent,
  },
});
