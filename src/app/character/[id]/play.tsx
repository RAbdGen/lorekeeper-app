import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmountSheet, BloodOverlay, CastBurst, CastSheet, HpBar, type AmountKind, type PoolKind } from '@/components/play';
import { DeathSaveRow, ResourceTrack, SheetSection, SlotTrack, StatTile, TileRow } from '@/components/characters';
import { Button, Icon, PressableScale, Text } from '@/components/ui';
import {
  changeVitals,
  DataError,
  expendPactSlot,
  expendSpellSlot,
  longRest,
  regainClassResource,
  restorePlaySnapshot,
  shortRest,
  spendClassResource,
  takePlaySnapshot,
  type CharacterSpell,
  type PlaySnapshot,
  type ResourceState,
} from '@/db';
import { groupByLevel, sheetNumbers } from '@/features/characters';
import { bloodIntensity, isCritical, type CastMode } from '@/features/play';
import { useCharacterSheet, type CharacterSheetData } from '@/hooks/useCharacters';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { usePlayEffects } from '@/hooks/usePlayEffects';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useLocale, useT } from '@/i18n';
import { DEATH_SAVE_OUTCOMES, formatModifier, vitalStatus } from '@/rules';
import { colors, hitTarget, radii, schoolColors, screenGutter, spacing } from '@/theme';

const MAX_UNDO = 30;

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
  const { character, spells, slots, resources } = data;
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
  const [burst, setBurst] = useState<{ key: number; name: string; color: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [undoCount, setUndoCount] = useState(0);
  const history = useRef<PlaySnapshot[]>([]);
  // One action at a time: each snapshot must hold the result of the action before it.
  const queue = useRef<Promise<void>>(Promise.resolve());

  const numbers = useMemo(() => sheetNumbers(character), [character]);
  const groups = useMemo(() => groupByLevel(spells), [spells]);
  const { hpCurrent, hpMax, hpTemp, deathSaves } = character;
  const status = vitalStatus({
    hpCurrent,
    hpMax,
    hpTemp,
    deathSuccesses: deathSaves.successes,
    deathFailures: deathSaves.failures,
  });
  const shownSlots = slots.slots.filter((s) => s.max > 0);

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
      if ((await action()) === false) return t('play.done.nothing');
      history.current = [...history.current, before].slice(-MAX_UNDO);
      onDone?.();
      return text;
    });

  const undo = () =>
    enqueue(async () => {
      const before = history.current.at(-1);
      if (!before) return t('play.done.nothing');
      await restorePlaySnapshot(db, character.id, before);
      history.current = history.current.slice(0, -1);
      return t('play.done.undone');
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

  const cast = (spell: CharacterSpell, mode: CastMode) => {
    const { name, school } = spell.spell;
    const spends = mode.kind === 'slot' || mode.kind === 'pact';
    act(
      spends ? t('play.done.castSlot', { spell: name, level: mode.level }) : t('play.done.castFree', { spell: name }),
      async () => {
        if (mode.kind === 'slot') await expendSpellSlot(db, character.id, mode.level);
        if (mode.kind === 'pact') await expendPactSlot(db, character.id);
      },
      () => {
        feel('cast');
        if (effects && !reducedMotion) setBurst((b) => ({ key: (b?.key ?? 0) + 1, name, color: schoolColors[school] }));
      },
    );
  };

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
        <HpBar current={hpCurrent} max={hpMax} temp={hpTemp} />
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
          <StatTile label={t('sheet.armorClass')} value={String(numbers.armorClass.value)} computed={numbers.armorClass} />
          <StatTile label={t('sheet.initiative')} value={formatModifier(numbers.initiative)} />
          {numbers.spellcasting.length > 0 ? (
            <StatTile
              label={t('sheet.spellSaveDc')}
              value={numbers.spellcasting.map((line) => line.saveDc.value).join(' / ')}
              computed={numbers.spellcasting.length === 1 ? numbers.spellcasting[0].saveDc : undefined}
            />
          ) : null}
        </TileRow>

        {character.attacks.length > 0 ? (
          <SheetSection title={t('sheet.attacks')}>
            {character.attacks.map((a) => (
              <View key={a.id} style={styles.line}>
                <View style={styles.flex}>
                  <Text variant="body">{a.name}</Text>
                  {a.damage !== '' || a.damageType !== '' ? (
                    <Text variant="caption" color="textMuted">
                      {[a.damage, a.damageType].filter(Boolean).join(' ')}
                    </Text>
                  ) : null}
                </View>
                <Text variant="bodyStrong" color="accent">
                  {a.attackBonus === null ? t('sheet.noAttackRoll') : formatModifier(a.attackBonus)}
                </Text>
              </View>
            ))}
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

        {resources.length > 0 ? (
          <SheetSection title={t('play.resources.title')}>
            {resources.map((r) => {
              const name = r.name[locale];
              const isPool = r.kind === 'pool';
              return (
                <ResourceTrack
                  key={r.id}
                  name={name}
                  max={r.max}
                  used={r.used}
                  pool={isPool}
                  a11yLabel={t('play.resources.label', { name, available: r.available, max: r.max })}
                  spendLabel={t(isPool ? 'play.resources.spendAmount' : 'play.resources.spend', { name })}
                  regainLabel={t(isPool ? 'play.resources.regainAmount' : 'play.resources.regain', { name })}
                  onSpend={() => (isPool ? setPool({ resource: r, kind: 'spend' }) : changeResource(r, 'spend', 1))}
                  onRegain={() => (isPool ? setPool({ resource: r, kind: 'regain' }) : changeResource(r, 'regain', 1))}
                />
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
                accessibilityLabel={[s.spell.name, t(`spellStatus.${s.status}`), s.spell.concentration ? t('spell.concentration') : null]
                  .filter(Boolean)
                  .join(', ')}
                accessibilityHint={t('play.tapToCast')}
                style={styles.line}
              >
                <View style={[styles.dot, { backgroundColor: schoolColors[s.spell.school] }]} />
                <View style={styles.flex}>
                  <Text variant="body">{s.spell.name}</Text>
                  <Text variant="caption" color="textMuted">
                    {[t(`spellStatus.${s.status}`), s.spell.concentration ? t('spell.concentration') : null, s.spell.ritual ? t('spell.ritual') : null]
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
              onPress={() => act(t('play.done.shortRest'), () => shortRest(db, character.id))}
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
          onCast={(mode) => {
            setCasting(null);
            cast(casting, mode);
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
  save: { flexGrow: 1, flexBasis: '45%', paddingHorizontal: spacing.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: hitTarget, paddingVertical: spacing.xs },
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
