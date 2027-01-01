import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { Chip, ChipList, LevelHeader, SearchField, SpellRow } from '@/components/spells';
import { BottomSheet, Button, Segmented, Text } from '@/components/ui';
import type { SubclassSpell, SubclassSpellcasting } from '@/db';
import { EMPTY_FILTERS, buildSpellList, editionBadgeMode, filterByEdition, type GrimoireEdition, type SpellEntry } from '@/features/spells';
import { useClassIds } from '@/hooks/useClassIds';
import { useClassName } from '@/hooks/useClassName';
import { useSpellEntries } from '@/hooks/useSpellEntries';
import { useLocale, useT } from '@/i18n';
import { ABILITIES, getCustomClasses, isSrdClassId, spellcastingOf, type ClassId } from '@/rules';
import { colors, radii, screenGutter, spacing } from '@/theme';
import { LevelSteps } from './LevelSteps';

interface Magic {
  spells: readonly SubclassSpell[];
  spellcasting: SubclassSpellcasting | null;
}

interface SubclassMagicFieldsProps extends Magic {
  /** Null for a species: no spellcasting, and the levels are those of the character. */
  classId: ClassId | null;
  /** Rules of the subclass: the spells offered. */
  edition: GrimoireEdition;
  onChange: (patch: Partial<Magic>) => void;
}

const NEW_SPELLCASTING: SubclassSpellcasting = { ability: 'intelligence', list: 'wizard' };
/** Where most subclasses start; a class of the user says its own level. */
const SUBCLASS_LEVEL = 3;

/** What a subclass or a species gives to cast: spellcasting, when the class has none, and spells always prepared, by level. */
export function SubclassMagicFields({ classId, edition, spells, spellcasting, onChange }: SubclassMagicFieldsProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const classLabel = useClassName();
  const classIds = useClassIds();
  const { entries } = useSpellEntries();
  const [picking, setPicking] = useState(false);
  const bySlug = useMemo(() => new Map(entries.map((e) => [e.slug, e])), [entries]);
  const lists = classIds.filter((id) => spellcastingOf(id).progression !== 'none' || id === spellcasting?.list);
  const firstLevel = classId === null ? 1 : ((isSrdClassId(classId) ? undefined : getCustomClasses().get(classId)?.subclassLevel) ?? SUBCLASS_LEVEL);
  return (
    <>
      {classId !== null && spellcastingOf(classId).progression === 'none' ? (
        <View style={styles.section}>
          <Text variant="headline" color="accent" accessibilityRole="header">
            {t('origins.magic.casting')}
          </Text>
          <Segmented
            options={[
              { value: 'none', label: t('origins.magic.castingNone') },
              { value: 'third', label: t('origins.magic.castingThird') },
            ]}
            value={spellcasting ? 'third' : 'none'}
            onChange={(value) => onChange({ spellcasting: value === 'none' ? null : (spellcasting ?? NEW_SPELLCASTING) })}
            accessibilityLabel={t('origins.magic.casting')}
          />
          <Text variant="caption" color="textFaint">
            {t(spellcasting ? 'origins.magic.castingThirdHint' : 'origins.magic.castingHint')}
          </Text>
          {spellcasting ? (
            <>
              <Text variant="label" color="textMuted">
                {t('customClass.spellAbility')}
              </Text>
              <ChipList>
                {ABILITIES.map((ability) => (
                  <Chip
                    key={ability}
                    label={t(`ability.${ability}.name`)}
                    selected={spellcasting.ability === ability}
                    onPress={() => onChange({ spellcasting: { ...spellcasting, ability } })}
                  />
                ))}
              </ChipList>
              <Text variant="label" color="textMuted">
                {t('origins.magic.list')}
              </Text>
              <ChipList>
                {lists.map((list) => (
                  <Chip
                    key={list}
                    label={classLabel(list)}
                    selected={spellcasting.list === list}
                    onPress={() => onChange({ spellcasting: { ...spellcasting, list } })}
                  />
                ))}
              </ChipList>
            </>
          ) : null}
        </View>
      ) : null}

      <View style={styles.section}>
        <Text variant="headline" color="accent" accessibilityRole="header">
          {t(classId === null ? 'origins.magic.speciesSpells' : 'origins.magic.spells')}
        </Text>
        <Text variant="caption" color="textFaint">
          {t(classId === null ? 'origins.magic.speciesSpellsHint' : 'origins.magic.spellsHint')}
        </Text>
        {spells.map((s) => {
          // Deleted since: it gives nothing.
          const name = bySlug.get(s.slug)?.text[locale].name;
          if (!name) return null;
          return (
            <View key={s.slug} style={styles.spell}>
              <View style={styles.flex}>
                <Text variant="body">{name}</Text>
                <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
                  {classId === null ? t('origins.detail.levelHeader', { level: s.level }) : t('origins.detail.classLevel', { class: classLabel(classId), level: s.level })}
                </Text>
              </View>
              <LevelSteps
                name={name}
                level={s.level}
                onChange={(level) => onChange({ spells: spells.map((x) => (x.slug === s.slug ? { ...x, level } : x)) })}
                onRemove={() => onChange({ spells: spells.filter((x) => x.slug !== s.slug) })}
                removeLabel={t('origins.magic.removeSpell', { name })}
              />
            </View>
          );
        })}
        <View style={styles.start}>
          <Button label={t('origins.magic.addSpell')} icon="plus" compact onPress={() => setPicking(true)} />
        </View>
      </View>

      <BottomSheet visible={picking} title={t('origins.magic.addSpell')} closeLabel={t('grimoire.close')} onClose={() => setPicking(false)}>
        {picking ? (
          <SpellChoice
            entries={entries}
            edition={edition}
            taken={spells}
            onPick={({ slug }) => {
              setPicking(false);
              // Often several at the same level.
              onChange({ spells: [...spells, { slug, level: spells.at(-1)?.level ?? firstLevel }] });
            }}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}

interface SpellChoiceProps {
  entries: readonly SpellEntry[];
  edition: GrimoireEdition;
  taken: readonly SubclassSpell[];
  onPick: (entry: SpellEntry) => void;
}

/** The grimoire search, without the spells already given. */
function SpellChoice({ entries, edition, taken, onPick }: SpellChoiceProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const [search, setSearch] = useState('');
  const { items } = useMemo(() => {
    const free = filterByEdition(entries, edition).filter((e) => !taken.some((s) => s.slug === e.slug));
    return buildSpellList(free, { ...EMPTY_FILTERS, search }, locale);
  }, [entries, edition, taken, search, locale]);
  return (
    <>
      <SearchField value={search} onChangeText={setSearch} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) =>
          item.kind === 'header' ? (
            <LevelHeader level={item.level} count={item.count} />
          ) : (
            <SpellRow entry={item.entry} locale={locale} onPress={onPick} editionBadge={editionBadgeMode(edition)} />
          )
        }
        ListEmptyComponent={
          <Text variant="body" color="textMuted" style={styles.empty}>
            {t('grimoire.emptyTitle')}
          </Text>
        }
        keyboardShouldPersistTaps="handled"
        style={styles.list}
      />
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md, marginTop: spacing.md },
  flex: { flex: 1 },
  start: { flexDirection: 'row' },
  spell: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // The rows have the side padding of a screen.
  list: { marginTop: spacing.md, marginHorizontal: -screenGutter },
  empty: { padding: screenGutter },
});
