import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { Badge, DescriptionView, useSpellBadges } from '@/components/spells';
import { BottomSheet, Button, Icon, PressableScale, Text } from '@/components/ui';
import { DataError, deleteUserSpell, findSrdCounterpart, getSpellBySlug, type Locale, type Spell } from '@/db';
import { notifyDataImported } from '@/features/backup/events';
import { otherEdition, parseDescription, preferredSpellSlug } from '@/features/spells';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useClassName } from '@/hooks/useClassName';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useLocale, useT } from '@/i18n';
import { colors, radii, schoolColors, screenGutter, spacing } from '@/theme';

type LoadState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; spell: Spell; otherName: string | null; counterpartSlug: string | null };

const otherLocale = (locale: Locale): Locale => (locale === 'fr' ? 'en' : 'fr');
const enter = (delay: number) => FadeInDown.duration(320).delay(delay).reduceMotion(ReduceMotion.System);

export default function SpellScreen() {
  // `mode`: the spell ruleset of the character this spell was opened from (absent from the grimoire, where the
  // exact spell asked for is shown). It only picks which version to display, nothing attached is changed.
  const { slug, mode } = useLocalSearchParams<{ slug: string; mode?: string }>();
  const db = useSQLiteContext();
  const { locale } = useLocale();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  // On each focus: the spell may have been edited on the screen above.
  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      // The version to show is settled before anything is displayed, so the other one never flashes first.
      const [asked, counterpart] = await Promise.all([
        getSpellBySlug(db, slug, locale),
        // The same SRD spell in the other edition, when it exists (not all do: 2 are 2014 only, 22 are 2024 only).
        findSrdCounterpart(db, slug),
      ]);
      if (!asked) return !cancelled && setState({ status: 'missing' });
      const shownSlug = preferredSpellSlug(asked, counterpart, mode);
      const swapped = shownSlug !== slug;
      const [spell, other, shownCounterpart] = await Promise.all([
        swapped ? getSpellBySlug(db, shownSlug, locale) : asked,
        getSpellBySlug(db, shownSlug, otherLocale(locale)),
        // From the shown version, the other one is the one that was asked for.
        swapped ? { slug } : counterpart,
      ]);
      if (cancelled) return;
      if (!spell) return setState({ status: 'missing' });
      // The other-language name only exists when that translation does.
      const otherName = other && other.locale !== spell.locale && other.name !== spell.name ? other.name : null;
      setState({
        status: 'ready',
        spell,
        otherName,
        counterpartSlug: spell.source === 'srd' && shownCounterpart ? shownCounterpart.slug : null,
      });
    })().catch(() => !cancelled && setState({ status: 'missing' }));
    return () => {
      cancelled = true;
    };
  }, [db, slug, locale, mode]));

  if (state.status === 'loading') return <View style={styles.screen} />;
  if (state.status === 'missing') return <MissingSpell />;
  return (
    <SpellSheet
      spell={state.spell}
      otherName={state.otherName}
      counterpartSlug={state.counterpartSlug}
      requestedLocale={locale}
    />
  );
}

function MissingSpell() {
  const { t } = useT();
  return (
    <View style={[styles.screen, styles.missing]}>
      <Text variant="headline" style={styles.center}>
        {t('spell.notFoundTitle')}
      </Text>
      <Text variant="body" color="textMuted" style={styles.center}>
        {t('spell.notFoundBody')}
      </Text>
    </View>
  );
}

function SpellSheet({
  spell,
  otherName,
  counterpartSlug,
  requestedLocale,
}: {
  spell: Spell;
  otherName: string | null;
  /** Slug of the same SRD spell in the other edition, null when there is none. */
  counterpartSlug: string | null;
  requestedLocale: Locale;
}) {
  const { t } = useT();
  const classLabel = useClassName();
  const router = useRouter();
  const bottomInset = useBottomInset(spacing.xxl);
  // Both editions of an SRD spell exist side by side: say which one this is.
  const badges = useSpellBadges(spell.source, spell.edition, 'always');
  const counterpartEdition = otherEdition(spell.edition);
  const schoolColor = schoolColors[spell.school];
  const description = useMemo(() => parseDescription(spell.description), [spell.description]);
  const higherLevels = useMemo(() => parseDescription(spell.higherLevels), [spell.higherLevels]);

  const levelLine =
    spell.level === 0
      ? t(`spell.cantripOf.${spell.school}`)
      : t('spell.levelOf', { level: spell.level, school: t(`school.${spell.school}`) });
  const components = [
    spell.components.verbal ? t('spell.componentVerbal') : null,
    spell.components.somatic ? t('spell.componentSomatic') : null,
    spell.components.material ? t('spell.componentMaterial') : null,
  ]
    .filter(Boolean)
    .join(', ');
  const usesFallback = spell.locale !== requestedLocale;

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={enter(0)} style={styles.titleBlock}>
          <Text variant="display" accessibilityRole="header" selectable>
            {spell.name}
          </Text>
          {otherName ? (
            <Text variant="subtitle" color="textMuted" selectable>
              {otherName}
            </Text>
          ) : null}
          <View style={styles.levelLine}>
            <View style={[styles.dot, { backgroundColor: schoolColor }]} />
            <Text variant="bodyStrong" style={{ color: schoolColor }}>
              {levelLine}
            </Text>
          </View>
          {badges.length > 0 || spell.ritual || spell.concentration ? (
            <View style={styles.tags}>
              {badges.map((badge) => (
                <Badge key={badge.key} label={badge.label} tone={badge.tone} />
              ))}
              {spell.ritual ? <Badge label={t('spell.ritual')} /> : null}
              {spell.concentration ? <Badge label={t('spell.concentration')} /> : null}
            </View>
          ) : null}
          {counterpartSlug ? (
            <PressableScale
              onPress={() => router.replace({ pathname: '/spell/[slug]', params: { slug: counterpartSlug } })}
              accessibilityRole="link"
              accessibilityLabel={t(`spell.viewEdition.${counterpartEdition}`)}
              hitSlop={{ top: 8, bottom: 8 }}
              style={styles.editionLink}
            >
              <Text variant="label" color="accent">
                {t(`spell.viewEdition.${counterpartEdition}`)}
              </Text>
              <Icon name="chevron-right" color={colors.accent} size={14} />
            </PressableScale>
          ) : null}
        </Animated.View>

        <Animated.View entering={enter(80)} style={styles.card}>
          <Fact label={t('spell.castingTime')} value={spell.castingTime} />
          <Fact label={t('spell.range')} value={spell.range} />
          <Fact label={t('spell.components')} value={components} note={spell.material} />
          <Fact label={t('spell.duration')} value={spell.duration} />
          <View style={[styles.fact, styles.lastFact]}>
            <Text variant="small" color="textMuted" style={styles.factLabel}>
              {t('spell.classes')}
            </Text>
            <View style={styles.classes}>
              {spell.classes.map((classId) => (
                <View key={classId} style={styles.classPill}>
                  <Text variant="label" color="text">
                    {classLabel(classId)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeIn.duration(360).delay(160).reduceMotion(ReduceMotion.System)} style={styles.body}>
          {usesFallback ? (
            <Text variant="caption" color="textFaint" style={styles.note}>
              {t('spell.fallbackNote', { language: t(`spell.languageName.${spell.locale}`) })}
            </Text>
          ) : null}
          <DescriptionView blocks={description} />

          {higherLevels.length > 0 ? (
            <View style={styles.higher}>
              <Text variant="headline" color="accent" accessibilityRole="header">
                {spell.level === 0 ? t('spell.cantripUpgrade') : t('spell.higherLevels')}
              </Text>
              <DescriptionView blocks={higherLevels} />
            </View>
          ) : null}

          {spell.source === 'srd' ? (
            <Text variant="caption" color="textFaint" style={styles.source}>
              {spell.edition === '2014' ? t('spell.sourceSrd51') : t('spell.sourceSrd')}
            </Text>
          ) : null}
          <SpellActions spell={spell} />
        </Animated.View>
      </ScrollView>
    </>
  );
}

/** Any spell can be copied; the user's own ones can also be edited and deleted. */
function SpellActions({ spell }: { spell: Spell }) {
  const { t } = useT();
  const router = useRouter();
  const db = useSQLiteContext();
  const { leave } = useScreenExit();
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<'spell.deleteUsed' | 'spell.deleteError' | null>(null);
  const [busy, setBusy] = useState(false);
  const deleting = useRef(false);

  const close = () => {
    setConfirming(false);
    setFailure(null);
  };
  const remove = async () => {
    if (deleting.current) return;
    deleting.current = true;
    setBusy(true);
    try {
      await deleteUserSpell(db, spell.id);
      close();
      notifyDataImported();
      leave();
    } catch (e) {
      deleting.current = false;
      setBusy(false);
      setFailure(e instanceof DataError && e.code === 'spell_in_use' ? 'spell.deleteUsed' : 'spell.deleteError');
    }
  };

  return (
    <View style={styles.actions}>
      <Button label={t('spell.copy')} icon="copy" onPress={() => router.push({ pathname: '/spell/custom', params: { copy: spell.slug } })} />
      {spell.source !== 'srd' ? (
        <>
          <Button label={t('spell.edit')} icon="edit" onPress={() => router.push({ pathname: '/spell/custom', params: { edit: spell.slug } })} />
          <Button label={t('spell.delete')} icon="trash" variant="danger" onPress={() => setConfirming(true)} />
        </>
      ) : null}
      <BottomSheet visible={confirming} title={t('spell.deleteTitle', { name: spell.name })} closeLabel={t('spell.cancel')} onClose={close}>
        <View style={styles.sheetBody}>
          <Text variant="body" color={failure ? 'danger' : 'textMuted'} accessibilityLiveRegion="polite">
            {t(failure ?? 'spell.deleteBody')}
          </Text>
          <View style={styles.sheetActions}>
            <Button label={t('spell.cancel')} variant="ghost" onPress={close} />
            {failure !== 'spell.deleteUsed' ? (
              <Button label={t('spell.delete')} icon="trash" variant="danger" busy={busy} onPress={() => void remove()} />
            ) : null}
          </View>
        </View>
      </BottomSheet>
    </View>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <View style={styles.fact}>
      <Text variant="small" color="textMuted" style={styles.factLabel}>
        {label}
      </Text>
      <View style={styles.factValue}>
        <Text variant="body" selectable>
          {value}
        </Text>
        {note ? (
          <Text variant="small" color="textMuted" selectable>
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, gap: spacing.xl },
  titleBlock: { gap: spacing.xs },
  levelLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: radii.pill },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  editionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    minHeight: 32,
    marginTop: spacing.xs,
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  fact: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  lastFact: { borderBottomWidth: 0 },
  factLabel: { width: 96 },
  factValue: { flex: 1, gap: spacing.xxs },
  classes: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  classPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
  },
  body: { gap: spacing.lg },
  note: { fontStyle: 'italic' },
  higher: { gap: spacing.md, paddingTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderStrong },
  source: { marginTop: spacing.md },
  actions: { gap: spacing.sm, marginTop: spacing.md },
  sheetBody: { gap: spacing.lg, paddingVertical: spacing.sm },
  sheetActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, flexWrap: 'wrap' },
  missing: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: screenGutter },
  center: { textAlign: 'center' },
});
