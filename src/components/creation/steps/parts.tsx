import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { colors, hitTarget, radii, spacing } from '@/theme';

/** The help text at the top of a step. */
export const Intro = ({ text }: { text: string }) => (
  <Text variant="body" color="textMuted">
    {text}
  </Text>
);

export const Heading = ({ children }: { children: string }) => (
  <Text variant="headline" accessibilityRole="header">
    {children}
  </Text>
);

interface ScoreStepperProps {
  label: string;
  value: number;
  /** `increase` and `decrease` are accessible labels. */
  increase: { label: string; enabled: boolean };
  decrease: { label: string; enabled: boolean };
  onStep: (delta: 1 | -1) => void;
  note?: string;
  /** Accessible label of the value when it is not the plain number. */
  valueLabel?: string;
}

/** − [score] + for one ability. */
export function ScoreStepper({ label, value, increase, decrease, onStep, note, valueLabel }: ScoreStepperProps) {
  return (
    <View style={styles.row}>
      <View style={styles.name}>
        <Text variant="bodyStrong">{label}</Text>
        {note ? (
          <Text variant="caption" color="textMuted">
            {note}
          </Text>
        ) : null}
      </View>
      <StepButton icon="minus" label={decrease.label} enabled={decrease.enabled} onPress={() => onStep(-1)} />
      <Text variant="bodyStrong" style={styles.value} accessibilityLabel={valueLabel ?? `${label} ${value}`}>
        {value}
      </Text>
      <StepButton icon="plus" label={increase.label} enabled={increase.enabled} onPress={() => onStep(1)} />
    </View>
  );
}

function StepButton({ icon, label, enabled, onPress }: { icon: 'plus' | 'minus'; label: string; enabled: boolean; onPress: () => void }) {
  return (
    <PressableScale
      onPress={enabled ? onPress : () => undefined}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      style={[styles.button, !enabled && styles.disabled]}
    >
      <Icon name={icon} color={enabled ? colors.accent : colors.textFaint} size={18} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: hitTarget },
  name: { flex: 1 },
  value: { minWidth: 32, textAlign: 'center' },
  button: {
    width: hitTarget,
    height: hitTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  disabled: { opacity: 0.5 },
});
