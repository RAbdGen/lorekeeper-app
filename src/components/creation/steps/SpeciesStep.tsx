import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { CreateCard, CustomText, OptionChoice, openCustomForm } from '@/components/origins';
import { Chip } from '@/components/spells';
import { Text } from '@/components/ui';
import { backgroundSkills, chooseSpecies, chooseSpeciesOption, speciesSkillChoice } from '@/features/creation';
import { findCustom, speciesEntries, speciesWithOption, type OriginEntry } from '@/features/origins';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { sortByLabel, useLocale, useT } from '@/i18n';
import { spacing } from '@/theme';
import { DigestView } from '../DigestView';
import { OriginChoices } from './OriginChoices';
import type { StepProps } from './types';

/** Species (2024) or race (2014), then its lineage, legacy, ancestry or subrace. */
export function SpeciesStep({ ctx, update, optionsFailed, retryOptions }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const { lookup, edition, choices } = ctx;
  const entries = useMemo(() => speciesEntries(lookup, locale), [lookup, locale]);
  return (
    <OriginChoices
      kind="species"
      label={t(edition === '2014' ? 'origins.title.race' : 'origins.title.species')}
      intro={t(edition === '2014' ? 'creation.species.introRace' : 'creation.species.intro')}
      entries={entries}
      current={choices.species}
      onChoose={(entry) => update((c) => chooseSpecies(c, entry.ref, entry.name))}
      below={(entry) => (
        <>
          <Options entry={entry} ctx={ctx} update={update} />
          <SkillPick ctx={ctx} update={update} />
        </>
      )}
      ctx={ctx}
      optionsFailed={optionsFailed}
      retryOptions={retryOptions}
    />
  );
}

function Options({ entry, ctx, update }: Pick<StepProps, 'ctx' | 'update'> & { entry: OriginEntry }) {
  const { t } = useT();
  const router = useRouter();
  const guard = useNavigationGuard();
  if (entry.options.length === 0) return null;
  const kind = entry.summary.kind === 'species' ? entry.summary.optionKind : null;
  const title = kind ? t(`origins.chooseOption.${kind}`) : t('creation.species.options', { name: entry.name });
  return (
    <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={title}>
      <Text variant="bodyStrong">{title}</Text>
      {entry.options.map((option) => {
        const custom = findCustom(ctx.lookup, option.ref);
        return (
          <OptionChoice
            key={option.ref}
            title={option.name}
            selected={option.ref === ctx.choices.species?.optionRef}
            onPress={() => update((c) => chooseSpeciesOption(c, entry.ref, option.ref, speciesWithOption(entry.name, option.name)))}
            badges={{ tier: option.tier, edition: option.edition, characterEdition: ctx.edition }}
          >
            {custom ? <CustomText origin={custom} /> : <DigestView kind="species_option" optionRef={option.ref} catalog={ctx.lookup.catalog} />}
          </OptionChoice>
        );
      })}
      <CreateCard
        title={t('creation.create')}
        onPress={() => guard(() => openCustomForm(router, { kind: 'species_option', parentRef: entry.ref }))}
      />
    </View>
  );
}

/** The skill the species lets pick (Elf, Human): the ones the background already gives are not offered (the class comes after). */
function SkillPick({ ctx, update }: Pick<StepProps, 'ctx' | 'update'>) {
  const { t } = useT();
  const { locale } = useLocale();
  const from = speciesSkillChoice(ctx);
  if (!from) return null;
  const { speciesSkill } = ctx.choices;
  const taken = backgroundSkills(ctx);
  return (
    <View style={styles.options}>
      <Text variant="bodyStrong">{t('creation.species.skillTitle')}</Text>
      <Text variant="small" color="textMuted">
        {t('creation.species.skillHint')}
      </Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('creation.species.skillTitle')}>
        {sortByLabel(from, (s) => t(`skill.${s}`), locale)
          .filter((s) => !taken.includes(s))
          .map((skill) => (
            <Chip
              key={skill}
              label={t(`skill.${skill}`)}
              selected={speciesSkill === skill}
              onPress={() => update((c) => ({ ...c, speciesSkill: skill }))}
            />
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  options: { gap: spacing.sm, paddingBottom: spacing.sm },
});
