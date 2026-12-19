import type { TFunction } from 'i18next';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Badge, OptionSheet, useSpellBadges } from '@/components/spells';
import { Button, Segmented, Text } from '@/components/ui';
import {
  groupPlan,
  type IndexedPlanItem,
  type SpellPlanItem,
  type SpellResolution,
} from '@/features/import';
import type { SpellEntry } from '@/features/spells';
import { useLocale, useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

interface ImportSpellsProps {
  plan: readonly SpellPlanItem[];
  onResolve: (index: number, resolution: SpellResolution) => void;
  /**
   * Extension point for the AideDD spell import (not built yet): rendered
   * under each spell that is not in the grimoire, so that "import this
   * spell" can sit next to "skip" and "keep as a note" without changing this
   * screen. Absent today, so nothing dead is shown.
   */
  renderNotFoundAction?: (item: IndexedPlanItem) => ReactNode;
}

/** The spells of the sheet, in three groups: recognised, to choose, not found. */
export function ImportSpells({ plan, onResolve, renderNotFoundAction }: ImportSpellsProps) {
  const { t } = useT();
  const groups = groupPlan(plan);
  if (plan.length === 0) {
    return (
      <Text variant="small" color="textMuted">
        {t('import.spells.none')}
      </Text>
    );
  }
  return (
    <View style={styles.groups}>
      {groups.found.length > 0 ? (
        <Group title={t('import.spells.found')} hint={t('import.spells.foundHint')} count={groups.found.length}>
          {groups.found.map((item) => (
            <FoundRow key={item.index} item={item} />
          ))}
        </Group>
      ) : null}
      {groups.toChoose.length > 0 ? (
        <Group title={t('import.spells.toChoose')} hint={t('import.spells.toChooseHint')} count={groups.toChoose.length}>
          {groups.toChoose.map((item) => (
            <ChooseRow key={item.index} item={item} onResolve={onResolve} />
          ))}
        </Group>
      ) : null}
      {groups.notFound.length > 0 ? (
        <Group title={t('import.spells.notFound')} hint={t('import.spells.notFoundHint')} count={groups.notFound.length}>
          {groups.notFound.map((item) => (
            <NotFoundRow key={item.index} item={item} onResolve={onResolve} extra={renderNotFoundAction?.(item)} />
          ))}
        </Group>
      ) : null}
    </View>
  );
}

function Group({ title, hint, count, children }: { title: string; hint: string; count: number; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <Text variant="bodyStrong" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="label" color="textMuted">
          {count}
        </Text>
      </View>
      <Text variant="caption" color="textFaint">
        {hint}
      </Text>
      <View style={styles.rows}>{children}</View>
    </View>
  );
}

function levelText(t: TFunction, level: number): string {
  return level === 0 ? t('spellLevel.cantrip') : t('spellLevel.level', { level });
}

function FoundRow({ item }: { item: IndexedPlanItem }) {
  const { t } = useT();
  const { locale } = useLocale();
  if (item.match.kind !== 'found') return null;
  const spell = item.match.spell;
  return (
    <View style={styles.row} accessible>
      <View style={styles.rowMain}>
        <Text variant="body" numberOfLines={1}>
          {spell.text[locale].name}
        </Text>
        <Text variant="caption" color="textMuted">
          {levelText(t, item.imported.level)} · {t(`spellStatus.${item.imported.status}`)}
        </Text>
      </View>
    </View>
  );
}

function CandidateBadges({ spell }: { spell: SpellEntry }) {
  const badges = useSpellBadges(spell.source, spell.edition);
  return (
    <>
      {badges.map((b) => (
        <Badge key={b.key} label={b.label} tone={b.tone} />
      ))}
    </>
  );
}

function ChooseRow({ item, onResolve }: { item: IndexedPlanItem; onResolve: ImportSpellsProps['onResolve'] }) {
  const { t } = useT();
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  if (item.match.kind !== 'ambiguous') return null;
  const candidates = item.match.candidates;
  const chosen =
    item.resolution.kind === 'spell' ? candidates.find((c) => c.id === (item.resolution as { spellId: number }).spellId) : undefined;
  const choiceName = chosen ? chosen.text[locale].name : t('import.spells.skip');
  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text variant="caption" color="textMuted">
          {item.imported.name} · {levelText(t, item.imported.level)}
        </Text>
        <View style={styles.inline}>
          <Text variant="body" numberOfLines={1} style={styles.shrink}>
            {choiceName}
          </Text>
          {chosen ? <CandidateBadges spell={chosen} /> : null}
          {item.match.loose ? <Badge label={t('import.spells.looseMatch')} /> : null}
        </View>
      </View>
      <Button
        label={t('import.spells.change')}
        compact
        accessibilityLabel={t('import.spells.choiceLabel', { name: item.imported.name, choice: choiceName })}
        onPress={() => setOpen(true)}
      />
      <OptionSheet
        visible={open}
        title={t('import.spells.chooseTitle')}
        allLabel={t('import.spells.skipOption')}
        options={candidates.map((c) => ({ value: String(c.id), label: candidateLabel(c, locale, t) }))}
        selected={chosen ? String(chosen.id) : null}
        onSelect={(value) => onResolve(item.index, value === null ? { kind: 'skip' } : { kind: 'spell', spellId: Number(value) })}
        onClose={() => setOpen(false)}
        closeLabel={t('import.back')}
      />
    </View>
  );
}

function candidateLabel(spell: SpellEntry, locale: 'fr' | 'en', t: TFunction): string {
  const extra = [
    spell.edition === '2014' ? t('badge.edition2014') : null,
    spell.source === 'imported' ? t('badge.imported') : null,
    spell.source === 'custom' ? t('badge.custom') : null,
  ].filter((s): s is string => s !== null);
  return extra.length > 0 ? `${spell.text[locale].name} · ${extra.join(' · ')}` : spell.text[locale].name;
}

function NotFoundRow({
  item,
  onResolve,
  extra,
}: {
  item: IndexedPlanItem;
  onResolve: ImportSpellsProps['onResolve'];
  extra?: ReactNode;
}) {
  const { t } = useT();
  const value = item.resolution.kind === 'note' ? 'note' : 'skip';
  return (
    <View style={[styles.row, styles.rowStack]}>
      <View style={styles.rowMain}>
        <Text variant="body">{item.imported.name}</Text>
        <Text variant="caption" color="textMuted">
          {levelText(t, item.imported.level)}
        </Text>
      </View>
      <Segmented
        accessibilityLabel={item.imported.name}
        value={value}
        onChange={(v) => onResolve(item.index, { kind: v })}
        options={[
          { value: 'skip', label: t('import.spells.skip') },
          { value: 'note', label: t('import.spells.keepNote') },
        ]}
      />
      {extra}
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: spacing.xl },
  group: { gap: spacing.xs },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rows: { gap: spacing.xs, marginTop: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowStack: { flexDirection: 'column', alignItems: 'stretch' },
  rowMain: { flex: 1, gap: spacing.xxs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  shrink: { flexShrink: 1 },
});
