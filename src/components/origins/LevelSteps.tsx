import { StyleSheet } from 'react-native';

import { Icon, PressableScale } from '@/components/ui';
import { useT } from '@/i18n';
import { MAX_CHARACTER_LEVEL } from '@/rules';
import { colors, hitTarget } from '@/theme';

interface LevelStepsProps {
  level: number;
  onChange: (level: number) => void;
  /** Removes what is gained at that level. */
  onRemove: () => void;
  removeLabel: string;
  /** Read before the level, when several rows would sound the same. */
  name?: string;
}

/** The buttons of something gained at a level: one level less, one more, remove. */
export function LevelSteps({ level, onChange, onRemove, removeLabel, name }: LevelStepsProps) {
  const { t } = useT();
  const step = (icon: 'minus' | 'plus', to: number) => {
    const disabled = to < 1 || to > MAX_CHARACTER_LEVEL;
    return (
      <PressableScale
        onPress={() => onChange(to)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={[name, t('origins.detail.levelHeader', { level: to })].filter(Boolean).join(', ')}
        accessibilityState={{ disabled }}
        style={[styles.step, disabled && styles.off]}
      >
        <Icon name={icon} color={colors.accent} size={20} />
      </PressableScale>
    );
  };
  return (
    <>
      {step('minus', level - 1)}
      {step('plus', level + 1)}
      <PressableScale onPress={onRemove} accessibilityRole="button" accessibilityLabel={removeLabel} style={styles.step}>
        <Icon name="trash" color={colors.danger} size={20} />
      </PressableScale>
    </>
  );
}

const styles = StyleSheet.create({
  step: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
});
