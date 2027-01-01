import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';

import { Markup } from '@/components/origins';
import { SearchField } from '@/components/spells';
import { BottomSheet, Button, Icon, PressableScale, Text } from '@/components/ui';
import { FeatureDrawer } from '@/components/wiki';
import type { Beast, BeastEntry } from '@/data/beasts';
import { formatSpeedValue } from '@/features/characters';
import { localized } from '@/features/origins';
import { matchesName } from '@/features/wiki';
import { sortByLabel, useLocale, useT } from '@/i18n';
import { ABILITIES, abilityModifier, beastKey, challenge, formatModifier, shapesFor, type RulesEdition } from '@/rules';
import { colors, hitTarget, spacing } from '@/theme';

/** "9 m, nage 15 m". */
function useSpeeds(): (beast: Beast) => string {
  const { t } = useT();
  const { locale } = useLocale();
  return ({ speeds }) => {
    const value = (feet: number) => t('sheet.speedValue', { value: formatSpeedValue(feet, locale) });
    return [
      value(speeds.walk),
      ...(['burrow', 'climb', 'fly', 'swim'] as const).flatMap((kind) => (speeds[kind] === undefined ? [] : [`${t(`play.shape.${kind}`)} ${value(speeds[kind])}`])),
    ].join(', ');
  };
}

/** The numbers of an animal in one line: "FP 1/4 · CA 13 · 11 PV · 12 m". */
export function useBeastLine(): (beast: Beast) => string {
  const { t } = useT();
  const speeds = useSpeeds();
  return (beast) => [t('play.shape.cr', { cr: beast.cr }), t('play.shape.ac', { ac: beast.ac }), t('play.shape.hp', { hp: beast.hp.average }), speeds(beast)].join(' · ');
}

/** What the animal has besides its attacks: each text in a drawer. */
export function BeastEntries({ entries }: { entries: readonly BeastEntry[] }) {
  const { locale } = useLocale();
  return (
    <>
      {entries.map((e) => (
        <FeatureDrawer key={e.name.en} title={localized(e.name, locale)}>
          <Markup text={localized(e.text, locale)} />
        </FeatureDrawer>
      ))}
    </>
  );
}

interface ShapeSheetProps {
  edition: RulesEdition;
  druidLevel: number;
  /** Uses of Wild Shape left. */
  available: number;
  onClose: () => void;
  onTake: (beast: Beast) => void;
}

/** Wild Shape: the animals the level allows, then the one picked with its numbers. Mounted only while open. */
export function ShapeSheet({ edition, druidLevel, available, onClose, onTake }: ShapeSheetProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const line = useBeastLine();
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const [beast, setBeast] = useState<Beast | null>(null);
  const sent = useRef(false);
  const beasts = useMemo(
    () =>
      // By name, then the strongest first.
      sortByLabel(shapesFor(edition, druidLevel, all), (b) => localized(b.name, locale), locale).sort((a, b) => challenge(b.cr) - challenge(a.cr)),
    [edition, druidLevel, all, locale],
  );
  const shown = beasts.filter((b) => matchesName(b.name, query));
  return (
    <BottomSheet visible title={beast ? localized(beast.name, locale) : t('play.shape.title')} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
        {beast ? (
          <>
            <Text variant="small" color="textMuted">
              {line(beast)}
            </Text>
            <View style={styles.abilities}>
              {ABILITIES.map((a) => (
                <Text key={a} variant="label">
                  {`${t(`ability.${a}.abbr`)} ${beast.abilities[a]} (${formatModifier(abilityModifier(beast.abilities[a]))})`}
                </Text>
              ))}
            </View>
            <BeastEntries entries={[...beast.actions, ...beast.bonusActions, ...beast.reactions, ...beast.traits]} />
            <Text variant="small" color="textMuted">
              {t(edition === '2014' ? 'play.shape.rules2014' : 'play.shape.rules2024', { level: druidLevel })}
            </Text>
            <Button
              label={t(available > 0 ? 'play.shape.take' : 'play.shape.noUse')}
              variant="primary"
              disabled={available === 0}
              onPress={() => {
                if (sent.current) return;
                sent.current = true;
                onTake(beast);
              }}
              block
            />
            <Button label={t('play.shape.others')} variant="ghost" onPress={() => setBeast(null)} block />
          </>
        ) : (
          <>
            <SearchField value={query} onChangeText={setQuery} placeholder={t('wiki.searchPlaceholder')} accessibilityLabel={t('wiki.searchLabel')} />
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text variant="small">{t('play.shape.all')}</Text>
                <Text variant="caption" color="textMuted">
                  {t('play.shape.allHint')}
                </Text>
              </View>
              <Switch
                value={all}
                onValueChange={setAll}
                accessibilityLabel={t('play.shape.all')}
                trackColor={{ true: colors.accent, false: colors.borderStrong }}
                thumbColor={colors.switchThumb}
              />
            </View>
            {shown.length === 0 ? <Text color="textMuted">{t('origins.noResultTitle')}</Text> : null}
            {shown.map((b) => (
              <PressableScale key={beastKey(b)} onPress={() => setBeast(b)} pressedScale={0.985} accessibilityRole="button" style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="body">{localized(b.name, locale)}</Text>
                  <Text variant="caption" color="textMuted">
                    {line(b)}
                  </Text>
                </View>
                <Icon name="chevron-right" color={colors.textMuted} size={20} />
              </PressableScale>
            ))}
          </>
        )}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.sm, paddingBottom: spacing.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: hitTarget },
  abilities: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs },
});
