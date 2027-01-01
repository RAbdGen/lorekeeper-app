import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useReducedMotion } from 'react-native-reanimated';

import { Chip } from '@/components/spells';
import { BottomSheet, Button, Icon, PressableScale, Text } from '@/components/ui';
import { skillGroups, type SheetNumbers } from '@/features/characters';
import { useClassName } from '@/hooks/useClassName';
import { useLocale, useT } from '@/i18n';
import {
  DICE,
  addFormulas,
  formatFormula,
  formatModifier,
  rollD20,
  rollFormula,
  type Ability,
  type D20Roll,
  type DiceFormula,
  type FormulaRoll,
  type RollMode,
  type SlotLevel,
} from '@/rules';
import { colors, hitTarget, radii, spacing } from '@/theme';
import { Die, ROLL_MS, STAGGER_MS } from './Die';

/** What to roll: a d20 with its bonus (null: no attack roll), then the damage of an attack. */
export interface RollSubject {
  title: string;
  bonus: number | null;
  /** `type`: the damage type, said on the buttons. */
  damage: (DiceFormula & { type?: string })[];
  /** What the classes can add to the damage of an attack. */
  extras?: {
    /** Added to the first line of damage while on. `onToggle`: told of each change, to remember it. */
    toggles: { id: string; label: string; formula: DiceFormula; on: boolean; onToggle?: (on: boolean) => void }[];
    smite: { name: string; damage: (level: SlotLevel, fiendOrUndead: boolean) => DiceFormula; type: string; onSpend: (slot: SmiteSlot) => void } | null;
  };
  /** An ability check: the skills of the ability are listed under it. */
  skillsOf?: Ability;
  /** A roll that counts once (death save): made on opening, and told when the die lands. */
  once?: { onLanded: (natural: number) => void; note: (natural: number) => string };
}

/** A spell slot that a Divine Smite can spend. */
export interface SmiteSlot {
  kind: 'slot' | 'pact';
  level: SlotLevel;
  available: number;
}

type Shown = { kind: 'd20'; roll: D20Roll } | { kind: 'dice'; roll: FormulaRoll; formula: DiceFormula; label: string };

interface RollSheetProps {
  /** Null: opens on the rolls of `ability`, or on the list of everything to roll. */
  subject: RollSubject | null;
  ability?: Ability;
  numbers: SheetNumbers;
  /** Those of the moment: a Divine Smite spends one while the sheet is open. */
  smiteSlots: SmiteSlot[];
  /** The dice roll on screen; without it the result is there at once. */
  effects: boolean;
  onClose: () => void;
  /** Each roll once it landed, as a sentence, with the die kept for a d20. */
  onRolled: (text: string, natural: number | null) => void;
}

/** Rolls the dice of the character. Nothing is written: there is nothing to undo. Mounted only while open. */
export function RollSheet({ subject: initial, ability: initialAbility, numbers, smiteSlots, effects, onClose, onRolled }: RollSheetProps) {
  const { t } = useT();
  const [subject, setSubject] = useState(initial);
  const [ability, setAbility] = useState(initialAbility ?? null);
  const reducedMotion = useReducedMotion();
  const animated = effects && !reducedMotion;
  const [current, setCurrent] = useState<{ id: number; title: string; shown: Shown } | null>(() =>
    initial?.once ? { id: 0, title: initial.title, shown: { kind: 'd20', roll: rollD20(0) } } : null,
  );
  const [landed, setLanded] = useState(-1);
  const show = (shown: Shown, title: string) => setCurrent((last) => ({ id: (last?.id ?? 0) + 1, title, shown }));
  const land = ({ id, title, shown }: { id: number; title: string; shown: Shown }) => {
    setLanded(id);
    const natural = shown.kind === 'd20' ? shown.roll.natural : null;
    if (subject?.once && natural !== null) subject.once.onLanded(natural);
    else onRolled(t('play.roll.result', { name: title, total: shown.roll.total }), natural);
  };
  const open = (next: RollSubject | null) => {
    setCurrent(null);
    setSubject(next);
  };

  return (
    <BottomSheet visible title={subject?.title ?? (ability ? t(`ability.${ability}.name`) : t('play.roll.title'))} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet}>
        {current ? (
          <Result key={current.id} shown={current.shown} note={subject?.once?.note} animated={animated} onLanded={() => land(current)} />
        ) : null}
        {subject?.once ? (
          <Button label={t('grimoire.close')} onPress={onClose} block />
        ) : subject ? (
          // Not before it lands: the buttons would tell a natural 20.
          <Subject subject={subject} smiteSlots={smiteSlots} shown={current && landed === current.id ? current.shown : null} onShow={(next) => show(next, subject.title)} />
        ) : ability ? null : (
          <FreeDice onShow={show} />
        )}
        {subject?.skillsOf ? <Skills numbers={numbers} ability={subject.skillsOf} onPick={open} /> : null}
        {subject || !ability ? null : <AbilityMenu numbers={numbers} ability={ability} onPick={open} />}
        {subject?.once ? null : subject || ability ? (
          <Button
            label={t('play.roll.others')}
            variant="ghost"
            onPress={() => {
              // From a roll of an ability back to its choices, then to everything.
              if (!subject) setAbility(null);
              open(null);
            }}
            block
          />
        ) : (
          <Menu numbers={numbers} onPick={open} />
        )}
      </ScrollView>
    </BottomSheet>
  );
}

/** Dice drawn at most; the others are only in the detail under the total. */
const MAX_DRAWN = 10;

function thrownDice(shown: Shown): { sides: number; value: number; dropped: boolean }[] {
  if (shown.kind === 'd20') {
    const { dice, natural } = shown.roll;
    const kept = dice.indexOf(natural);
    return dice.map((value, i) => ({ sides: 20, value, dropped: i !== kept }));
  }
  return shown.roll.dice
    .flatMap((term, i) => term.values.map((value) => ({ sides: shown.formula.terms[i].sides, value, dropped: false })))
    .slice(0, MAX_DRAWN);
}

interface ResultProps {
  shown: Shown;
  /** Said under the total instead of "natural 20". */
  note?: (natural: number) => string;
  animated: boolean;
  onLanded: () => void;
}

/** The dice, then the total and how it was made: "d20 (3, 17) + 5". Mounted again for each roll. */
function Result({ shown, note, animated, onLanded }: ResultProps) {
  const { t } = useT();
  const { roll } = shown;
  const dice = thrownDice(shown);
  const [landed, setLanded] = useState(!animated);
  const told = useRef(false);
  const tell = useRef(onLanded);
  useEffect(() => {
    const land = () => {
      if (told.current) return;
      told.current = true;
      tell.current();
    };
    if (!animated) {
      land();
      return;
    }
    const timer = setTimeout(() => {
      setLanded(true);
      land();
    }, ROLL_MS + (dice.length - 1) * STAGGER_MS);
    return () => {
      clearTimeout(timer);
      // Closed or rolled again before it landed: the roll was made, it still counts.
      land();
    };
    // Once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const natural = shown.kind === 'd20' ? shown.roll.natural : null;
  const special =
    natural === null ? null : note ? note(natural) : natural === 20 ? t('play.roll.natural20') : natural === 1 ? t('play.roll.natural1') : null;
  const plus = (value: number) => (value === 0 ? '' : ` ${value > 0 ? '+' : '−'} ${Math.abs(value)}`);
  const detail =
    shown.kind === 'd20'
      ? `d20 (${shown.roll.dice.join(', ')})${plus(shown.roll.bonus)}`
      : `${shown.label} : ${shown.roll.dice.map((d, i) => `${d.sign === -1 ? '− ' : i > 0 ? '+ ' : ''}(${d.values.join(', ')})`).join(' ')}${plus(shown.roll.constant)}`;
  const tone = natural === 20 ? 'accent' : natural === 1 ? 'danger' : 'text';
  const size = dice.length > 6 ? 48 : dice.length > 2 ? 64 : 92;
  const total = (
    <>
      <Text variant="display" color={tone}>
        {roll.total}
      </Text>
      {special ? (
        <Text variant="bodyStrong" color={tone}>
          {special}
        </Text>
      ) : null}
      <Text variant="small" color="textMuted" style={styles.centered}>
        {detail}
      </Text>
    </>
  );
  return (
    <View style={[styles.result, landed && natural === 20 && styles.best, landed && natural === 1 && styles.worst]}>
      <View style={styles.thrown} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {dice.map((d, i) => (
          <Die key={i} sides={d.sides} value={d.value} size={size} index={i} animated={animated} tone={d.dropped ? 'text' : tone} dropped={d.dropped} />
        ))}
      </View>
      {landed ? (
        <Animated.View
          entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
          style={styles.total}
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={[roll.total, special, detail].filter((x) => x !== null).join(', ')}
        >
          {total}
        </Animated.View>
      ) : (
        // Keeps the place, so that nothing jumps when the dice land.
        <View style={[styles.total, styles.hidden]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {total}
        </View>
      )}
    </View>
  );
}

const MODES: readonly RollMode[] = ['disadvantage', 'normal', 'advantage'];

function Subject({ subject, smiteSlots, shown, onShow }: { subject: RollSubject; smiteSlots: SmiteSlot[]; shown: Shown | null; onShow: (shown: Shown) => void }) {
  const { t } = useT();
  const { bonus, extras } = subject;
  const [on, setOn] = useState(() => new Set(extras?.toggles.filter((x) => x.on).map((x) => x.id)));
  const added = extras?.toggles.filter((x) => on.has(x.id)).map((x) => x.formula) ?? [];
  const damage = subject.damage.map((part, i) => (i === 0 && added.length > 0 ? { ...part, ...addFormulas(part, added) } : part));
  const critical = shown?.kind === 'd20' && shown.roll.natural === 20;
  const withType = (dice: string, type?: string) => (type ? `${dice} ${type}` : dice);
  const roll = (formula: RollSubject['damage'][number], double: boolean) =>
    onShow({ kind: 'dice', roll: rollFormula(formula, double), formula, label: withType(formatFormula(formula, double), formula.type) });
  return (
    <>
      {bonus === null ? null : (
        <>
          <Button
            label={t('play.roll.d20', { bonus: formatModifier(bonus) })}
            icon="dice"
            variant={critical ? 'secondary' : 'primary'}
            onPress={() => onShow({ kind: 'd20', roll: rollD20(bonus) })}
            block
          />
          <View style={styles.row}>
            {MODES.filter((mode) => mode !== 'normal').map((mode) => (
              <Button key={mode} label={t(`play.roll.${mode}`)} onPress={() => onShow({ kind: 'd20', roll: rollD20(bonus, mode) })} style={styles.half} />
            ))}
          </View>
        </>
      )}
      {extras && extras.toggles.length > 0 && damage.length > 0 ? (
        <View style={styles.dice}>
          {extras.toggles.map((x) => (
            <Chip
              key={x.id}
              label={`${x.label} +${formatFormula(x.formula)}`}
              selected={on.has(x.id)}
              onPress={() => {
                const next = !on.has(x.id);
                setOn((s) => new Set(next ? [...s, x.id] : [...s].filter((id) => id !== x.id)));
                x.onToggle?.(next);
              }}
            />
          ))}
        </View>
      ) : null}
      {damage.map((formula, i) => (
        <View key={i} style={styles.row}>
          <Button
            label={t('play.roll.damage', { dice: withType(formatFormula(formula), formula.type) })}
            variant={bonus === null ? 'primary' : 'secondary'}
            onPress={() => roll(formula, false)}
            style={styles.half}
          />
          {bonus === null ? null : (
            <Button
              label={t('play.roll.critical', { dice: withType(formatFormula(formula, true), formula.type) })}
              variant={critical ? 'primary' : 'secondary'}
              onPress={() => roll(formula, true)}
              style={styles.half}
            />
          )}
        </View>
      ))}
      {extras?.smite ? <Smite smite={extras.smite} slots={smiteSlots} critical={critical} onRoll={roll} /> : null}
    </>
  );
}

interface SmiteProps {
  smite: NonNullable<NonNullable<RollSubject['extras']>['smite']>;
  slots: SmiteSlot[];
  critical: boolean;
  onRoll: (formula: RollSubject['damage'][number], double: boolean) => void;
}

/** Divine Smite: which slot, then the damage. Rolling it spends the slot. */
function Smite({ smite, slots, critical, onRoll }: SmiteProps) {
  const { t } = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const [fiend, setFiend] = useState(false);
  const keyOf = (slot: SmiteSlot) => `${slot.kind}-${slot.level}`;
  const slot = slots.find((s) => keyOf(s) === picked && s.available > 0) ?? slots.find((s) => s.available > 0);
  const button = (double: boolean) => {
    if (!slot) return null;
    const formula = { ...smite.damage(slot.level, fiend), type: smite.type };
    return (
      <Button
        label={t(double ? 'play.roll.critical' : 'play.roll.damage', { dice: `${formatFormula(formula, double)} ${smite.type}` })}
        // It spends a slot: never the button that stands out, but after a natural 20.
        variant={double && critical ? 'primary' : 'secondary'}
        onPress={() => {
          smite.onSpend(slot);
          onRoll(formula, double);
        }}
        style={styles.half}
      />
    );
  };
  return (
    <>
      <Heading>{smite.name}</Heading>
      {slot ? (
        <>
          <Text variant="small" color="textMuted">
            {t('play.roll.smiteHint')}
          </Text>
          <View style={styles.dice}>
            {slots
              .filter((s) => s.available > 0)
              .map((s) => (
                <Chip
                  key={keyOf(s)}
                  label={t(s.kind === 'pact' ? 'play.roll.smitePact' : 'play.roll.smiteSlot', { level: s.level, available: s.available })}
                  selected={s === slot}
                  onPress={() => setPicked(keyOf(s))}
                />
              ))}
            <Chip label={t('play.roll.smiteFiend')} selected={fiend} onPress={() => setFiend((v) => !v)} />
          </View>
          <View style={styles.row}>
            {button(false)}
            {button(true)}
          </View>
        </>
      ) : (
        <Text variant="small" color="textMuted">
          {t('play.noSlotLeft')}
        </Text>
      )}
    </>
  );
}

const MAX_FREE_DICE = 20;
const MAX_FREE_BONUS = 50;

function FreeDice({ onShow }: { onShow: (shown: Shown, title: string) => void }) {
  const { t } = useT();
  const [count, setCount] = useState(1);
  const [bonus, setBonus] = useState(0);
  const stepper = (label: string, value: string, onStep: (delta: 1 | -1) => void) => {
    const button = (icon: 'minus' | 'plus', delta: 1 | -1) => (
      <PressableScale
        onPress={() => onStep(delta)}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${delta === 1 ? '+1' : '−1'}`}
        style={styles.step}
      >
        <Icon name={icon} color={colors.accent} size={20} />
      </PressableScale>
    );
    return (
      <View style={styles.half}>
        <Text variant="caption" color="textMuted" style={styles.centered}>
          {label}
        </Text>
        <View style={styles.stepper}>
          {button('minus', -1)}
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">
            {value}
          </Text>
          {button('plus', 1)}
        </View>
      </View>
    );
  };
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  return (
    <>
      <View style={styles.dice}>
        {DICE.map((sides) => (
          <Button
            key={sides}
            label={`d${sides}`}
            accessibilityLabel={`${count}d${sides}`}
            onPress={() => {
              const formula: DiceFormula = { terms: [{ count, sides, sign: 1 }], constant: bonus };
              const label = formatFormula(formula);
              onShow({ kind: 'dice', roll: rollFormula(formula), formula, label }, label);
            }}
            style={styles.die}
          />
        ))}
      </View>
      <View style={styles.row}>
        {stepper(t('play.roll.count'), String(count), (d) => setCount((n) => clamp(n + d, 1, MAX_FREE_DICE)))}
        {stepper(t('play.roll.bonus'), formatModifier(bonus), (d) => setBonus((n) => clamp(n + d, -MAX_FREE_BONUS, MAX_FREE_BONUS)))}
      </View>
    </>
  );
}

interface PickProps {
  numbers: SheetNumbers;
  onPick: (subject: RollSubject) => void;
}

/** Saving throw or ability check. */
function AbilityMenu({ numbers, ability, onPick }: PickProps & { ability: Ability }) {
  const { t } = useT();
  const { modifier, save } = numbers.abilities.find((a) => a.ability === ability)!;
  const name = t(`ability.${ability}.name`);
  return (
    <>
      <Button
        label={t('play.roll.saveButton', { bonus: formatModifier(save.value) })}
        onPress={() => onPick({ title: t('play.roll.saveOf', { name }), bonus: save.value, damage: [] })}
        block
      />
      <Button
        label={t('play.roll.checkButton', { bonus: formatModifier(modifier) })}
        onPress={() => onPick({ title: t('play.roll.checkOf', { name }), bonus: modifier, damage: [], skillsOf: ability })}
        block
      />
    </>
  );
}

/** The skills by ability, all or those of one ability (none for Constitution). */
function Skills({ numbers, ability, onPick }: PickProps & { ability?: Ability }) {
  const { t } = useT();
  const { locale } = useLocale();
  const groups = skillGroups((s) => t(`skill.${s}`), locale).filter((g) => ability === undefined || g.ability === ability);
  if (groups.length === 0) return null;
  return (
    <>
      <Heading>{t('sheet.skills')}</Heading>
      {groups.map((g) => (
        <View key={g.ability}>
          {ability === undefined ? (
            <Text variant="label" color="textMuted" accessibilityRole="header" style={styles.group}>
              {t(`ability.${g.ability}.name`)}
            </Text>
          ) : null}
          {g.skills.map((skill) => (
            <RollLine key={skill} name={t(`skill.${skill}`)} bonus={numbers.skills.find((s) => s.skill === skill)!.bonus.value} onPick={onPick} />
          ))}
        </View>
      ))}
    </>
  );
}

function RollLine({ name, bonus, onPick }: { name: string; bonus: number; onPick: PickProps['onPick'] }) {
  return (
    <PressableScale
      onPress={() => onPick({ title: name, bonus, damage: [] })}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${formatModifier(bonus)}`}
      style={styles.line}
    >
      <Text variant="body" style={styles.flex}>
        {name}
      </Text>
      <Text variant="bodyStrong" color="accent">
        {formatModifier(bonus)}
      </Text>
    </PressableScale>
  );
}

function Menu({ numbers, onPick }: PickProps) {
  const { t } = useT();
  const className = useClassName();
  const pick = (title: string, bonus: number) => () => onPick({ title, bonus, damage: [] });
  const chip = (title: string, spoken: string, bonus: number) => (
    <PressableScale onPress={pick(spoken, bonus)} accessibilityRole="button" accessibilityLabel={`${spoken}, ${formatModifier(bonus)}`} style={styles.value}>
      <Text variant="caption" color="textMuted">
        {title}
      </Text>
      <Text variant="bodyStrong" color="accent">
        {formatModifier(bonus)}
      </Text>
    </PressableScale>
  );
  return (
    <>
      {numbers.spellcasting.length > 0 ? (
        <>
          <Heading>{t('play.roll.spells')}</Heading>
          {numbers.spellcasting.map((s) => (
            <RollLine key={s.classId} name={t('play.roll.spellAttack', { class: className(s.classId) })} bonus={s.attack.value} onPick={onPick} />
          ))}
        </>
      ) : null}
      <Heading>{t('play.roll.abilities')}</Heading>
      {numbers.abilities.map((a) => {
        const name = t(`ability.${a.ability}.name`);
        return (
          <View key={a.ability} style={styles.line}>
            <Text variant="body" style={styles.flex}>
              {name}
            </Text>
            {chip(t('play.roll.check'), t('play.roll.checkOf', { name }), a.modifier)}
            {chip(t('play.roll.save'), t('play.roll.saveOf', { name }), a.save.value)}
          </View>
        );
      })}
      <Skills numbers={numbers} onPick={onPick} />
    </>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <Text variant="headline" color="accent" accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.sm, paddingBottom: spacing.sm },
  flex: { flex: 1 },
  centered: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1, paddingHorizontal: spacing.xs },
  result: {
    alignItems: 'center',
    gap: spacing.xxs,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  thrown: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, minHeight: 72 },
  hidden: { opacity: 0 },
  total: { alignItems: 'center', gap: spacing.xxs },
  best: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  worst: { borderColor: colors.danger, backgroundColor: colors.dangerSubtle },
  dice: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  die: { flexGrow: 1, flexBasis: '22%', paddingHorizontal: spacing.xs },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  step: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
  heading: { marginTop: spacing.md },
  group: { marginTop: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: hitTarget },
  value: {
    minWidth: 76,
    minHeight: hitTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
