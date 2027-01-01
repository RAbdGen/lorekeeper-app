import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { OptionSheet, type SheetOption } from '@/components/spells';
import { Button, Text, TextField } from '@/components/ui';
import { draftLevels, emptyAttackDraft, fixAttackDraft, parseInteger, typedAttackBuild, weaponAttack, type AttackDraft } from '@/features/characters';
import type { CharacterEdition } from '@/db';
import { localized } from '@/features/origins';
import { useAttackLine } from '@/hooks/useAttackLine';
import { sortByLabel, useLocale, useT } from '@/i18n';
import {
  ABILITIES,
  DAMAGE_DICE,
  DAMAGE_TYPES,
  DEFAULT_ATTACK_BUILD,
  MAX_DAMAGE_DICE,
  MAX_FLAT_DAMAGE,
  formatModifier,
  WEAPON_GROUPS,
  weaponGroup,
  weaponsOf,
  type Ability,
  type AttackBuild,
  type DamageDice,
  type DamageType,
} from '@/rules';

import { Hint, ItemDrawer, RemoveButton, Row, SwitchRow } from './parts';
import { SelectField } from './SelectField';
import { styles } from './styles';
import type { Derived, SectionProps } from './types';

export function AttacksSection({ draft, update, errorText, derived }: SectionProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const [picking, setPicking] = useState(false);
  const weapons = weaponsOf(draft.edition);
  const classes = draftLevels(draft);
  return (
    <>
      {draft.attacks.map((a, i) => (
        <AttackCard
          key={a.key}
          attack={a}
          edition={draft.edition}
          classes={classes}
          derived={derived}
          errorText={(field) => errorText(`attacks.${i}.${field}`)}
          onChange={(change) => update((d) => ({ ...d, attacks: d.attacks.map((x) => (x.key === a.key ? { ...x, ...change } : x)) }))}
          onRemove={() => update((d) => ({ ...d, attacks: d.attacks.filter((x) => x.key !== a.key) }))}
        />
      ))}
      <Hint>{t('characterForm.attackBonusHint')}</Hint>
      <View style={styles.inlineStart}>
        <Button label={t('characterForm.pickWeapon')} icon="plus" compact onPress={() => setPicking(true)} />
      </View>
      <View style={styles.inlineStart}>
        <Button
          label={t('characterForm.addAttack')}
          icon="plus"
          compact
          onPress={() => update((d) => ({ ...d, attacks: [...d.attacks, { ...emptyAttackDraft(), build: DEFAULT_ATTACK_BUILD }] }))}
        />
      </View>
      <OptionSheet
        visible={picking}
        title={t('characterForm.pickWeapon')}
        closeLabel={t('grimoire.close')}
        options={WEAPON_GROUPS.flatMap((group) =>
          sortByLabel(weapons.filter((w) => weaponGroup(w) === group), (w) => localized(w.name, locale), locale).map((w) => ({
            value: w.id,
            label: `${localized(w.name, locale)} · ${w.damage.dice}`,
            group: t(`characterForm.weaponGroup.${group}`),
          })),
        )}
        selected={null}
        onSelect={(id) => {
          const weapon = weapons.find((w) => w.id === id);
          if (weapon) update((d) => ({ ...d, attacks: [...d.attacks, weaponAttack(weapon, derived.scores, locale)] }));
        }}
        onClose={() => setPicking(false)}
      />
    </>
  );
}

interface AttackCardProps {
  attack: AttackDraft;
  edition: CharacterEdition;
  classes: ReturnType<typeof draftLevels>;
  derived: Derived;
  errorText: (field: string) => string | null;
  onChange: (change: Partial<AttackDraft>) => void;
  onRemove: () => void;
}

function AttackCard({ attack: a, edition, classes, derived, errorText, onChange, onRemove }: AttackCardProps) {
  const { t } = useT();
  const attackLine = useAttackLine();
  const magic = parseInteger(a.magicBonus);
  const typedBonus = parseInteger(a.attackBonus);
  const line = attackLine(
    {
      attackBonus: Number.isNaN(typedBonus) ? null : typedBonus,
      damage: a.damage,
      damageType: a.damageType,
      build: a.build && { ...a.build, attackBonus: Number.isNaN(magic) ? 0 : magic },
    },
    { edition, classes, abilities: derived.scores },
    derived.pb,
  );
  return (
    <ItemDrawer
      title={a.name}
      detail={[line.bonus === null ? '' : formatModifier(line.bonus), line.damage].filter((s) => s !== '').join(' · ')}
      error={errorText('name') ?? errorText('attackBonus') ?? errorText('magicBonus')}
    >
      <View style={styles.itemHead}>
        <TextField
          label={t('characterForm.attackName')}
          value={a.name}
          onChangeText={(name) => onChange({ name })}
          autoCapitalize="words"
          error={errorText('name')}
          style={styles.flex}
        />
        <RemoveButton label={t('characterForm.removeAttack')} onPress={onRemove} />
      </View>
      <SwitchRow
        label={t('characterForm.attackComputed')}
        value={a.build !== null}
        onChange={(computed) =>
          onChange(computed ? typedAttackBuild(a, derived.scores, derived.pb) : fixAttackDraft(line.bonus, line.damage))
        }
      />
      {a.build ? (
        <>
          <BuildFields
            build={a.build}
            magicBonus={a.magicBonus}
            magicError={errorText('magicBonus')}
            onBuild={(change) => onChange({ build: { ...a.build!, ...change } })}
            onMagicBonus={(magicBonus) => onChange({ magicBonus })}
          />
          <Text variant="bodyStrong" color="accent" accessibilityLiveRegion="polite">
            {t('characterForm.attackPreview', { bonus: formatModifier(line.bonus ?? 0), damage: line.damage })}
          </Text>
        </>
      ) : (
        <>
          <Hint>{t('characterForm.attackFixedHint')}</Hint>
          <Row>
            <TextField
              label={t('characterForm.attackBonus')}
              value={a.attackBonus}
              onChangeText={(attackBonus) => onChange({ attackBonus })}
              keyboardType="numbers-and-punctuation"
              numeric
              maxLength={3}
              placeholder="—"
              error={errorText('attackBonus')}
              style={styles.usesField}
            />
            <TextField
              label={t('characterForm.attackDamage')}
              value={a.damage}
              onChangeText={(damage) => onChange({ damage })}
              autoCapitalize="none"
              placeholder="1d8+3"
              style={styles.flex}
            />
          </Row>
          <TextField label={t('characterForm.attackDamageType')} value={a.damageType} onChangeText={(damageType) => onChange({ damageType })} />
        </>
      )}
      <TextField label={t('characterForm.attackNotes')} value={a.notes} onChangeText={(notes) => onChange({ notes })} />
    </ItemDrawer>
  );
}

const numbers = (max: number, label: (n: number) => string): SheetOption<string>[] =>
  Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: label(i + 1) }));
const COUNTS = numbers(MAX_DAMAGE_DICE, String);
const FLAT_BONUSES = numbers(MAX_FLAT_DAMAGE, formatModifier);
const DICE_OPTIONS: SheetOption<string>[] = [{ value: '1', label: '1' }, ...DAMAGE_DICE.map((sides) => ({ value: String(sides), label: `d${sides}` }))];

/** Listed first: those of nearly every weapon. */
const WEAPON_TYPES: readonly DamageType[] = ['bludgeoning', 'piercing', 'slashing'];

interface BuildFieldsProps {
  build: AttackBuild;
  magicBonus: string;
  magicError: string | null;
  onBuild: (change: Partial<AttackBuild>) => void;
  onMagicBonus: (value: string) => void;
}

function BuildFields({ build, magicBonus, magicError, onBuild, onMagicBonus }: BuildFieldsProps) {
  const { t } = useT();
  const abilities: SheetOption<Ability>[] = ABILITIES.map((value) => ({ value, label: t(`ability.${value}.name`) }));
  const kinds: SheetOption<'flat' | 'dice'>[] = [
    { value: 'flat', label: t('characterForm.magicDamageFlat') },
    { value: 'dice', label: t('characterForm.magicDamageDice') },
  ];
  const { dice, damageBonus } = build;
  return (
    <>
      <SelectField
        label={t('characterForm.attackAbility')}
        options={abilities}
        value={build.ability}
        noneLabel={t('characterForm.attackAbilityNone')}
        onChange={(ability) => onBuild({ ability })}
      />
      <SwitchRow label={t('characterForm.attackProficient')} value={build.proficient} onChange={(proficient) => onBuild({ proficient })} />
      <DiceFields dice={dice} onChange={(next) => onBuild({ dice: next })} />
      <TextField
        label={t('characterForm.attackMagicBonus')}
        value={magicBonus}
        onChangeText={onMagicBonus}
        keyboardType="numbers-and-punctuation"
        maxLength={3}
        placeholder="+0"
        error={magicError}
      />
      <SelectField
        label={t('characterForm.magicDamage')}
        options={kinds}
        value={damageBonus?.kind ?? null}
        noneLabel={t('characterForm.magicDamageNone')}
        onChange={(kind) => {
          if (kind === (damageBonus?.kind ?? null)) return;
          onBuild({ damageBonus: kind === null ? null : kind === 'flat' ? { kind, value: 1 } : { kind, count: 1, sides: 6, type: null } });
        }}
      />
      {damageBonus?.kind === 'flat' ? (
        <SelectField
          label={t('characterForm.magicDamageValue')}
          options={FLAT_BONUSES}
          value={String(damageBonus.value)}
          onChange={(value) => onBuild({ damageBonus: { kind: 'flat', value: Number(value) } })}
        />
      ) : null}
      {damageBonus?.kind === 'dice' ? (
        <DiceFields dice={damageBonus} onChange={(next) => onBuild({ damageBonus: { kind: 'dice', ...next } })} />
      ) : null}
    </>
  );
}

function DiceFields({ dice: { count, sides, type }, onChange }: { dice: DamageDice; onChange: (dice: DamageDice) => void }) {
  const { t } = useT();
  const { locale } = useLocale();
  const types = useMemo<SheetOption<DamageType>[]>(
    () =>
      DAMAGE_TYPES.map((value) => ({ value, label: t(`damageType.${value}`) })).sort(
        (a, b) => Number(WEAPON_TYPES.includes(b.value)) - Number(WEAPON_TYPES.includes(a.value)) || a.label.localeCompare(b.label, locale),
      ),
    [t, locale],
  );
  return (
    <>
      <Row>
        <SelectField
          label={t('characterForm.diceCount')}
          options={COUNTS}
          value={String(count)}
          onChange={(value) => onChange({ count: Number(value), sides, type })}
          style={styles.flex}
        />
        <SelectField
          label={t('characterForm.diceSides')}
          options={DICE_OPTIONS}
          value={String(sides)}
          onChange={(value) => onChange({ count, sides: Number(value) as DamageDice['sides'], type })}
          style={styles.flex}
        />
      </Row>
      <SelectField
        label={t('characterForm.attackDamageType')}
        options={types}
        value={type}
        noneLabel={t('characterForm.damageTypeNone')}
        onChange={(next) => onChange({ count, sides, type: next })}
      />
    </>
  );
}
