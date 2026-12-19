import { StyleSheet, View } from 'react-native';

import { OptionChoice } from '@/components/origins';
import { Text, TextField } from '@/components/ui';
import { ALIGNMENTS } from '@/db';
import type { TextChoice } from '@/features/creation';
import { useT } from '@/i18n';
import { spacing } from '@/theme';
import type { StepProps } from './types';

/** The nine alignments, and none. */
function AlignmentChoices({ ctx, update }: Pick<StepProps, 'ctx' | 'update'>) {
  const { t } = useT();
  const { alignment } = ctx.choices;
  return (
    <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('creation.step.alignment')}>
      <OptionChoice
        title={t('creation.alignment.none')}
        selected={alignment === null}
        onPress={() => update((c) => (c.alignment === null ? c : { ...c, alignment: null }))}
      >
        <Text variant="small" color="textMuted">
          {t('creation.alignment.noneHint')}
        </Text>
      </OptionChoice>
      {ALIGNMENTS.map((value) => (
        <OptionChoice
          key={value}
          title={t(`alignment.${value}`)}
          selected={alignment === value}
          onPress={() => update((c) => (c.alignment === value ? c : { ...c, alignment: value }))}
        />
      ))}
    </View>
  );
}

function StoryFields({ ctx, update, errors }: Pick<StepProps, 'ctx' | 'update' | 'errors'>) {
  const { t } = useT();
  const { choices } = ctx;
  const set = (field: TextChoice) => (value: string) => update((c) => ({ ...c, [field]: value }), 'text');
  const stories = ['appearance', 'personality', 'backstory'] as const;
  return (
    <>
      <TextField
        label={t('characterForm.name')}
        value={choices.name}
        onChangeText={set('name')}
        placeholder={t('characterForm.namePlaceholder')}
        autoCapitalize="words"
        error={errors.includes('nameRequired') ? t('creation.error.nameRequired') : null}
      />
      {stories.map((field) => (
        <TextField key={field} label={t(`characterForm.${field}`)} value={choices[field]} onChangeText={set(field)} multiline />
      ))}
    </>
  );
}

const Intro = ({ text }: { text: string }) => (
  <Text variant="body" color="textMuted">
    {text}
  </Text>
);

export function AlignmentStep({ ctx, update }: StepProps) {
  const { t } = useT();
  return (
    <>
      <Intro text={t('creation.alignment.intro')} />
      <AlignmentChoices ctx={ctx} update={update} />
    </>
  );
}

export function IdentityStep({ ctx, update, errors }: StepProps) {
  const { t } = useT();
  return (
    <>
      <Intro text={t('creation.identity.intro')} />
      <StoryFields ctx={ctx} update={update} errors={errors} />
    </>
  );
}

/** 2014: the alignment, the personality and the name are one step. */
export function PersonaStep({ ctx, update, errors }: StepProps) {
  const { t } = useT();
  return (
    <>
      <Intro text={t('creation.identity.introPersona')} />
      <StoryFields ctx={ctx} update={update} errors={errors} />
      <Text variant="headline" accessibilityRole="header">
        {t('creation.step.alignment')}
      </Text>
      <Intro text={t('creation.alignment.intro')} />
      <AlignmentChoices ctx={ctx} update={update} />
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
});
