import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AmountSheet,
  ArmorClassSheet,
  BeastEntries,
  BloodOverlay,
  CastBurst,
  CastSheet,
  ConvertSheet,
  HpBar,
  PowerSheet,
  RecoverSheet,
  RollSheet,
  ShapeSheet,
  XpSheet,
  useBeastLine,
  type AmountKind,
  type PoolKind,
  type RollSubject,
  type SmiteSlot,
} from '@/components/play';
import { DeathSaveRow, FeatureItem, ResourceTrack, SheetSection, SlotTrack, StatTile, TileRow } from '@/components/characters';
import { Button, Icon, PressableScale, Text } from '@/components/ui';
import {
  changeDefenses,
  changeRuleFeatureUses,
  changeFeatureUses,
  changeVitals,
  changeXp,
  convertSlot,
  createSlot,
  DataError,
  expendPactSlot,
  expendSpellSlot,
  leaveWildShape,
  longRest,
  recoverSlots,
  regainClassResource,
  restorePlaySnapshot,
  setFeaturePinned,
  setInspiration,
  shortRest,
  slotRecoveryBudget,
  spendClassResource,
  spentSlots,
  takePlaySnapshot,
  takeWildShape,
  type CharacterSpell,
  type FeatureRecovery,
  type ResourceState,
  type SlotRecoveryId,
} from '@/db';
import { attackTarget, autoFeatures, formatInteger, groupByLevel, limitedFeatures, metamagicOf, resourcePowers, sheetAttackBonuses, sheetNumbers, type AutoFeature, type ResourcePower } from '@/features/characters';
import { localized } from '@/features/origins';
import { MAX_UNDO, bloodIntensity, isCritical, readUndo, saveUndo, type CastMode, type UndoStep } from '@/features/play';
import { useAttackLine } from '@/hooks/useAttackLine';
import { useCharacterSheet, type CharacterSheetData } from '@/hooks/useCharacters';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { usePlayEffects } from '@/hooks/usePlayEffects';
import { useRollHistory } from '@/hooks/useRollHistory';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useLocale, useT } from '@/i18n';
import {
  DEATH_SAVE_OUTCOMES,
  MAX_RECOVERED_SLOT_LEVEL,
  beastKey,
  deathSaveOutcome,
  findBeast,
  findDice,
  formatModifier,
  shapedSheet,
  vitalStatus,
  type Ability,
  type BonusTarget,
} from '@/rules';
import { colors, hitTarget, radii, schoolColors, screenGutter, spacing } from '@/theme';

export default function PlayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const { t } = useT();
  const sheet = useCharacterSheet(Number(id), locale);
  const { leave } = useScreenExit();
  return (
    <>
      {/* No native header: the blood covers the whole screen. */}
      <Stack.Screen options={{ headerShown: false }} />
      {sheet.status === 'ready' ? (
        <Play data={sheet.data} reload={sheet.reload} onLeave={() => leave()} />
      ) : (
        <View style={[styles.screen, styles.center]}>
          {sheet.status === 'loading' ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <>
              <Text variant="headline">{t('sheet.notFoundTitle')}</Text>
              <Button label={t('play.leave')} onPress={() => leave()} />
            </>
          )}
        </View>
      )}
    </>
  );
}

type Feel = 'hit' | 'cast';

function vibrate(feel: Feel) {
  // Android: the system effects, as the expo-haptics docs recommend. A phone without them stays silent.
  const effect =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(feel === 'hit' ? Haptics.AndroidHaptics.Reject : Haptics.AndroidHaptics.Confirm)
      : Haptics.impactAsync(feel === 'hit' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light);
  effect.catch(() => undefined);
}

function Play({ data, reload, onLeave }: { data: CharacterSheetData; reload: () => void; onLeave: () => void }) {
  const { character: own, sheetSpells, spellTexts, slots, resources, featureUses } = data;
  const { t } = useT();
  const { locale } = useLocale();
  const db = useSQLiteContext();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const guard = useNavigationGuard();
  const reducedMotion = useReducedMotion();
  const [effects] = usePlayEffects();
  const [amountKind, setAmountKind] = useState<AmountKind | null>(null);
  const [pool, setPool] = useState<{ resource: ResourceState; kind: PoolKind } | null>(null);
  const [casting, setCasting] = useState<CharacterSpell | null>(null);
  const [recovering, setRecovering] = useState<ResourceState | null>(null);
  const [converting, setConverting] = useState<ResourceState | null>(null);
  const [power, setPower] = useState<ResourcePower | null>(null);
  const [shaping, setShaping] = useState(false);
  const [xpOpen, setXpOpen] = useState(false);
  const [armorOpen, setArmorOpen] = useState(false);
  /** Null: closed. `subject` null: the list of everything to roll. */
  const [rolling, setRolling] = useState<{ subject: RollSubject | null; ability?: Ability } | null>(null);
  /** Ids of the bonuses left on from one attack to the next: a Rage lasts. */
  const [lasting, setLasting] = useState<ReadonlySet<string>>(new Set());
  const rollHistory = useRollHistory(own.id);
  const [burst, setBurst] = useState<{ key: number; name: string; color: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [undoCount, setUndoCount] = useState(0);
  const history = useRef<UndoStep[]>([]);
  // One action at a time: each snapshot must hold the result of the action before it.
  const queue = useRef<Promise<void>>(Promise.resolve());

  const beast = findBeast(own.wildShape?.beast);
  // In the form of an animal, everything below reads and rolls its numbers.
  const character = useMemo(() => (beast ? shapedSheet(own, beast) : own), [own, beast]);
  const numbers = useMemo(() => sheetNumbers(character), [character]);
  const attackLine = useAttackLine();
  const beastLine = useBeastLine();
  const groups = useMemo(() => groupByLevel(sheetSpells), [sheetSpells]);
  const { lookup } = useOriginLookup();
  const powers = useMemo(() => resourcePowers(character, lookup, locale), [character, lookup, locale]);
  const metamagic = useMemo(() => metamagicOf(character, locale), [character, locale]);
  const pinnedRules = useMemo(
    () => autoFeatures(character, lookup, locale).flatMap((g) => g.features.filter((f) => character.pinnedFeatures.includes(f.key))),
    [character, lookup, locale],
  );
  /** "Cost: 2 (Sorcery Points)", for a pinned feature that is also a power. */
  const costOf = (powerKey: string) => {
    const found = powers.find((p) => p.key === powerKey);
    const resource = found && resources.find((r) => r.id === found.resource);
    return found && resource && t('play.power.costOf', { cost: found.cost, resource: resource.name[locale] });
  };
  const pinnedOwn = character.features.filter((f) => f.pinned);
  // With uses and not pinned: in a section of their own, so that none is missed.
  const limited = useMemo(
    () => limitedFeatures(character, lookup, locale).filter((f) => !character.pinnedFeatures.includes(f.key)),
    [character, lookup, locale],
  );
  const limitedOwn = character.features.filter((f) => f.maxUses !== null && !f.pinned);
  const { hpCurrent, hpMax, hpTemp, deathSaves } = character;
  const status = vitalStatus({
    hpCurrent,
    hpMax,
    hpTemp,
    deathSuccesses: deathSaves.successes,
    deathFailures: deathSaves.failures,
  });
  const shownSlots = slots.slots.filter((s) => s.max > 0);

  // What was done before the screen was left can still be undone. In the queue, ahead of any action.
  useEffect(() => {
    queue.current = queue.current
      .then(async () => {
        history.current = readUndo(Storage, own.id, await takePlaySnapshot(db, own.id));
        setUndoCount(history.current.length);
        setMessage((shown) => shown ?? history.current.at(-1)?.text ?? null);
      })
      // Nothing to undo then, as on a first opening.
      .catch(() => undefined);
  }, [db, own.id]);

  const remember = async (steps: UndoStep[]) => {
    history.current = steps;
    void saveUndo(Storage, { characterId: own.id, steps, after: await takePlaySnapshot(db, own.id) });
  };

  const enqueue = (task: () => Promise<string>) => {
    queue.current = queue.current
      .then(task)
      .catch((e: unknown) =>
        t(
          e instanceof DataError && e.code === 'no_slot_available'
            ? 'play.noSlotLeft'
            : e instanceof DataError && e.code === 'no_resource_available'
              ? 'play.resources.none'
              : 'play.error',
        ),
      )
      .then((text) => {
        setMessage(text);
        setUndoCount(history.current.length);
        reload();
      });
  };

  /** Runs a play action and remembers how to undo it. An action that returns false changed nothing. */
  const act = (text: string, action: () => Promise<unknown>, onDone?: () => void) =>
    enqueue(async () => {
      const before = await takePlaySnapshot(db, character.id);
      try {
        if ((await action()) === false) return t('play.done.nothing');
      } catch (e) {
        // An action of several steps (Metamagic, then the slot) counts whole or not at all.
        await restorePlaySnapshot(db, character.id, before);
        throw e;
      }
      await remember([...history.current, { text, before }].slice(-MAX_UNDO));
      onDone?.();
      return text;
    });

  const undo = () =>
    enqueue(async () => {
      const last = history.current.at(-1);
      if (!last) return t('play.done.nothing');
      await restorePlaySnapshot(db, character.id, last.before);
      await remember(history.current.slice(0, -1));
      return t('play.done.undone', { name: last.text });
    });

  const feel = (kind: Feel) => {
    if (effects) vibrate(kind);
  };

  const changeHp = (kind: AmountKind, amount: number, critical = false) =>
    act(
      t(`play.done.${kind}`, { amount }),
      () => changeVitals(db, character.id, kind === 'damage' ? { kind, amount, critical } : { kind, amount }),
      kind === 'damage' ? () => feel('hit') : undefined,
    );

  const changeResource = (resource: ResourceState, kind: PoolKind, amount: number) => {
    const name = resource.name[locale];
    act(
      t(kind === 'spend' ? 'play.resources.spent' : 'play.resources.regained', { name, amount }),
      () => (kind === 'spend' ? spendClassResource : regainClassResource)(db, character.id, resource.id, amount),
    );
  };

  /** Pinning is not a play action: no undo, but in the same queue so that a snapshot never crosses it. */
  const pin = (feature: number | string, pinned: boolean) => {
    queue.current = queue.current.then(() => setFeaturePinned(db, character.id, feature, pinned)).then(reload, () => setMessage(t('play.error')));
  };

  /** A Short Rest offers Arcane or Natural Recovery when it is unused and a slot can come back. */
  const offerRecovery = () => {
    const spent = slots.slots.some((s) => s.level <= MAX_RECOVERED_SLOT_LEVEL && spentSlots(s) > 0);
    const resource = resources.find((r) => r.kind === 'slots' && r.available > 0);
    if (spent && resource) setRecovering(resource);
  };

  const spend = (r: ResourceState) => (r.kind === 'pool' ? setPool({ resource: r, kind: 'spend' }) : r.kind === 'slots' ? setRecovering(r) : changeResource(r, 'spend', 1));

  const rollDeathSave = () => {
    const note = (natural: number) => t(`play.roll.deathOutcome.${deathSaveOutcome(natural)}`);
    const onLanded = (natural: number) => {
      act(t('play.roll.deathSaveDone', { natural, outcome: note(natural) }), () =>
        changeVitals(db, character.id, { kind: 'deathSave', outcome: deathSaveOutcome(natural) }),
      );
    };
    setRolling({ subject: { title: t('play.roll.deathSaveTitle'), bonus: 0, damage: [], once: { onLanded, note } } });
  };

  const cast = (spell: CharacterSpell, mode: CastMode, options: ResourcePower[], cost: number) => {
    const { name, school } = spell.spell;
    const spends = mode.kind === 'slot' || mode.kind === 'pact';
    const text = spends ? t('play.done.castSlot', { spell: name, level: mode.level }) : t('play.done.castFree', { spell: name });
    act(
      options.length > 0 ? t('play.metamagic.done', { text, names: options.map((o) => o.name).join(' + '), cost }) : text,
      async () => {
        if (cost > 0) await spendClassResource(db, character.id, 'sorcery_points', cost);
        if (mode.kind === 'slot') await expendSpellSlot(db, character.id, mode.level);
        if (mode.kind === 'pact') await expendPactSlot(db, character.id);
      },
      () => {
        feel('cast');
        if (effects && !reducedMotion) setBurst((b) => ({ key: (b?.key ?? 0) + 1, name, color: schoolColors[school] }));
      },
    );
  };

  const smiteSlots: SmiteSlot[] = [
    ...shownSlots.map(({ level, available }) => ({ kind: 'slot' as const, level, available })),
    ...(slots.pact ? [{ kind: 'pact' as const, level: slots.pact.level, available: slots.pact.available }] : []),
  ];

  const attackExtras = (target: BonusTarget): RollSubject['extras'] => ({
    ...sheetAttackBonuses(character, sheetSpells, spellTexts, target, lookup, locale),
    on: lasting,
    onToggle: (bonus, on) => {
      if (bonus.mode === 'lasting') setLasting((ids) => new Set(on ? [...ids, bonus.id] : [...ids].filter((id) => id !== bonus.id)));
    },
    onSpend: (strike, slot) =>
      act(t('play.done.castSlot', { spell: strike.name[locale], level: slot.level }), () =>
        slot.kind === 'pact' ? expendPactSlot(db, character.id) : expendSpellSlot(db, character.id, slot.level),
      ),
  });

  const usesTrack = (name: string, max: number, used: number, change: (delta: 1 | -1) => Promise<boolean>) => (
    <ResourceTrack
      name={name}
      max={max}
      used={used}
      pool={false}
      headless
      a11yLabel={t('play.uses.label', { name, available: max - used, max })}
      spendLabel={t('play.uses.spend', { name })}
      regainLabel={t('play.uses.regain', { name })}
      onSpend={() => act(t('play.uses.spent', { name }), () => change(1))}
      onRegain={() => act(t('play.uses.regained', { name }), () => change(-1))}
    />
  );

  // The uses stay in sight: the text is what the drawer hides.
  const usesDetail = (max: number | null | undefined, used: number, recovery: FeatureRecovery | null | undefined, powerKey: string, oneOnShortRest = false) =>
    [max && t('play.uses.left', { available: max - used, max }), max && recovery && t(oneOnShortRest ? 'play.uses.oneOnShortRest' : `recovery.${recovery}`), costOf(powerKey)].filter(Boolean).join(' · ');

  const ownFeature = (f: (typeof character.features)[number]) => (
    <View key={f.id}>
      <FeatureItem name={f.name} detail={usesDetail(f.maxUses, f.usesSpent, f.recovery, `own:${f.id}`)} text={f.description} custom pinned={f.pinned} onTogglePin={() => pin(f.id, !f.pinned)} />
      {f.maxUses === null ? null : usesTrack(f.name, f.maxUses, f.usesSpent, (delta) => changeFeatureUses(db, character.id, f.id, delta))}
    </View>
  );

  const ruleFeature = (f: AutoFeature) => {
    const max = f.limits?.maxUses;
    const used = Math.min(featureUses[f.key] ?? 0, max ?? 0);
    const pinned = character.pinnedFeatures.includes(f.key);
    return (
      <View key={f.key}>
        <FeatureItem name={f.name} detail={usesDetail(max, used, f.limits?.recovery, f.key, f.limits?.oneOnShortRest)} text={f.text} custom={f.custom} pinned={pinned} onTogglePin={() => pin(f.key, !pinned)} />
        {max ? usesTrack(f.name, max, used, (delta) => changeRuleFeatureUses(db, character.id, f.key, delta)) : null}
      </View>
    );
  };

  const powerLine = (p: ResourcePower) => (
    <PressableScale key={p.key} onPress={() => setPower(p)} pressedScale={0.985} accessibilityRole="button" style={styles.line}>
      <View style={styles.flex}>
        <Text variant="body">{p.name}</Text>
        <Text variant="caption" color="textMuted">
          {t('play.power.cost', { cost: p.cost ?? t('play.metamagic.spellLevel') })}
        </Text>
      </View>
      <Icon name="sparkle" color={colors.accent} size={20} />
    </PressableScale>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <PressableScale onPress={onLeave} accessibilityRole="button" accessibilityLabel={t('play.leave')} style={styles.close}>
          <Icon name="close" color={colors.accent} />
        </PressableScale>
        <Text variant="headline" numberOfLines={1} accessibilityRole="header" style={styles.flex}>
          {character.name}
        </Text>
      </View>

      <View style={styles.hp}>
        <HpBar current={own.wildShape?.hp ?? hpCurrent} max={beast && own.wildShape?.hp ? beast.hp.average : hpMax} temp={hpTemp} />
        {beast && own.wildShape?.hp ? (
          <Text variant="caption" color="textMuted">
            {t('play.shape.ownHp', { hp: hpCurrent, max: hpMax })}
          </Text>
        ) : null}
        <View style={styles.row}>
          {[-5, -1, 1, 5].map((step) => {
            const amount = Math.abs(step);
            return (
              <Button
                key={step}
                label={formatModifier(step)}
                accessibilityLabel={t(step < 0 ? 'play.quickDamage' : 'play.quickHeal', { amount })}
                variant={step < 0 ? 'danger' : 'secondary'}
                onPress={() => changeHp(step < 0 ? 'damage' : 'heal', amount)}
                style={styles.quick}
              />
            );
          })}
        </View>
        <View style={styles.row}>
          <Button label={t('play.damage')} variant="danger" onPress={() => setAmountKind('damage')} style={styles.quick} />
          <Button label={t('play.heal')} onPress={() => setAmountKind('heal')} style={styles.quick} />
          <Button label={t('play.temp')} onPress={() => setAmountKind('temp')} style={styles.quick} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {status !== 'up' ? (
          <SheetSection title={t(`play.statusTitle.${status}`)}>
            <Text variant="small" color="textMuted" style={styles.padded}>
              {t(`play.statusBody.${status}`)}
            </Text>
            <DeathSaveRow label={t('sheet.successes')} count={deathSaves.successes} tone="accent" />
            <DeathSaveRow label={t('sheet.failures')} count={deathSaves.failures} tone="danger" last />
            {status === 'dying' ? (
              <View style={styles.saves}>
                <Button label={t('play.roll.deathSave')} icon="dice" variant="primary" onPress={rollDeathSave} style={styles.rollSave} />
                {DEATH_SAVE_OUTCOMES.map((outcome) => (
                  <Button
                    key={outcome}
                    label={t(`play.deathSave.${outcome}`)}
                    variant={outcome === 'failure' || outcome === 'natural1' ? 'danger' : 'secondary'}
                    onPress={() => act(t('play.done.deathSave'), () => changeVitals(db, character.id, { kind: 'deathSave', outcome }))}
                    style={styles.save}
                  />
                ))}
              </View>
            ) : null}
          </SheetSection>
        ) : null}

        <TileRow>
          <StatTile
            label={t('sheet.armorClass')}
            value={String(numbers.armorClass.value)}
            computed={beast ? undefined : numbers.armorClass}
            hint={t('play.armor.hint')}
            onPress={() => setArmorOpen(true)}
          />
          <StatTile
            label={t('sheet.initiative')}
            value={formatModifier(numbers.initiative)}
            hint={t('play.roll.hint')}
            onPress={() => setRolling({ subject: { title: t('sheet.initiative'), bonus: numbers.initiative, damage: [] } })}
          />
          {numbers.spellcasting.length > 0 ? (
            <StatTile
              label={t('sheet.spellSaveDc')}
              value={numbers.spellcasting.map((line) => line.saveDc.value).join(' / ')}
              computed={numbers.spellcasting.length === 1 ? numbers.spellcasting[0].saveDc : undefined}
            />
          ) : null}
        </TileRow>
        <TileRow>
          <StatTile
            label={t('sheet.inspiration')}
            value={t(character.inspiration ? 'sheet.inspirationOn' : 'sheet.inspirationOff')}
            selected={character.inspiration}
            hint={t('play.inspiration.hint')}
            onPress={() => act(t(character.inspiration ? 'play.inspiration.off' : 'play.inspiration.on'), () => setInspiration(db, character.id, !character.inspiration))}
          />
          <StatTile
            label={t('play.xp.label')}
            value={formatInteger(character.xp, locale)}
            sub={
              numbers.nextLevelXp === null
                ? undefined
                : character.xp >= numbers.nextLevelXp
                  ? t('play.xp.ready', { level: character.level + 1 })
                  : t('sheet.nextLevel', { xp: formatInteger(numbers.nextLevelXp, locale) })
            }
            hint={t('play.xp.hint')}
            onPress={() => setXpOpen(true)}
          />
        </TileRow>

        {[numbers.abilities.slice(0, 3), numbers.abilities.slice(3)].map((row) => (
          <TileRow key={row[0].ability}>
            {row.map((a) => (
              <StatTile
                key={a.ability}
                label={t(`ability.${a.ability}.name`)}
                value={formatModifier(a.modifier)}
                hint={t('play.roll.hint')}
                onPress={() => setRolling({ subject: null, ability: a.ability })}
              />
            ))}
          </TileRow>
        ))}

        {resources.length > 0 ? (
          <SheetSection title={t('play.resources.title')}>
            {resources.map((r) => {
              const name = r.name[locale];
              const isPool = r.kind === 'pool';
              return (
                <View key={r.id}>
                  <ResourceTrack
                    name={name}
                    max={r.max}
                    used={r.used}
                    pool={isPool}
                    a11yLabel={t('play.resources.label', { name, available: r.available, max: r.max })}
                    spendLabel={t(isPool ? 'play.resources.spendAmount' : 'play.resources.spend', { name })}
                    regainLabel={t(isPool ? 'play.resources.regainAmount' : 'play.resources.regain', { name })}
                    onSpend={() => spend(r)}
                    onRegain={() => (isPool ? setPool({ resource: r, kind: 'regain' }) : changeResource(r, 'regain', 1))}
                  />
                  {powers
                    .filter((p) => p.resource === r.id && !p.metamagic)
                    .map(powerLine)}
                  {r.id === 'sorcery_points' && metamagic ? (
                    <>
                      <Text variant="bodyStrong" color="accent" accessibilityRole="header" style={styles.padded}>
                        {t('play.metamagic.title')}
                      </Text>
                      {metamagic.known.map(powerLine)}
                      {metamagic.known.length < metamagic.allowed ? (
                        <Text variant="caption" color="textMuted">
                          {t('play.metamagic.where')}
                        </Text>
                      ) : null}
                    </>
                  ) : null}
                  {r.id === 'wild_shape' && !beast ? (
                    <Button label={t('play.shape.open')} onPress={() => setShaping(true)} block />
                  ) : null}
                  {r.id === 'sorcery_points' ? (
                    <Button label={t('play.convert.open')} compact onPress={() => setConverting(r)} style={styles.convert} />
                  ) : null}
                </View>
              );
            })}
          </SheetSection>
        ) : null}

        {shownSlots.length > 0 || slots.pact ? (
          <SheetSection title={t('sheet.spellSlots')}>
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
                a11yLabel={`${t('sheet.pactSlots')}, ${t('sheet.slotsLabel', { used: slots.pact.used, max: slots.pact.max, level: slots.pact.level })}`}
              />
            ) : null}
          </SheetSection>
        ) : null}

        {limited.length + limitedOwn.length > 0 ? (
          <SheetSection title={t('play.uses.title')}>
            {limitedOwn.map(ownFeature)}
            {limited.map(ruleFeature)}
          </SheetSection>
        ) : null}

        {pinnedRules.length + pinnedOwn.length > 0 ? (
          <SheetSection title={t('play.pin.title')}>
            {pinnedOwn.map(ownFeature)}
            {pinnedRules.map(ruleFeature)}
          </SheetSection>
        ) : null}

        {beast ? (
          <SheetSection title={t('play.shape.now', { name: localized(beast.name, locale) })}>
            <Text variant="small" color="textMuted" style={styles.padded}>
              {`${beastLine(beast)}. ${t('play.shape.noSpells')}`}
            </Text>
            {beast.actions.flatMap(({ name, attack }) =>
              attack ? (
                <PressableScale
                  key={name.en}
                  onPress={() =>
                    setRolling({
                      subject: {
                        title: localized(name, locale),
                        bonus: attack.bonus,
                        cumulative: true,
                        damage: attack.damage.map((d) => ({
                          ...(findDice(d.dice)[0] ?? { terms: [], constant: d.average }),
                          type: t(`damageType.${d.type}`).toLowerCase(),
                        })),
                        extras: attackExtras({ weapon: null, ability: undefined, dice: null, beast: attack.kind === 'ranged' ? 'ranged' : 'melee' }),
                      },
                    })
                  }
                  pressedScale={0.985}
                  accessibilityRole="button"
                  accessibilityHint={t('play.roll.hint')}
                  style={styles.line}
                >
                  <View style={styles.flex}>
                    <Text variant="body">{localized(name, locale)}</Text>
                    <Text variant="caption" color="textMuted">
                      {attack.damage.map((d) => `${d.dice} ${t(`damageType.${d.type}`).toLowerCase()}`).join(' + ')}
                    </Text>
                  </View>
                  <Text variant="bodyStrong" color="accent">
                    {formatModifier(attack.bonus)}
                  </Text>
                </PressableScale>
              ) : (
                []
              ),
            )}
            <BeastEntries entries={[...beast.actions, ...beast.bonusActions, ...beast.reactions, ...beast.traits]} />
            <Button label={t('play.shape.leave')} onPress={() => act(t('play.shape.left'), () => leaveWildShape(db, own.id))} block />
          </SheetSection>
        ) : null}

        {!beast && character.attacks.length > 0 ? (
          <SheetSection title={t('sheet.attacks')}>
            {character.attacks.map((a) => {
              const line = attackLine(a, character, numbers.proficiencyBonus);
              return (
                <PressableScale
                  key={a.id}
                  onPress={() => setRolling({ subject: { title: a.name, bonus: line.bonus, damage: line.rolls, cumulative: a.build !== null, extras: attackExtras(attackTarget(a, character)) } })}
                  // Neither a bonus nor dice: nothing to roll.
                  disabled={line.bonus === null && line.rolls.length === 0}
                  pressedScale={0.985}
                  accessibilityRole="button"
                  accessibilityHint={t('play.roll.hint')}
                  style={styles.line}
                >
                  <View style={styles.flex}>
                    <Text variant="body">{a.name}</Text>
                    {line.damage !== '' ? (
                      <Text variant="caption" color="textMuted">
                        {line.damage}
                      </Text>
                    ) : null}
                  </View>
                  <Text variant="bodyStrong" color="accent">
                    {line.bonus === null ? t('sheet.noAttackRoll') : formatModifier(line.bonus)}
                  </Text>
                </PressableScale>
              );
            })}
          </SheetSection>
        ) : null}

        {groups.map((group) => (
          <SheetSection
            key={group.level}
            title={group.level === 0 ? t('spellLevel.cantrip') : t('spellLevel.level', { level: group.level })}
          >
            {group.spells.map((s) => (
              <PressableScale
                key={s.id}
                onPress={() => setCasting(s)}
                pressedScale={0.985}
                accessibilityRole="button"
                accessibilityLabel={[s.spell.name, t(`spellStatus.${s.status}`), s.subclass, s.spell.concentration ? t('spell.concentration') : null]
                  .filter(Boolean)
                  .join(', ')}
                accessibilityHint={t('play.tapToCast')}
                style={styles.line}
              >
                <View style={[styles.dot, { backgroundColor: schoolColors[s.spell.school] }]} />
                <View style={styles.flex}>
                  <Text variant="body">{s.spell.name}</Text>
                  <Text variant="caption" color="textMuted">
                    {[t(`spellStatus.${s.status}`), s.subclass, s.spell.concentration ? t('spell.concentration') : null, s.spell.ritual ? t('spell.ritual') : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <Icon name="sparkle" color={colors.accent} size={20} />
              </PressableScale>
            ))}
          </SheetSection>
        ))}

        <SheetSection title={t('play.rest')}>
          <Text variant="small" color="textMuted" style={styles.padded}>
            {t(status === 'up' ? 'play.restHint' : 'play.restNeedsHp')}
          </Text>
          <View style={[styles.row, styles.padded]}>
            <Button
              label={t('play.shortRest')}
              disabled={status !== 'up'}
              onPress={() => act(t('play.done.shortRest'), () => shortRest(db, character.id), offerRecovery)}
              style={styles.quick}
            />
            <Button
              label={t('play.longRest')}
              disabled={status !== 'up'}
              onPress={() => act(t('play.done.longRest'), () => longRest(db, character.id))}
              style={styles.quick}
            />
          </View>
        </SheetSection>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
        <Text variant="small" color="textMuted" numberOfLines={2} accessibilityLiveRegion="polite" style={styles.flex}>
          {message ?? t('play.ready')}
        </Text>
        <Button label={t('play.roll.button')} icon="dice" compact onPress={() => setRolling({ subject: null })} />
        <Button label={t('play.undo')} compact disabled={undoCount === 0} onPress={undo} />
      </View>

      {effects ? (
        <BloodOverlay intensity={bloodIntensity(hpCurrent, hpMax)} beating={status !== 'dead' && isCritical(hpCurrent, hpMax)} />
      ) : null}
      {burst ? <CastBurst key={burst.key} name={burst.name} color={burst.color} onDone={() => setBurst(null)} /> : null}

      {amountKind ? (
        <AmountSheet
          kind={amountKind}
          canBeCritical={status === 'dying' || status === 'stable'}
          onClose={() => setAmountKind(null)}
          onConfirm={(amount, critical) => {
            setAmountKind(null);
            changeHp(amountKind, amount, critical);
          }}
        />
      ) : null}
      {pool ? (
        <AmountSheet
          kind={pool.kind}
          title={t(pool.kind === 'spend' ? 'play.resources.spendTitle' : 'play.resources.regainTitle', { name: pool.resource.name[locale] })}
          max={pool.kind === 'spend' ? pool.resource.available : pool.resource.used}
          canBeCritical={false}
          onClose={() => setPool(null)}
          onConfirm={(amount) => {
            changeResource(pool.resource, pool.kind, amount);
            setPool(null);
          }}
        />
      ) : null}
      {recovering ? (
        <RecoverSheet
          title={recovering.name[locale]}
          slots={slots}
          budget={slotRecoveryBudget(character, recovering.id as SlotRecoveryId)}
          onClose={() => setRecovering(null)}
          onConfirm={(levels) => {
            setRecovering(null);
            act(t('play.recover.done', { name: recovering.name[locale] }), () => recoverSlots(db, character.id, recovering.id as SlotRecoveryId, levels));
          }}
        />
      ) : null}
      {converting ? (
        <ConvertSheet
          character={character}
          points={converting}
          slots={slots}
          onClose={() => setConverting(null)}
          onCreate={(level, cost) => {
            setConverting(null);
            act(t('play.convert.created', { level, cost }), () => createSlot(db, character.id, level));
          }}
          onConvert={(level) => {
            setConverting(null);
            act(t('play.convert.converted', { level }), () => convertSlot(db, character.id, level));
          }}
        />
      ) : null}
      {shaping ? (
        <ShapeSheet
          edition={own.edition}
          druidLevel={own.classes.find((c) => c.classId === 'druid')?.level ?? 0}
          available={resources.find((r) => r.id === 'wild_shape')?.available ?? 0}
          onClose={() => setShaping(false)}
          onTake={(b) => {
            setShaping(false);
            act(t('play.shape.taken', { name: localized(b.name, locale) }), () => takeWildShape(db, own.id, beastKey(b)), () => feel('cast'));
          }}
        />
      ) : null}
      {power ? (
        <PowerSheet
          power={power}
          available={resources.find((r) => r.id === power.resource)?.available ?? 0}
          useLabel={
            power.cost === 1 && (power.resource === 'channel_divinity' || power.resource === 'paladin_channel_divinity')
              ? t('play.uses.spend', { name: resources.find((r) => r.id === power.resource)?.name[locale] ?? power.name })
              : undefined
          }
          onClose={() => setPower(null)}
          onUse={(cost) => {
            setPower(null);
            act(t('play.power.used', { name: power.name, cost }), () => spendClassResource(db, character.id, power.resource, cost));
          }}
        />
      ) : null}
      {rolling ? (
        <RollSheet
          subject={rolling.subject}
          ability={rolling.ability}
          numbers={numbers}
          smiteSlots={smiteSlots}
          effects={effects}
          onClose={() => setRolling(null)}
          history={rollHistory.rolls}
          onClearHistory={rollHistory.clear}
          onRolled={({ title, total, detail, natural }) => {
            setMessage(t('play.roll.result', { name: title, total }));
            rollHistory.add({ title, total, detail });
            if (natural === 20) feel('cast');
            if (natural === 1) feel('hit');
          }}
        />
      ) : null}
      {armorOpen ? (
        <ArmorClassSheet
          edition={character.edition}
          armorClass={numbers.armorClass}
          defenses={character.defenses}
          onClose={() => setArmorOpen(false)}
          onChange={(name, on, change) => act(t(on ? 'play.armor.on' : 'play.armor.off', { name }), () => changeDefenses(db, own.id, change))}
        />
      ) : null}
      {xpOpen ? (
        <XpSheet
          total={t('sheet.xp', { xp: formatInteger(character.xp, locale) })}
          next={numbers.nextLevelXp === null ? null : t('sheet.nextLevel', { xp: formatInteger(numbers.nextLevelXp, locale) })}
          onClose={() => setXpOpen(false)}
          onConfirm={(delta) => {
            setXpOpen(false);
            act(t(delta > 0 ? 'play.xp.added' : 'play.xp.removed', { amount: Math.abs(delta) }), () => changeXp(db, character.id, delta));
          }}
        />
      ) : null}
      {casting ? (
        <CastSheet
          spell={casting}
          slots={slots}
          onClose={() => setCasting(null)}
          onRead={() => {
            setCasting(null);
            guard(() =>
              router.push({ pathname: '/spell/[slug]', params: { slug: casting.spell.slug, mode: character.spellRuleset } }),
            );
          }}
          metamagic={metamagic}
          sorceryPoints={resources.find((r) => r.id === 'sorcery_points')?.available ?? 0}
          onCast={(mode, options, cost) => {
            setCasting(null);
            cast(casting, mode, options, cost);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: screenGutter },
  flex: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, paddingRight: screenGutter },
  close: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
  hp: {
    gap: spacing.md,
    paddingHorizontal: screenGutter,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  row: { flexDirection: 'row', gap: spacing.sm },
  quick: { flex: 1, paddingHorizontal: spacing.xs },
  content: { gap: spacing.lg, padding: screenGutter },
  padded: { paddingVertical: spacing.sm },
  saves: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingVertical: spacing.sm },
  rollSave: { flexBasis: '100%' },
  save: { flexGrow: 1, flexBasis: '45%', paddingHorizontal: spacing.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: hitTarget, paddingVertical: spacing.xs },
  convert: { alignSelf: 'flex-start', marginVertical: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: radii.pill },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm,
    paddingHorizontal: screenGutter,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
