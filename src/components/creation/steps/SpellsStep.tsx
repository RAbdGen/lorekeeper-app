import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { classSpellsByName, primaryClass, spellCountsFor, spellName, toggled } from '@/features/creation';
import { useLocale, useT } from '@/i18n';
import { colors, hitTarget, radii, schoolColors, spacing } from '@/theme';
import { Heading, Intro } from './parts';
import type { StepProps } from './types';
import type { SrdSpellInput } from '@/db';

/** Cantrips and spells of the class, from the SRD list, in the numbers of the class table. */
export function SpellsStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const chosen = primaryClass(ctx.choices);
  const classId = chosen?.classId;
  const list = useMemo(() => (classId ? classSpellsByName(classId, ctx.edition, locale) : []), [classId, ctx.edition, locale]);
  if (!chosen) return null;
  const { cantrips, spells } = ctx.choices;
  const is2014 = ctx.edition === '2014';
  const counts = spellCountsFor(ctx);
  const levelsOf = (spell: SrdSpellInput) => spell.level >= 1 && spell.level <= counts.maxLevel;
  const rows = (items: SrdSpellInput[], picked: string[], count: number, set: (next: string[]) => void) =>
    items.map((spell) => (
      <SpellPick
        key={spell.slug}
        spell={spell}
        label={spellName(spell, locale)}
        selected={picked.includes(spell.slug)}
        school={t(`school.${spell.school}`)}
        onPress={() => set(toggled(picked, spell.slug, count))}
      />
    ));
  const extraCantrip = ['divine-order', 'primal-order'].some((id) => ctx.choices.classOptions[id]?.some((o) => o === 'thaumaturge' || o === 'magician'));
  return (
    <>
      <Intro text={t(is2014 ? 'creation.guide.spells.intro2014' : 'creation.guide.spells.intro')} />
      {is2014 && ['cleric', 'druid'].includes(chosen.classId) ? (
        <Text variant="small" color="textMuted">
          {t('creation.guide.spells.prepareNote2014', { ability: t('ability.wisdom.name') })}
        </Text>
      ) : null}
      {is2014 && chosen.classId === 'wizard' ? (
        <Text variant="small" color="textMuted">
          {t('creation.guide.spells.spellbookNote2014')}
        </Text>
      ) : null}
      {extraCantrip ? (
        <Text variant="small" color="accent">
          {t('creation.guide.spells.extraCantrip')}
        </Text>
      ) : null}
      {!is2014 && chosen.classId === 'wizard' ? (
        <Text variant="small" color="textMuted">
          {t('creation.guide.spells.wizardNote')}
        </Text>
      ) : null}
      {counts.cantrips > 0 ? (
        <View style={styles.list}>
          <Heading>{t('creation.guide.spells.cantrips', { picked: cantrips.length, count: counts.cantrips })}</Heading>
          {cantrips.length === counts.cantrips ? (
            <Text variant="caption" color="textMuted">
              {t('creation.guide.spells.full')}
            </Text>
          ) : null}
          {rows(list.filter((s) => s.level === 0), cantrips, counts.cantrips, (next) => update((c) => ({ ...c, cantrips: next })))}
        </View>
      ) : null}
      {counts.spells > 0 ? (
        <View style={styles.list}>
          <Heading>{t('creation.guide.spells.spells', { picked: spells.length, count: counts.spells, level: counts.maxLevel })}</Heading>
          {spells.length === counts.spells ? (
            <Text variant="caption" color="textMuted">
              {t('creation.guide.spells.full')}
            </Text>
          ) : null}
          {rows(list.filter(levelsOf), spells, counts.spells, (next) => update((c) => ({ ...c, spells: next })))}
        </View>
      ) : null}
    </>
  );
}

function SpellPick({ spell, label, selected, school, onPress }: { spell: SrdSpellInput; label: string; selected: boolean; school: string; onPress: () => void }) {
  const { t } = useT();
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={0.99}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${label}, ${spell.level === 0 ? t('spellLevel.cantrip') : t('spellLevel.level', { level: spell.level })}, ${school}`}
      style={[styles.row, selected && styles.rowOn]}
    >
      <View style={[styles.box, selected && styles.boxOn]}>{selected ? <Icon name="check" color={colors.onAccent} size={14} /> : null}</View>
      <View style={styles.text}>
        <Text variant="bodyStrong">{label}</Text>
        <Text variant="caption" style={{ color: schoolColors[spell.school] }}>
          {`${school}${spell.level > 0 ? ` · ${t('spellLevel.level', { level: spell.level })}` : ''}`}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: hitTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowOn: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  box: { width: 22, height: 22, borderRadius: radii.sm, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  boxOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  text: { flex: 1, gap: spacing.xxs },
});
