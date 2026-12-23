import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Badge, useSpellBadges } from '@/components/spells';
import { Button, PressableScale, Text } from '@/components/ui';
import {
  COINS,
  PROFICIENCY_KINDS,
  type Character,
  type CharacterFeature,
  type CharacterSpell,
  type Locale,
  type SpellRuleset,
  type ResourceState,
  type SpellSlotState,
} from '@/db';
import {
  formatInteger,
  formatSpeedValue,
  groupByLevel,
  outOfMode,
  spellEditionBadgeMode,
  type AutoFeatureGroup,
  type SheetNumbers,
} from '@/features/characters';
import { normalizeText } from '@/features/spells';
import { useAttackLine } from '@/hooks/useAttackLine';
import { useClassName } from '@/hooks/useClassName';
import { useT } from '@/i18n';
import { formatModifier } from '@/rules';
import { colors, radii, schoolColors, spacing } from '@/theme';
import { FeatureItem } from './FeatureItem';
import { RankMark, ResourceTrack, SheetSection, SlotTrack, StatTile, TileRow, ValueRow, Prose } from './SheetParts';

interface TabProps {
  character: Character;
  numbers: SheetNumbers;
  locale: Locale;
}

interface OverviewTabProps extends TabProps {
  onOpenPlay: () => void;
  onOpenXp: () => void;
  onToggleInspiration: () => void;
}

export function OverviewTab({ character, numbers, locale, onOpenPlay, onOpenXp, onToggleInspiration }: OverviewTabProps) {
  const { t } = useT();
  const { nextLevelXp } = numbers;
  return (
    <View style={styles.tab}>
      <TileRow>
        <StatTile
          label={t('sheet.armorClass')}
          value={String(numbers.armorClass.value)}
          computed={numbers.armorClass}
        />
        <StatTile
          label={t('sheet.hitPoints')}
          value={`${character.hpCurrent}/${character.hpMax}`}
          sub={character.hpTemp > 0 ? t('sheet.tempHp', { value: character.hpTemp }) : undefined}
          hint={t('play.openHint')}
          onPress={onOpenPlay}
        />
        <StatTile label={t('sheet.initiative')} value={formatModifier(numbers.initiative)} />
      </TileRow>
      <TileRow>
        <StatTile
          label={t('sheet.speed')}
          value={t('sheet.speedValue', { value: formatSpeedValue(character.speedFt, locale) })}
        />
        <StatTile label={t('sheet.proficiencyBonus')} value={formatModifier(numbers.proficiencyBonus)} />
        <StatTile
          label={t('sheet.passivePerception')}
          value={String(numbers.passivePerception.value)}
          computed={numbers.passivePerception}
        />
      </TileRow>

      <TileRow>
        <StatTile
          label={t('sheet.inspiration')}
          value={t(character.inspiration ? 'sheet.inspirationOn' : 'sheet.inspirationOff')}
          selected={character.inspiration}
          hint={t('play.inspiration.hint')}
          onPress={onToggleInspiration}
        />
        <StatTile
          label={t('play.xp.label')}
          value={formatInteger(character.xp, locale)}
          sub={
            nextLevelXp === null
              ? undefined
              : character.xp >= nextLevelXp
                ? t('play.xp.ready', { level: character.level + 1 })
                : t('sheet.nextLevel', { xp: formatInteger(nextLevelXp, locale) })
          }
          hint={t('play.xp.hint')}
          onPress={onOpenXp}
        />
      </TileRow>

      <SheetSection title={t('sheet.abilities')}>
        <View style={styles.abilityGrid}>
          {numbers.abilities.map((a) => (
            <View
              key={a.ability}
              style={styles.ability}
              accessible
              accessibilityLabel={`${t(`ability.${a.ability}.name`)}, ${a.score}, ${formatModifier(a.modifier)}`}
            >
              <Text variant="caption" color="textMuted">
                {t(`ability.${a.ability}.abbr`)}
              </Text>
              <Text variant="title">{formatModifier(a.modifier)}</Text>
              <View style={styles.scorePill}>
                <Text variant="label">{a.score}</Text>
              </View>
            </View>
          ))}
        </View>
      </SheetSection>

      <SheetSection title={t('sheet.savingThrows')}>
        {numbers.abilities.map((a, i) => (
          <ValueRow
            key={a.ability}
            label={t(`ability.${a.ability}.name`)}
            value={formatModifier(a.save.value)}
            computed={a.save}
            mark={<RankMark rank={a.saveProficient ? 1 : 0} />}
            last={i === numbers.abilities.length - 1}
          />
        ))}
      </SheetSection>

      <SheetSection title={t('sheet.hitDice')}>
        {numbers.hitDice.length === 0 ? (
          <Text variant="small" color="textFaint" style={styles.padded}>
            {t('sheet.empty')}
          </Text>
        ) : (
          numbers.hitDice.map((pool, i) => (
            <ValueRow
              key={pool.die}
              label={`d${pool.die}`}
              value={t('sheet.hitDiceValue', { available: pool.available, total: pool.total, die: pool.die })}
              last={i === numbers.hitDice.length - 1}
            />
          ))
        )}
      </SheetSection>

      <SheetSection title={t('sheet.deathSaves')}>
        <DeathSaveRow label={t('sheet.successes')} count={character.deathSaves.successes} tone="accent" />
        <DeathSaveRow label={t('sheet.failures')} count={character.deathSaves.failures} tone="danger" last />
      </SheetSection>

    </View>
  );
}

export function DeathSaveRow({ label, count, tone, last }: { label: string; count: number; tone: 'accent' | 'danger'; last?: boolean }) {
  return (
    <View style={[styles.deathRow, !last && styles.rule]} accessible accessibilityLabel={`${label}, ${count}/3`}>
      <Text variant="body" style={styles.flex}>
        {label}
      </Text>
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={[styles.deathPip, { borderColor: colors[tone] }, i < count && { backgroundColor: colors[tone] }]}
        />
      ))}
    </View>
  );
}

export function SkillsTab({ numbers, locale }: TabProps) {
  const { t } = useT();
  const skills = useMemo(
    () =>
      [...numbers.skills].sort((a, b) => {
        const x = normalizeText(t(`skill.${a.skill}`));
        const y = normalizeText(t(`skill.${b.skill}`));
        return x < y ? -1 : x > y ? 1 : 0;
      }),
    // The translated names change with the locale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [numbers.skills, locale, t],
  );
  return (
    <View style={styles.tab}>
      <SheetSection title={t('sheet.skills')}>
        {skills.map((s, i) => (
          <ValueRow
            key={s.skill}
            label={`${t(`skill.${s.skill}`)}  ·  ${t(`ability.${s.ability}.abbr`)}`}
            value={formatModifier(s.bonus.value)}
            computed={s.bonus}
            mark={<RankMark rank={s.rank} />}
            last={i === skills.length - 1}
          />
        ))}
      </SheetSection>
      <View style={styles.legend}>
        <RankMark rank={1} />
        <Text variant="caption" color="textMuted">
          {t('sheet.proficientLabel')}
        </Text>
        <RankMark rank={2} />
        <Text variant="caption" color="textMuted">
          {t('sheet.expertiseLabel')}
        </Text>
        <View style={styles.legendDot} />
        <Text variant="caption" color="textMuted" style={styles.flex}>
          {t('sheet.overridden', { value: '…' })}
        </Text>
      </View>
    </View>
  );
}

interface SpellsTabProps extends TabProps {
  spells: CharacterSpell[];
  slots: SpellSlotState;
  onOpenSpell: (spell: CharacterSpell) => void;
  onManageSpells: () => void;
}

export function SpellsTab({ character, numbers, spells, slots, onOpenSpell, onManageSpells }: SpellsTabProps) {
  const { t } = useT();
  const classLabel = useClassName();
  const groups = useMemo(() => groupByLevel(spells), [spells]);
  const shownSlots = slots.slots.filter((s) => s.max > 0);
  return (
    <View style={styles.tab}>
      {numbers.spellcasting.length > 0 ? (
        <SheetSection title={t('sheet.spellcasting')}>
          {numbers.spellcasting.map((line, i) => (
            <View key={line.classId} style={[styles.casting, i < numbers.spellcasting.length - 1 && styles.rule]}>
              <Text variant="bodyStrong">{classLabel(line.classId)}</Text>
              <TileRow>
                <StatTile label={t('sheet.spellcastingAbility')} value={t(`ability.${line.ability}.abbr`)} />
                <StatTile label={t('sheet.spellSaveDc')} value={String(line.saveDc.value)} computed={line.saveDc} />
                <StatTile label={t('sheet.spellAttack')} value={formatModifier(line.attack.value)} computed={line.attack} />
              </TileRow>
            </View>
          ))}
        </SheetSection>
      ) : null}

      <SheetSection title={t('sheet.spellSlots')}>
        {shownSlots.length === 0 && !slots.pact ? (
          <Text variant="small" color="textFaint" style={styles.padded}>
            {t('sheet.noSlots')}
          </Text>
        ) : (
          <View style={styles.slots}>
            {shownSlots.map((s) => (
              <SlotTrack
                key={s.level}
                label={t('sheet.slotLevel', { level: s.level })}
                max={s.max}
                used={s.used}
                a11yLabel={t('sheet.slotsLabel', { used: s.used, max: s.max, level: s.level })}
              />
            ))}
            {slots.pact ? (
              <SlotTrack
                label={`${t('sheet.pactSlots')} · ${slots.pact.level}`}
                max={slots.pact.max}
                used={slots.pact.used}
                a11yLabel={`${t('sheet.pactSlots')}, ${t('sheet.slotsLabel', {
                  used: slots.pact.used,
                  max: slots.pact.max,
                  level: slots.pact.level,
                })}`}
              />
            ) : null}
          </View>
        )}
      </SheetSection>

      <SheetSection title={t('sheet.spells')}>
        {groups.length === 0 ? (
          <Text variant="small" color="textFaint" style={styles.padded}>
            {t('sheet.noSpells')}
          </Text>
        ) : (
          groups.map((group) => (
            <View key={group.level} style={styles.spellGroup}>
              <Text variant="label" color="accent" accessibilityRole="header" style={styles.groupTitle}>
                {group.level === 0 ? t('spellLevel.cantrip') : t('spellLevel.level', { level: group.level })}
              </Text>
              {group.spells.map((s) => (
                <SheetSpellRow key={s.id} spell={s} ruleset={character.spellRuleset} onOpen={onOpenSpell} />
              ))}
            </View>
          ))
        )}
      </SheetSection>
      <Text variant="caption" color="textFaint">
        {t('spellRuleset.sheetLine', { ruleset: t(`spellRuleset.${character.spellRuleset}`) })}
      </Text>
      <Button label={t('sheet.manageSpells')} icon="plus" onPress={onManageSpells} block />
      {character.edition === '2014' ? (
        <Text variant="caption" color="textFaint">
          {t('sheet.edition2014Notice')}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * One spell of the sheet. Its badges sit under the name, as in the spell picker (the name stays readable): the
 * edition as the picker shows it for this ruleset, and "Not in 2014 mode" when the ruleset does not allow it.
 */
function SheetSpellRow({
  spell,
  ruleset,
  onOpen,
}: {
  spell: CharacterSpell;
  ruleset: SpellRuleset;
  onOpen: (spell: CharacterSpell) => void;
}) {
  const { t } = useT();
  const classLabel = useClassName();
  const editionBadges = useSpellBadges(spell.spell.source, spell.spell.edition, spellEditionBadgeMode(ruleset));
  const outYear = outOfMode(spell.spell, ruleset);
  const outLabel = outYear ? t('spellRuleset.outOfMode', { year: outYear }) : null;
  const detail = [t(`spellStatus.${spell.status}`), spell.sourceClass ? classLabel(spell.sourceClass) : t('sheet.viaOther')].join(' · ');
  // Read as one sentence: name, status and class, then every badge the row shows.
  const spoken = [spell.spell.name, detail, ...(outLabel ? [outLabel] : []), ...editionBadges.map((b) => b.label)].join(', ');
  return (
    <PressableScale
      onPress={() => onOpen(spell)}
      pressedScale={0.985}
      accessibilityRole="link"
      accessibilityLabel={spoken}
      style={styles.spellRow}
    >
      <View style={[styles.dot, { backgroundColor: schoolColors[spell.spell.school] }]} />
      <View style={styles.flex}>
        <Text variant="body" numberOfLines={2}>
          {spell.spell.name}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {detail}
        </Text>
        {outLabel || editionBadges.length > 0 ? (
          <View style={styles.spellBadges}>
            {outLabel ? <Badge label={outLabel} tone="accent" /> : null}
            {editionBadges.map((badge) => (
              <Badge key={badge.key} label={badge.label} tone={badge.tone} />
            ))}
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
}

interface FeaturesTabProps extends TabProps {
  resources: ResourceState[];
  featureUses: Record<string, number>;
  /** The features of the rules and of the user's options, see `autoFeatures`. */
  groups: AutoFeatureGroup[];
  /** A row of the sheet (its id) or a feature of the rules (its key). */
  onPin: (feature: number | string, pinned: boolean) => void;
}

export function FeaturesTab({ character, numbers, locale, resources, featureUses, groups, onPin }: FeaturesTabProps) {
  const { t } = useT();
  const attackLine = useAttackLine();
  const costText = (cost: CharacterFeature['cost'] | undefined) => {
    const resource = cost && resources.find((r) => r.id === cost.resource)?.name[locale];
    return cost && t(resource ? 'play.power.costOf' : 'play.power.cost', { cost: cost.amount, resource });
  };
  return (
    <View style={styles.tab}>
      {resources.length > 0 ? (
        <SheetSection title={t('play.resources.title')}>
          {resources.map((r) => {
            const name = r.name[locale];
            return (
              <ResourceTrack
                key={r.id}
                name={name}
                max={r.max}
                used={r.used}
                pool={r.kind === 'pool'}
                a11yLabel={t('play.resources.label', { name, available: r.available, max: r.max })}
              />
            );
          })}
        </SheetSection>
      ) : null}
      <Text variant="caption" color="textFaint">
        {t('play.pin.hint')}
      </Text>
      {groups.map((group) => (
        <SheetSection key={group.key} title={group.title}>
          {group.features.map((f) => {
            const pinned = character.pinnedFeatures.includes(f.key);
            return (
              <FeatureItem
                key={f.key}
                name={f.name}
                detail={[
                  f.level === null ? null : t('origins.detail.levelHeader', { level: f.level }),
                  f.limits?.maxUses && t('sheet.uses', { spent: Math.min(featureUses[f.key] ?? 0, f.limits.maxUses), max: f.limits.maxUses }),
                  f.limits?.recovery && t(`recovery.${f.limits.recovery}`),
                  costText(f.limits?.cost),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                text={f.text}
                custom={f.custom}
                pinned={pinned}
                onTogglePin={() => onPin(f.key, !pinned)}
              />
            );
          })}
        </SheetSection>
      ))}
      <SheetSection title={t('sheet.features')}>
        {character.features.length === 0 ? (
          <Text variant="small" color="textFaint" style={styles.padded}>
            {t('sheet.noFeatures')}
          </Text>
        ) : (
          character.features.map((f) => (
            <FeatureItem
              key={f.id}
              name={f.name}
              detail={[
                t(`featureSource.${f.source}`),
                f.maxUses !== null ? t('sheet.uses', { spent: f.usesSpent, max: f.maxUses }) : null,
                f.maxUses !== null && f.recovery ? t(`recovery.${f.recovery}`) : null,
                costText(f.cost),
              ]
                .filter(Boolean)
                .join(' · ')}
              text={f.description}
              custom
              pinned={f.pinned}
              onTogglePin={() => onPin(f.id, !f.pinned)}
            />
          ))
        )}
      </SheetSection>

      <SheetSection title={t('sheet.attacks')}>
        {character.attacks.length === 0 ? (
          <Text variant="small" color="textFaint" style={styles.padded}>
            {t('sheet.noAttacks')}
          </Text>
        ) : (
          character.attacks.map((a, i) => {
            const line = attackLine(a, character.abilities, numbers.proficiencyBonus);
            return (
              <View key={a.id} style={[styles.entry, i < character.attacks.length - 1 && styles.rule]}>
                <View style={styles.entryHead}>
                  <Text variant="bodyStrong" style={styles.flex}>
                    {a.name}
                  </Text>
                  <Text variant="bodyStrong" color="accent" accessibilityLabel={`${t('sheet.attackBonus')} ${line.bonus ?? ''}`}>
                    {line.bonus === null ? t('sheet.noAttackRoll') : formatModifier(line.bonus)}
                  </Text>
                </View>
                {line.damage !== '' ? <Text variant="small">{line.damage}</Text> : null}
                {a.notes !== '' ? (
                  <Text variant="caption" color="textMuted">
                    {a.notes}
                  </Text>
                ) : null}
              </View>
            );
          })
        )}
      </SheetSection>
    </View>
  );
}

export function ProfileTab({ character, locale }: TabProps) {
  const { t } = useT();
  return (
    <View style={styles.tab}>
      <SheetSection title={t('sheet.proficiencies')}>
        {PROFICIENCY_KINDS.map((kind, i) => (
          <View key={kind} style={[styles.entry, i < PROFICIENCY_KINDS.length - 1 && styles.rule]}>
            <Text variant="label" color="textMuted">
              {t(`proficiencyKind.${kind}`)}
            </Text>
            {character.proficiencies[kind].length === 0 ? (
              <Text variant="small" color="textFaint">
                {t('sheet.noProficiencies')}
              </Text>
            ) : (
              <View style={styles.chips}>
                {character.proficiencies[kind].map((name) => (
                  <View key={name} style={styles.chip}>
                    <Text variant="label">{name}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ))}
      </SheetSection>

      <SheetSection title={t('sheet.coins')}>
        <View style={styles.coins}>
          {COINS.map((coin) => (
            <View key={coin} style={styles.coin} accessible accessibilityLabel={`${t(`coin.${coin}.name`)} ${character.coins[coin]}`}>
              <Text variant="bodyStrong">{formatInteger(character.coins[coin], locale)}</Text>
              <Text variant="caption" color="textMuted">
                {t(`coin.${coin}.abbr`)}
              </Text>
            </View>
          ))}
        </View>
      </SheetSection>

      {(
        [
          ['equipment', character.equipment],
          ['appearance', character.appearance],
          ['personality', character.personality],
          ['backstory', character.backstory],
          ['notes', character.notes],
        ] as const
      ).map(([key, value]) => (
        <SheetSection key={key} title={t(`sheet.${key}`)}>
          <View style={styles.padded}>
            <Prose text={value} />
          </View>
        </SheetSection>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tab: { gap: spacing.xl },
  flex: { flex: 1 },
  padded: { paddingVertical: spacing.sm },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  abilityGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: spacing.sm, rowGap: spacing.md },
  ability: { width: '33.33%', alignItems: 'center', gap: spacing.xxs },
  scorePill: {
    minWidth: 36,
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    alignItems: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  deathRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  deathPip: { width: 16, height: 16, borderRadius: radii.pill, borderWidth: 1.5 },
  legend: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  legendDot: { width: 6, height: 6, borderRadius: radii.pill, backgroundColor: colors.accent, marginLeft: spacing.sm },
  casting: { gap: spacing.sm, paddingVertical: spacing.md },
  slots: { paddingVertical: spacing.sm, gap: spacing.xs },
  spellGroup: { paddingVertical: spacing.sm, gap: spacing.xxs },
  groupTitle: { textTransform: 'uppercase', letterSpacing: 0.8 },
  spellRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingVertical: spacing.xs },
  spellBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xxs },
  dot: { width: 8, height: 8, borderRadius: radii.pill },
  entry: { gap: spacing.xs, paddingVertical: spacing.md },
  entryHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
  },
  coins: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.md },
  coin: { alignItems: 'center', flex: 1, gap: spacing.xxs },
});
