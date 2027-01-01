import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SearchField } from '@/components/spells';
import { Button, Icon, PressableScale, Text } from '@/components/ui';
import { primaryClass, spellCountsFor, spellListClass, stepSpells, toggled, type StepSpell } from '@/features/creation';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useLocale, useT } from '@/i18n';
import { colors, hitTarget, radii, schoolColors, spacing } from '@/theme';
import { Heading, Intro } from './parts';
import type { StepProps } from './types';

/** Cantrips and spells of the class, SRD and the user's own, in the numbers of the class table when the app knows it. */
export function SpellsStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const guard = useNavigationGuard();
  const [search, setSearch] = useState('');
  const chosen = primaryClass(ctx.choices);
  const list = useMemo(() => stepSpells(ctx, search, locale), [ctx, search, locale]);
  if (!chosen) return null;
  const { cantrips, spells } = ctx.choices;
  const is2014 = ctx.edition === '2014';
  const counts = spellCountsFor(ctx);
  const listClass = spellListClass(ctx.choices, chosen.classId);
  const otherEdition = is2014 ? '2024' : '2014';
  const rows = (items: StepSpell[], picked: string[], count: number, set: (next: string[]) => void) =>
    items.map((spell) => (
      <SpellPick
        key={spell.slug}
        spell={spell}
        selected={picked.includes(spell.slug)}
        school={t(`school.${spell.school}`)}
        onPress={() => set(toggled(picked, spell.slug, count))}
      />
    ));
  const extraCantrip = ['divine-order', 'primal-order'].some((id) => ctx.choices.classOptions[id]?.some((o) => o === 'thaumaturge' || o === 'magician'));
  return (
    <>
      <Intro text={t(listClass !== chosen.classId ? 'creation.guide.spells.introSubclass' : counts.open ? 'creation.guide.spells.introCustom' : is2014 ? 'creation.guide.spells.intro2014' : 'creation.guide.spells.intro')} />
      {counts.open && search.trim() === '' && list.cantrips.length + list.spells.length === 0 ? (
        <Text variant="small" color="textMuted">
          {t('creation.guide.spells.noneCustom')}
        </Text>
      ) : null}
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
      <SearchField value={search} onChangeText={setSearch} />
      <Button
        label={t('grimoire.createSpell')}
        icon="plus"
        onPress={() => guard(() => router.push({ pathname: '/spell/custom', params: { classId: listClass, back: '1' } }))}
      />
      {search.trim() !== '' && list.cantrips.length + list.spells.length === 0 ? (
        <View style={styles.list}>
          <Text variant="body" color="textMuted" accessibilityLiveRegion="polite">
            {list.elsewhere.length > 0
              ? t('creation.guide.spells.inOtherEdition', { edition: otherEdition })
              : t('grimoire.emptyTitle')}
          </Text>
          {list.elsewhere.map((spell) => (
            <View key={spell.slug} style={styles.elsewhere}>
              <Button
                label={spell.label}
                variant="ghost"
                accessibilityLabel={t('creation.guide.spells.viewLabel', { name: spell.label })}
                onPress={() => guard(() => router.push({ pathname: '/spell/[slug]', params: { slug: spell.slug } }))}
                style={styles.text}
              />
              <Button
                label={t('creation.guide.spells.copy')}
                icon="copy"
                compact
                accessibilityLabel={t('creation.guide.spells.copyLabel', { name: spell.label })}
                onPress={() => guard(() => router.push({ pathname: '/spell/custom', params: { copy: spell.slug, back: '1' } }))}
              />
            </View>
          ))}
        </View>
      ) : null}
      {counts.cantrips > 0 && (!counts.open || list.cantrips.length > 0) ? (
        <View style={styles.list}>
          <Heading>
            {counts.open
              ? t('creation.guide.spells.cantripsOpen', { picked: cantrips.length })
              : t('creation.guide.spells.cantrips', { picked: cantrips.length, count: counts.cantrips })}
          </Heading>
          {cantrips.length === counts.cantrips ? (
            <Text variant="caption" color="textMuted">
              {t('creation.guide.spells.full')}
            </Text>
          ) : null}
          {rows(list.cantrips, cantrips, counts.cantrips, (next) => update((c) => ({ ...c, cantrips: next })))}
        </View>
      ) : null}
      {counts.spells > 0 && (!counts.open || list.spells.length > 0) ? (
        <View style={styles.list}>
          <Heading>
            {counts.open
              ? t('creation.guide.spells.spellsOpen', { picked: spells.length, level: counts.maxLevel })
              : t('creation.guide.spells.spells', { picked: spells.length, count: counts.spells, level: counts.maxLevel })}
          </Heading>
          {spells.length === counts.spells ? (
            <Text variant="caption" color="textMuted">
              {t('creation.guide.spells.full')}
            </Text>
          ) : null}
          {rows(list.spells, spells, counts.spells, (next) => update((c) => ({ ...c, spells: next })))}
        </View>
      ) : null}
    </>
  );
}

function SpellPick({ spell, selected, school, onPress }: { spell: StepSpell; selected: boolean; school: string; onPress: () => void }) {
  const { t } = useT();
  const label = spell.custom ? `${spell.label} · ${t('badge.custom')}` : spell.label;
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
  elsewhere: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
