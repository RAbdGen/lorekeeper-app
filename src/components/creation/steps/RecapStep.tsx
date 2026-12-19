import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { STEP_LOGIC, stepLogic, type StepId, type WrittenStepId } from '@/features/creation';
import { useLocale, useT } from '@/i18n';
import { colors, hitTarget, radii, spacing } from '@/theme';
import { useStepTitle } from '../useStepTitle';
import type { StepProps } from './types';

const isWritten = (id: StepId): id is WrittenStepId => Object.hasOwn(STEP_LOGIC, id);

/** Every step in one line; a tap goes back to it. */
export function RecapStep({ ctx, steps, goTo }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const titleOf = useStepTitle();
  return (
    <>
      <Text variant="body" color="textMuted">
        {t('creation.recap.intro')}
      </Text>
      <View style={styles.list}>
        {steps
          .filter(isWritten)
          .filter((id) => id !== 'recap')
          .map((id) => {
            const { summary, errors } = stepLogic(id);
            const title = titleOf(id, ctx.edition);
            const value = summary(ctx, { t, locale }) ?? t('creation.recap.nothing');
            const missing = errors(ctx).map((code) => t(`creation.error.${code}`));
            return (
              <PressableScale
                key={id}
                onPress={() => goTo(id)}
                pressedScale={0.99}
                accessibilityRole="button"
                accessibilityLabel={[t('creation.recap.rowLabel', { step: title, value }), ...missing].join(', ')}
                accessibilityHint={t('creation.recap.rowHint')}
                style={[styles.row, missing.length > 0 && styles.missing]}
              >
                <View style={styles.text}>
                  <Text variant="label" color="textMuted">
                    {title}
                  </Text>
                  <Text variant="body">{value}</Text>
                  {missing.map((text) => (
                    <Text key={text} variant="small" color="danger">
                      {text}
                    </Text>
                  ))}
                </View>
                <Icon name="chevron-right" color={colors.textMuted} size={18} />
              </PressableScale>
            );
          })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: hitTarget,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  missing: { borderColor: colors.danger },
  text: { flex: 1, gap: spacing.xxs },
});
