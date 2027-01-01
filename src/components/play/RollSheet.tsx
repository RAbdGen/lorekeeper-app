import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useReducedMotion } from 'react-native-reanimated';

import { Chip } from '@/components/spells';
import { BottomSheet, Button, Icon, PressableScale, Text, TextField } from '@/components/ui';
import { skillGroups, type SheetNumbers } from '@/features/characters';
import type { RollEntry } from '@/features/play';
import { useClassName } from '@/hooks/useClassName';
import { useLocale, useT } from '@/i18n';
import {
  DICE,
  addFormulas,
  criticalFormula,
  formatFormula,
  formatModifier,
  parseBonus,
  rollD20,
  rollFormula,
  type Ability,
  type AttackBonus,
  type AttackBonuses,
  type D20Roll,
  type DiceFormula,
  type FormulaRoll,
  type LowDice,
  type RollMode,
  type SlotLevel,
  type SlotStrike,
} from '@/rules';
import { colors, hitTarget, radii, spacing } from '@/theme';
import { Die, ROLL_MS, STAGGER_MS } from './Die';

export type DamageLine = DiceFormula & { type?: string };

/** What to roll: a d20 with its bonus (null: no attack roll), then the damage of an attack. */
export interface RollSubject {
  title: string;
  bonus: number | null;
  /** `type`: the damage type, said on the buttons. */
  damage: DamageLine[];
  /** The lines of `damage` are all dealt by a hit. Otherwise (a text typed by hand, "1d8/1d10+3") each is a choice. */
  cumulative?: boolean;
  /** What can be added to an attack (`sheetAttackBonuses`). */
  extras?: AttackBonuses & {
    /** Ids of the bonuses left on by the attack before. */
    on: ReadonlySet<string>;
    /** Told of each change, to remember it. */
    onToggle: (bonus: AttackBonus, on: boolean) => void;
    onSpend: (strike: SlotStrike, slot: SmiteSlot) => void;
  };
  /** An ability check: the skills of the ability are listed under it. */
  skillsOf?: Ability;
  /** A roll that counts once (death save): made on opening, and told when the die lands. */
  once?: { onLanded: (natural: number) => void; note: (natural: number) => string };
}

/** A spell slot that a Divine Smite, or another strike, can spend. */
export interface SmiteSlot {
  kind: 'slot' | 'pact';
  level: SlotLevel;
  available: number;
}

/** One part per damage type: resistances apply to each. */
type Shown = { kind: 'd20'; roll: D20Roll } | { kind: 'dice'; label: string; parts: { formula: DiceFormula; type?: string; roll: FormulaRoll }[] };

const totalOf = (shown: Shown): number => (shown.kind === 'd20' ? shown.roll.total : shown.parts.reduce((sum, p) => sum + p.roll.total, 0));

const plus = (value: number) => (value === 0 ? '' : ` ${value > 0 ? '+' : '−'} ${Math.abs(value)}`);
const thrown = (dice: FormulaRoll['dice'], after = false) =>
  dice.map((d, i) => `${d.sign === -1 ? '− ' : after || i > 0 ? '+ ' : ''}(${d.values.join(', ')})`).join(' ');

/** How the total was made, one line per damage type: "d20 (3, 17) + 5", "8 tranchants : (5) + 3". */
function detailOf(shown: Shown): string[] {
  if (shown.kind === 'd20') {
    const { dice, bonus, extra } = shown.roll;
    return [`d20 (${dice.join(', ')})${plus(bonus)}${extra ? ` ${thrown(extra, true)}` : ''}`];
  }
  const made = ({ roll }: (typeof shown.parts)[number]) => `${thrown(roll.dice)}${plus(roll.constant)}`.trim();
  return shown.parts.length === 1 ? [`${shown.label} : ${made(shown.parts[0])}`] : shown.parts.map((p) => `${p.roll.total} ${p.type ?? ''} : ${made(p)}`);
}

const lineText = ({ type, ...formula }: DamageLine) => (type ? `${formatFormula(formula)} ${type}` : formatFormula(formula));
const linesText = (lines: readonly DamageLine[]) => lines.map(lineText).join(' + ');

const rollLines = (lines: readonly DamageLine[], low?: LowDice): Shown => ({
  kind: 'dice',
  label: linesText(lines),
  parts: lines.map(({ type, ...formula }) => ({ formula, type, roll: rollFormula(formula, false, undefined, low) })),
});

/** The lines with one more, added to the line of the same type when there is one. */
function withLine(lines: readonly DamageLine[], added: DamageLine): DamageLine[] {
  const at = lines.findIndex((l) => l.type === added.type);
  return at < 0 ? [...lines, added] : lines.map((l, i) => (i === at ? { ...addFormulas(l, [added]), type: l.type } : l));
}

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
  /** Each roll once it landed, with the die kept for a d20. */
  onRolled: (roll: { title: string; total: number; detail: string; natural: number | null }) => void;
  /** The rolls of the character, the newest first. */
  history: readonly RollEntry[];
  onClearHistory: () => void;
}

/** Rolls the dice of the character. Nothing is written: there is nothing to undo. Mounted only while open. */
export function RollSheet({ subject: initial, ability: initialAbility, numbers, smiteSlots, effects, onClose, onRolled, history, onClearHistory }: RollSheetProps) {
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
    onRolled({ title, total: totalOf(shown), detail: detailOf(shown).join(' · '), natural });
    // After: what a death save did is the message that stays.
    if (subject?.once && natural !== null) subject.once.onLanded(natural);
  };
  const open = (next: RollSubject | null) => {
    setCurrent(null);
    setSubject(next);
  };

  return (
    <BottomSheet visible title={subject?.title ?? (ability ? t(`ability.${ability}.name`) : t('play.roll.title'))} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet}>
        {current ? (
          <Result key={current.id} shown={current.shown} criticalFrom={subject?.extras?.criticalFrom} note={subject?.once?.note} animated={animated} onLanded={() => land(current)} />
        ) : null}
        <History rolls={history} onClear={onClearHistory} />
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
  return shown.parts
    .flatMap(({ roll, formula }) => roll.dice.flatMap((term, i) => term.values.map((value) => ({ sides: formula.terms[i].sides, value, dropped: false }))))
    .slice(0, MAX_DRAWN);
}

interface ResultProps {
  shown: Shown;
  /** The lowest d20 that is a Critical Hit. */
  criticalFrom?: number;
  /** Said under the total instead of "natural 20". */
  note?: (natural: number) => string;
  animated: boolean;
  onLanded: () => void;
}

/** The dice, then the total and how it was made: "d20 (3, 17) + 5". Mounted again for each roll. */
function Result({ shown, criticalFrom = 20, note, animated, onLanded }: ResultProps) {
  const { t } = useT();
  const rolled = totalOf(shown);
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
    natural === null ? null : note ? note(natural) : natural === 20 ? t('play.roll.natural20') : natural >= criticalFrom ? t('play.roll.criticalHit') : natural === 1 ? t('play.roll.natural1') : null;
  const detail = detailOf(shown);
  const best = natural !== null && natural >= criticalFrom;
  const tone = best ? 'accent' : natural === 1 ? 'danger' : 'text';
  const size = dice.length > 6 ? 48 : dice.length > 2 ? 64 : 92;
  const total = (
    <>
      <Text variant="display" color={tone}>
        {rolled}
      </Text>
      {special ? (
        <Text variant="bodyStrong" color={tone}>
          {special}
        </Text>
      ) : null}
      {detail.map((line, i) => (
        <Text key={i} variant="small" color="textMuted" style={styles.centered}>
          {line}
        </Text>
      ))}
    </>
  );
  return (
    <View style={[styles.result, landed && best && styles.best, landed && natural === 1 && styles.worst]}>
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
          accessibilityLabel={[rolled, special, ...detail].filter((x) => x !== null).join(', ')}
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

const diceText = ({ terms }: DiceFormula) => terms.map((x) => ` ${x.sign === 1 ? '+' : '−'} ${x.count}d${x.sides}`).join('');

/** "+1d6", "+2": what a bonus adds, with what it is added to when that is not the damage. */
function useEffectText(): (bonus: AttackBonus) => string {
  const { t } = useT();
  const signed = (formula: DiceFormula) => {
    const text = formatFormula(formula);
    return /^[−-]/.test(text) ? text : `+${text}`;
  };
  return ({ attack, damage, critical, dice }) =>
    [
      // The only bonus with both gives the same to each (Magic Weapon).
      attack && t(damage ? 'play.roll.toHitAndDamage' : 'play.roll.toHit', { value: signed(attack) }),
      !attack && damage && signed(damage),
      critical && t('play.roll.onCritical', { value: signed(critical) }),
      dice && `${dice.count}d${dice.sides}`,
    ]
      .filter(Boolean)
      .join(', ');
}

function Subject({ subject, smiteSlots, shown, onShow }: { subject: RollSubject; smiteSlots: SmiteSlot[]; shown: Shown | null; onShow: (shown: Shown) => void }) {
  const { t } = useT();
  const { locale } = useLocale();
  const effectText = useEffectText();
  const { bonus, extras } = subject;
  const [on, setOn] = useState<ReadonlySet<string>>(() => new Set(extras?.on));
  const [more, setMore] = useState(false);
  const [free, setFree] = useState({ attack: '', damage: '' });
  // Of the last attack roll: still true once the damage of the weapon is rolled, for a strike that follows.
  const [critical, setCritical] = useState(false);
  const now = shown?.kind === 'd20' ? shown.roll.natural >= (extras?.criticalFrom ?? 20) : critical;
  if (now !== critical) setCritical(now);

  const bonuses = extras?.bonuses ?? [];
  const active = bonuses.filter((b) => b.mode === 'always' || on.has(b.id));
  const freeAttack = parseBonus(free.attack);
  const freeDamage = parseBonus(free.damage);
  const d20 = addFormulas({ terms: [], constant: bonus ?? 0 }, [...active.flatMap((b) => b.attack ?? []), ...(freeAttack ? [freeAttack] : [])]);
  const low = active.find((b) => b.lowDice)?.lowDice;
  const criticals = active.flatMap((b) => b.critical ?? []);
  const dice = active.findLast((b) => b.dice)?.dice;
  // What a hit deals, one line per damage type; the first is that of the weapon. Several only for a text typed by hand.
  const hits = (subject.cumulative ? [subject.damage] : subject.damage.map((line) => [line]))
    .filter((hit) => hit.length > 0)
    .map(([weapon, ...rest]) => {
      let lines: DamageLine[] = [dice ? { ...weapon, terms: [{ ...dice, sign: 1 }, ...weapon.terms.slice(1)] } : weapon, ...rest];
      if (freeDamage) lines = withLine(lines, { ...freeDamage, type: weapon.type });
      for (const { damage, type } of active) {
        if (damage) lines = withLine(lines, { ...damage, type: type === 'choice' ? t('play.roll.typeChoice') : type ? t(`damageType.${type}`).toLowerCase() : weapon.type });
      }
      return { lines, critical: lines.map((l, i): DamageLine => ({ ...criticalFormula(l, i === 0 ? criticals : []), type: l.type })) };
    });

  const toggle = (b: AttackBonus) => {
    const next = !on.has(b.id);
    const others = bonuses.filter((x) => b.group !== undefined && x.group === b.group && x.id !== b.id && on.has(x.id));
    const ids = new Set(on);
    if (next) for (const x of others) ids.delete(x.id);
    if (next) ids.add(b.id);
    else ids.delete(b.id);
    setOn(ids);
    if (next) for (const x of others) extras?.onToggle(x, false);
    extras?.onToggle(b, next);
  };
  const chips = (list: readonly AttackBonus[]) => (
    <View style={styles.dice}>
      {list.map((b) => (
        <Chip key={b.id} label={`${b.name[locale]} ${effectText(b)}`.trim()} selected={on.has(b.id)} onPress={() => toggle(b)} />
      ))}
    </View>
  );
  const always = bonuses.filter((b) => b.mode === 'always');
  const mine = bonuses.filter((b) => b.mode !== 'always' && b.mine && !b.read);
  const read = bonuses.filter((b) => b.read);
  const others = bonuses.filter((b) => b.mode !== 'always' && !b.mine);
  const othersOn = others.filter((b) => on.has(b.id)).length;
  return (
    <>
      {bonus === null ? null : (
        <>
          <Button
            label={t('play.roll.d20', { bonus: `${formatModifier(d20.constant)}${diceText(d20)}` })}
            icon="dice"
            variant={critical ? 'secondary' : 'primary'}
            onPress={() => onShow({ kind: 'd20', roll: rollD20(d20.constant, 'normal', undefined, d20.terms) })}
            block
          />
          <View style={styles.row}>
            {MODES.filter((mode) => mode !== 'normal').map((mode) => (
              <Button key={mode} label={t(`play.roll.${mode}`)} onPress={() => onShow({ kind: 'd20', roll: rollD20(d20.constant, mode, undefined, d20.terms) })} style={styles.half} />
            ))}
          </View>
        </>
      )}
      {always.length > 0 ? (
        <Text variant="small" color="textMuted">
          {t('play.roll.included', { list: always.map((b) => `${b.name[locale]} ${effectText(b)}`.trim()).join(', ') })}
        </Text>
      ) : null}
      {mine.length > 0 ? chips(mine) : null}
      {read.length > 0 ? (
        <>
          <Text variant="caption" color="textMuted">
            {t('play.roll.readInText')}
          </Text>
          {chips(read)}
        </>
      ) : null}
      {hits.map((hit, i) => {
        const wide = hit.lines.length > 1;
        return (
          <View key={i} style={wide ? styles.stack : styles.row}>
            <Button
              label={t('play.roll.damage', { dice: linesText(hit.lines) })}
              variant={bonus === null ? 'primary' : 'secondary'}
              onPress={() => onShow(rollLines(hit.lines, low))}
              style={wide ? undefined : styles.half}
            />
            {bonus === null ? null : (
              <Button
                label={t('play.roll.critical', { dice: linesText(hit.critical) })}
                variant={critical ? 'primary' : 'secondary'}
                onPress={() => onShow(rollLines(hit.critical, low))}
                style={wide ? undefined : styles.half}
              />
            )}
          </View>
        );
      })}
      {extras ? (
        <>
          <Button
            label={othersOn > 0 ? t('play.roll.moreOn', { count: othersOn }) : t('play.roll.more')}
            icon={more ? 'minus' : 'plus'}
            variant="ghost"
            onPress={() => setMore((v) => !v)}
            block
          />
          {more ? (
            <>
              <View style={styles.row}>
                {(['attack', 'damage'] as const).map((key) => (
                  <TextField
                    key={key}
                    label={t(key === 'attack' ? 'play.roll.freeAttack' : 'play.roll.freeDamage')}
                    value={free[key]}
                    onChangeText={(text) => setFree((f) => ({ ...f, [key]: text }))}
                    placeholder="1d6+2"
                    autoCapitalize="none"
                    maxLength={20}
                    error={parseBonus(free[key]) === null ? t('play.roll.freeError') : null}
                    style={styles.half}
                  />
                ))}
              </View>
              {chips(others)}
            </>
          ) : null}
          {extras.strikes.length > 0 ? <Strikes strikes={extras.strikes} onSpend={extras.onSpend} slots={smiteSlots} critical={critical} hits={hits} onRoll={(lines) => onShow(rollLines(lines, low))} /> : null}
        </>
      ) : null}
    </>
  );
}

interface StrikesProps {
  strikes: readonly SlotStrike[];
  onSpend: (strike: SlotStrike, slot: SmiteSlot) => void;
  slots: SmiteSlot[];
  critical: boolean;
  /** What the weapon deals with its bonuses: rolled with the strike. */
  hits: readonly { lines: DamageLine[]; critical: DamageLine[] }[];
  onRoll: (lines: DamageLine[]) => void;
}

/**
 * Divine Smite and the like: which one, which slot, then the damage of the weapon and of the strike at once. Rolling it
 * spends the slot. The strike alone is for a weapon damage already rolled.
 */
function Strikes({ strikes, onSpend, slots, critical, hits, onRoll }: StrikesProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const [strikeId, setStrikeId] = useState(strikes[0].id);
  const [picked, setPicked] = useState<string | null>(null);
  const [fiend, setFiend] = useState(false);
  const strike = strikes.find((s) => s.id === strikeId) ?? strikes[0];
  const keyOf = (slot: SmiteSlot) => `${slot.kind}-${slot.level}`;
  const usable = slots.filter((s) => s.available > 0 && s.level >= strike.minLevel && (!strike.pactOnly || s.kind === 'pact'));
  const slot = usable.find((s) => keyOf(s) === picked) ?? usable[0];
  const type = t(`damageType.${strike.type}`).toLowerCase();
  const line = (double: boolean): DamageLine => {
    const plain = strike.damage(slot.level, fiend && strike.fiend);
    return { ...(double ? criticalFormula(plain) : plain), type };
  };
  const spend = (lines: DamageLine[]) => {
    onSpend(strike, slot);
    onRoll(lines);
  };
  const button = (hit: (typeof hits)[number], double: boolean) => {
    const lines = withLine(double ? hit.critical : hit.lines, line(double));
    return (
      <Button
        label={t(double ? 'play.roll.critical' : 'play.roll.damage', { dice: linesText(lines) })}
        // It spends a slot: never the button that stands out, but after a Critical Hit.
        variant={double && critical ? 'primary' : 'secondary'}
        onPress={() => spend(lines)}
      />
    );
  };
  return (
    <>
      <Heading>{strikes.length > 1 ? t('play.roll.strikes') : strike.name[locale]}</Heading>
      {strikes.length > 1 ? (
        <View style={styles.dice}>
          {strikes.map((s) => (
            <Chip key={s.id} label={s.name[locale]} selected={s === strike} onPress={() => setStrikeId(s.id)} />
          ))}
        </View>
      ) : null}
      {slot ? (
        <>
          <Text variant="small" color="textMuted">
            {t('play.roll.smiteHint')}
          </Text>
          <View style={styles.dice}>
            {usable.map((s) => (
              <Chip
                key={keyOf(s)}
                label={t(s.kind === 'pact' ? 'play.roll.smitePact' : 'play.roll.smiteSlot', { level: s.level, available: s.available })}
                selected={s === slot}
                onPress={() => setPicked(keyOf(s))}
              />
            ))}
            {strike.fiend ? <Chip label={t('play.roll.smiteFiend')} selected={fiend} onPress={() => setFiend((v) => !v)} /> : null}
          </View>
          {hits.map((hit, i) => (
            <View key={i} style={styles.stack}>
              {button(hit, false)}
              {button(hit, true)}
            </View>
          ))}
          <Button
            label={t('play.roll.strikeAlone', { dice: lineText(line(critical)) })}
            variant="ghost"
            onPress={() => spend([line(critical)])}
          />
        </>
      ) : (
        <Text variant="small" color="textMuted">
          {t('play.noSlotLeft')}
        </Text>
      )}
    </>
  );
}

const SHOWN_ROLLS = 30;

/** The last rolls, folded: who forgot a total finds it here. */
function History({ rolls, onClear }: { rolls: readonly RollEntry[]; onClear: () => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  if (rolls.length === 0) return null;
  const time = (at: number) => {
    const date = new Date(at);
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  };
  return (
    <>
      <Button label={t('play.roll.history')} icon={open ? 'minus' : 'plus'} variant="ghost" onPress={() => setOpen((v) => !v)} block />
      {open ? (
        <>
          {rolls.slice(0, SHOWN_ROLLS).map((r) => (
            <View key={`${r.at}-${r.title}-${r.total}`} style={styles.line} accessible>
              <View style={styles.flex}>
                <Text variant="body">{r.title}</Text>
                <Text variant="caption" color="textMuted">
                  {`${time(r.at)} · ${r.detail}`}
                </Text>
              </View>
              <Text variant="bodyStrong" color="accent">
                {r.total}
              </Text>
            </View>
          ))}
          <Button label={t('play.roll.clearHistory')} variant="ghost" onPress={onClear} block />
        </>
      ) : null}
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
              onShow(rollLines([formula]), label);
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
  stack: { gap: spacing.sm },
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
