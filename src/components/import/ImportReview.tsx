import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetSection, StatTile, TileRow, ValueRow } from '@/components/characters';
import { Badge } from '@/components/spells';
import { Button, Text } from '@/components/ui';
import { formatSpeedValue } from '@/features/characters';
import { type ImportedCharacterDraft, type SpellPlanItem, type SpellResolution } from '@/features/import';
import { useClassName } from '@/hooks/useClassName';
import { useLocale, useT } from '@/i18n';
import { ABILITIES, abilityModifier, formatModifier, proficiencyBonus } from '@/rules';
import { colors, screenGutter, spacing } from '@/theme';
import { ImportSpells } from './ImportSpells';
import { useWarningText } from './useWarningText';

const WARNINGS_COLLAPSED = 4;

interface ImportReviewProps {
  draft: ImportedCharacterDraft;
  plan: readonly SpellPlanItem[];
  onResolve: (index: number, resolution: SpellResolution) => void;
  onEdit: () => void;
  onSave: () => void;
  saving: boolean;
  /** Shown above the buttons (save failed, sheet incomplete…). */
  message?: string | null;
  renderNotFoundAction?: ComponentProps['renderNotFoundAction'];
}

type ComponentProps = Parameters<typeof ImportSpells>[0];

/**
 * Review screen of an import: what was read (identity, classes, abilities,
 * combat), what to double-check, and the spells in three groups. Nothing is
 * saved from here until "Save"; "Edit before saving" opens the form.
 */
export function ImportReview({ draft, plan, onResolve, onEdit, onSave, saving, message, renderNotFoundAction }: ImportReviewProps) {
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const insets = useSafeAreaInsets();
  const warningText = useWarningText();
  const [allWarnings, setAllWarnings] = useState(false);
  const c = draft.character;
  const classes = c.classes ?? [];
  const level = classes.reduce((n, k) => n + k.level, 0);
  const classLine =
    classes.length === 0
      ? t('import.noClass')
      : classes.map((k) => [classLabel(k.classId), k.subclass ? `(${k.subclass})` : null, k.level].filter(Boolean).join(' ')).join(' · ');
  const abilities = c.abilities;
  const dexMod = abilities?.dexterity ? abilityModifier(abilities.dexterity) : 0;
  const initiative = dexMod + (c.initiativeBonus ?? 0);
  const speedFt = c.speedFt ?? 30;
  const toAdd = plan.filter((p) => p.resolution.kind === 'spell').length;
  const warnings = draft.warnings;
  const shownWarnings = allWarnings ? warnings : warnings.slice(0, WARNINGS_COLLAPSED);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text variant="small" color="textMuted">
          {t('import.intro')}
        </Text>

        <SheetSection title={t('import.section.identity')}>
          <View style={styles.identity}>
            <View style={styles.titleLine}>
              <Text variant="headline" style={styles.name} numberOfLines={2}>
                {c.name === '' ? '—' : c.name}
              </Text>
              <Badge label={t('edition.badge2014')} />
            </View>
            <Text variant="body" color="textMuted">
              {classLine}
              {level > 0 ? ` · ${t('import.level', { level })}` : ''}
            </Text>
            <Text variant="small" color="textMuted">
              {[c.species, c.background, c.alignment ? t(`alignment.${c.alignment}`) : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </SheetSection>

        <SheetSection title={t('import.section.abilities')}>
          <View style={styles.tiles}>
            <TileRow>
              {ABILITIES.slice(0, 3).map((a) => (
                <StatTile key={a} label={t(`ability.${a}.abbr`)} value={String(abilities?.[a] ?? '—')} sub={mod(abilities?.[a])} />
              ))}
            </TileRow>
            <TileRow>
              {ABILITIES.slice(3).map((a) => (
                <StatTile key={a} label={t(`ability.${a}.abbr`)} value={String(abilities?.[a] ?? '—')} sub={mod(abilities?.[a])} />
              ))}
            </TileRow>
          </View>
        </SheetSection>

        <SheetSection title={t('import.section.combat')}>
          <View style={styles.tiles}>
            <TileRow>
              <StatTile label={t('sheet.armorClassShort')} value={c.armorClassOverride == null ? '—' : String(c.armorClassOverride)} />
              <StatTile label={t('sheet.hitPointsShort')} value={String(c.hpMax ?? '—')} />
              <StatTile label={t('sheet.initiative')} value={formatModifier(initiative)} />
              <StatTile label={t('sheet.speed')} value={t('sheet.speedValue', { value: formatSpeedValue(speedFt, locale) })} />
            </TileRow>
          </View>
          {level >= 1 && level <= 20 ? (
            <ValueRow label={t('sheet.proficiencyBonus')} value={formatModifier(proficiencyBonus(level))} last />
          ) : null}
        </SheetSection>

        <SheetSection title={t('import.section.warnings')}>
          {warnings.length === 0 ? (
            <Text variant="small" color="textMuted">
              {t('import.noWarnings')}
            </Text>
          ) : (
            <View style={styles.warnings}>
              <Text variant="label" color="accent">
                {t('import.warningCount', { count: warnings.length })}
              </Text>
              {shownWarnings.map((w, i) => (
                <Bullet key={`${w.code}-${i}`}>{warningText(w)}</Bullet>
              ))}
              {warnings.length > WARNINGS_COLLAPSED ? (
                <Button
                  variant="ghost"
                  compact
                  label={allWarnings ? t('import.showLess') : t('import.showAll', { count: warnings.length - WARNINGS_COLLAPSED })}
                  onPress={() => setAllWarnings((v) => !v)}
                />
              ) : null}
            </View>
          )}
        </SheetSection>

        <SheetSection
          title={t('import.section.spells')}
          action={
            plan.length > 0 ? (
              <Text variant="label" color="textMuted">
                {t('import.spells.toAdd', { count: toAdd })}
              </Text>
            ) : undefined
          }
        >
          <View style={styles.spells}>
            <ImportSpells plan={plan} onResolve={onResolve} renderNotFoundAction={renderNotFoundAction} />
          </View>
        </SheetSection>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        {message ? (
          <Text variant="small" color="danger" accessibilityRole="alert">
            {message}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          <Button label={t('import.action.edit')} onPress={onEdit} disabled={saving} style={styles.button} />
          <Button
            label={saving ? t('import.action.saving') : t('import.action.save')}
            variant="primary"
            onPress={onSave}
            busy={saving}
            style={styles.button}
          />
        </View>
      </View>
    </View>
  );
}

function mod(score: number | undefined): string | undefined {
  return score === undefined ? undefined : formatModifier(abilityModifier(score));
}

function Bullet({ children }: { children: ReactNode }) {
  return (
    <View style={styles.bullet}>
      <View style={styles.dot} />
      <Text variant="small" style={styles.bulletText}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: screenGutter, gap: spacing.xl, paddingBottom: spacing.xxl },
  identity: { gap: spacing.xs, paddingVertical: spacing.sm },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flexShrink: 1 },
  tiles: { gap: spacing.sm, paddingVertical: spacing.sm },
  warnings: { gap: spacing.sm, paddingVertical: spacing.sm },
  bullet: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent, marginTop: 8 },
  bulletText: { flex: 1 },
  spells: { paddingVertical: spacing.sm },
  bar: {
    gap: spacing.sm,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  button: { flex: 1, paddingHorizontal: spacing.md },
});
