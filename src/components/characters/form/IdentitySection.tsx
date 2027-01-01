import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { OriginField, openPicker } from '@/components/origins';
import { Chip, ChipList } from '@/components/spells';
import { Segmented, Text, TextField } from '@/components/ui';
import { CHARACTER_EDITIONS, SPELL_RULESETS, type CharacterEdition, type SpellRuleset } from '@/db';
import {
  clearDraftBackground,
  clearDraftSpecies,
  offeredOriginals,
  restoreDraftBackground,
  restoreDraftSpecies,
  setDraftBackground,
  setDraftEdition,
  setDraftSpecies,
  setDraftSpellRuleset,
} from '@/features/characters';
import { resolveBackground, resolveSpecies } from '@/features/origins';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useLocale, useT } from '@/i18n';

import { AlignmentGrid } from '../AlignmentGrid';
import { Hint } from './parts';
import { styles } from './styles';
import type { SectionProps } from './types';

export function IdentitySection({ draft, update, errorText, lookup, request }: SectionProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const species = resolveSpecies(lookup, draft, locale);
  const background = resolveBackground(lookup, draft, locale);
  const offered = useMemo(() => offeredOriginals(draft, lookup), [draft, lookup]);
  const speciesLabel = draft.edition === '2014' ? t('origins.field.race') : t('origins.field.species');
  const guard = useNavigationGuard();
  const openSpecies = () => {
    const requestId = request((result) => {
      if (result.kind === 'species') update((d) => setDraftSpecies(d, result.speciesRef, result.optionRef, result.label));
    });
    openPicker(router, 'species', {
      requestId,
      edition: draft.edition,
      current: draft.speciesRef,
      currentOption: draft.speciesOptionRef,
      text: draft.originals.species ?? (draft.speciesRef ? null : draft.species),
    });
  };
  const openBackground = () => {
    const requestId = request((result) => {
      if (result.kind === 'background') update((d) => setDraftBackground(d, result.ref, result.label));
    });
    openPicker(router, 'background', {
      requestId,
      edition: draft.edition,
      current: draft.backgroundRef,
      text: draft.originals.background ?? (draft.backgroundRef ? null : draft.background),
    });
  };
  const editions = CHARACTER_EDITIONS.map((value) => ({ value, label: t(`edition.${value}`) }));
  const rulesets = SPELL_RULESETS.map((value) => ({ value, label: t(`spellRuleset.${value}`) }));
  return (
    <>
      <TextField
        label={t('characterForm.name')}
        value={draft.name}
        onChangeText={(name) => update((d) => ({ ...d, name }))}
        placeholder={t('characterForm.namePlaceholder')}
        autoCapitalize="words"
        error={errorText('name')}
      />
      <OriginField
        label={speciesLabel}
        value={species}
        placeholder={draft.edition === '2014' ? t('origins.field.chooseRace') : t('origins.field.chooseSpecies')}
        characterEdition={draft.edition}
        onPress={() => guard(openSpecies)}
        onClear={() => update(clearDraftSpecies)}
        original={offered.species}
        onRestore={() => update(restoreDraftSpecies)}
      />
      <OriginField
        label={t('origins.field.background')}
        value={background}
        placeholder={t('origins.field.chooseBackground')}
        characterEdition={draft.edition}
        onPress={() => guard(openBackground)}
        onClear={() => update(clearDraftBackground)}
        original={offered.background}
        onRestore={() => update(restoreDraftBackground)}
      />
      <View style={styles.field}>
        <Text variant="label" color="textMuted">
          {t('characterForm.alignment')}
        </Text>
        <AlignmentGrid value={draft.alignment} onChange={(alignment) => update((d) => ({ ...d, alignment }))} />
        <ChipList>
          <Chip label={t('characterForm.alignmentNone')} selected={draft.alignment === null} onPress={() => update((d) => ({ ...d, alignment: null }))} />
        </ChipList>
      </View>
      <View style={styles.field}>
        <Text variant="label" color="textMuted">
          {t('edition.label')}
        </Text>
        <Segmented<CharacterEdition>
          options={editions}
          value={draft.edition}
          onChange={(edition) => update((d) => setDraftEdition(d, edition))}
          accessibilityLabel={t('edition.label')}
        />
        <Hint>{t('characterForm.editionHint')}</Hint>
      </View>
      <View style={styles.field}>
        <Text variant="label" color="textMuted">
          {t('spellRuleset.label')}
        </Text>
        <Segmented<SpellRuleset>
          options={rulesets}
          value={draft.spellRuleset}
          onChange={(ruleset) => update((d) => setDraftSpellRuleset(d, ruleset))}
          accessibilityLabel={t('spellRuleset.label')}
        />
        <Hint>{t(`spellRuleset.hint.${draft.spellRuleset}`)}</Hint>
      </View>
    </>
  );
}
