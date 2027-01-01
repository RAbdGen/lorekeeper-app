import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/spells';
import { Button, ChipRow, Icon, PressableScale, Segmented, Text, TextField } from '@/components/ui';
import { ORIGIN_EDITIONS, type CustomFeature, type Locale, type OriginEdition } from '@/db';
import { useCustomClasses } from '@/hooks/useClassName';
import { useLocale, useT } from '@/i18n';
import { MAX_CHARACTER_LEVEL, isCustomClassId, type ClassId } from '@/rules';
import { classResources } from '@/rules/classResources';
import { colors, hitTarget, radii, spacing } from '@/theme';

const RECOVERY_CHOICES = ['none', 'short_rest', 'long_rest'] as const;

/** Text of a count, 1 to 99; undefined for anything else. */
const toCount = (text: string): number | undefined => Number(text.replace(/\D/g, '')) || undefined;

// Never the id of a feature removed before: a pin of the old one would point to the new one.
const newFeature = (): CustomFeature => ({
  id: `f${Date.now().toString(36)}`,
  level: 1,
  name: { fr: '', en: '' },
  description: { fr: '', en: '' },
});

type Payable = { id: NonNullable<CustomFeature['cost']>['resource']; name: string };

interface CustomFeatureFieldsProps {
  features: CustomFeature[];
  /** Features without a name, once a save was tried. */
  showErrors: boolean;
  /** Class of a subclass: its features can cost the points of that class. */
  classId?: ClassId | null;
  /** In the form of a class: name of its resource, null when it has none. */
  ownResource?: string | null;
  /** Null: both. The name of the points may differ (Focus Points, Ki Points). */
  edition?: OriginEdition | null;
  onChange: (change: (features: CustomFeature[]) => CustomFeature[]) => void;
}

/** The features of one of the user's options: level, name and text, each in a card. Sorted by level when saved. */
export function CustomFeatureFields({ features, showErrors, classId = null, ownResource = null, edition = null, onChange }: CustomFeatureFieldsProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const classes = useCustomClasses();
  const payable = useMemo((): Payable[] => {
    if (ownResource !== null) return [{ id: 'own', name: ownResource }];
    if (!classId) return [];
    if (isCustomClassId(classId)) {
      const name = classes.get(classId)?.resource?.name;
      return name ? [{ id: 'own', name: name[locale] || name.fr || name.en }] : [];
    }
    const names = new Map<Payable['id'], Set<string>>();
    for (const e of edition ? [edition] : ORIGIN_EDITIONS) {
      // Not level 20: the 2014 Barbarian no longer counts its rages.
      for (const r of classResources(e, [{ classId, level: MAX_CHARACTER_LEVEL - 1 }])) {
        if (r.kind !== 'slots' && !isCustomClassId(r.id)) names.set(r.id, (names.get(r.id) ?? new Set()).add(r.name[locale]));
      }
    }
    return [...names].map(([id, set]) => ({ id, name: [...set].join(' / ') }));
  }, [classId, classes, ownResource, edition, locale]);
  return (
    <View style={styles.list}>
      <Text variant="headline" color="accent" accessibilityRole="header">
        {t('origins.customForm.features')}
      </Text>
      <Text variant="caption" color="textFaint">
        {t('origins.customForm.featuresHint')}
      </Text>
      {features.map((f) => (
        <FeatureCard
          key={f.id}
          feature={f}
          showErrors={showErrors}
          payable={payable}
          onChange={(patch) => onChange((list) => list.map((x) => (x.id === f.id ? { ...x, ...patch } : x)))}
          onRemove={() => onChange((list) => list.filter((x) => x.id !== f.id))}
        />
      ))}
      <View style={styles.start}>
        <Button label={t('origins.customForm.addFeature')} icon="plus" compact onPress={() => onChange((list) => [...list, newFeature()])} />
      </View>
    </View>
  );
}

interface FeatureCardProps {
  feature: CustomFeature;
  showErrors: boolean;
  payable: Payable[];
  onChange: (patch: Partial<CustomFeature>) => void;
  onRemove: () => void;
}

function FeatureCard({ feature, showErrors, payable, onChange, onRemove }: FeatureCardProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const [both, setBoth] = useState(false);
  const { cost } = feature;
  // As typed: an empty field counts as 1 point.
  const [amount, setAmount] = useState(String(cost?.amount ?? 1));
  const other: Locale = locale === 'fr' ? 'en' : 'fr';
  const nameless = feature.name.fr.trim() === '' && feature.name.en.trim() === '';
  const step = (icon: 'minus' | 'plus', to: number) => {
    const disabled = to < 1 || to > MAX_CHARACTER_LEVEL;
    return (
      <PressableScale
        onPress={() => onChange({ level: to })}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t('origins.detail.levelHeader', { level: to })}
        accessibilityState={{ disabled }}
        style={[styles.step, disabled && styles.off]}
      >
        <Icon name={icon} color={colors.accent} size={20} />
      </PressableScale>
    );
  };
  const fields = (l: Locale) => (
    <>
      <TextField
        label={l === 'fr' ? t('origins.customForm.nameFr') : t('origins.customForm.nameEn')}
        value={feature.name[l]}
        onChangeText={(value) => onChange({ name: { ...feature.name, [l]: value } })}
        autoCapitalize="sentences"
        maxLength={80}
        error={showErrors && nameless && l === locale ? t('origins.customForm.nameRequired') : null}
      />
      <TextField
        label={l === 'fr' ? t('origins.customForm.descriptionFr') : t('origins.customForm.descriptionEn')}
        value={feature.description[l]}
        onChangeText={(value) => onChange({ description: { ...feature.description, [l]: value } })}
        multiline
      />
    </>
  );
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text variant="bodyStrong" accessibilityLiveRegion="polite" style={styles.flex}>
          {t('origins.detail.levelHeader', { level: feature.level })}
        </Text>
        {step('minus', feature.level - 1)}
        {step('plus', feature.level + 1)}
        <PressableScale onPress={onRemove} accessibilityRole="button" accessibilityLabel={t('origins.customForm.removeFeature')} style={styles.step}>
          <Icon name="trash" color={colors.danger} size={20} />
        </PressableScale>
      </View>
      {fields(locale)}
      {both ? (
        fields(other)
      ) : (
        <View style={styles.start}>
          <Button label={t('origins.customForm.otherLanguage')} variant="ghost" compact onPress={() => setBoth(true)} />
        </View>
      )}
      <TextField
        label={t('characterForm.maxUses')}
        value={feature.maxUses === undefined ? '' : String(feature.maxUses)}
        onChangeText={(value) => {
          const maxUses = toCount(value);
          onChange({ maxUses, recovery: maxUses === undefined ? undefined : feature.recovery });
        }}
        keyboardType="number-pad"
        numeric
        maxLength={2}
        placeholder="—"
        style={styles.count}
      />
      {feature.maxUses === undefined ? null : (
        <View style={styles.field}>
          <Text variant="label" color="textMuted">
            {t('characterForm.recovery')}
          </Text>
          <Segmented<(typeof RECOVERY_CHOICES)[number]>
            options={RECOVERY_CHOICES.map((value) => ({ value, label: t(`recovery.${value}`) }))}
            value={feature.recovery ?? 'none'}
            onChange={(value) => onChange({ recovery: value === 'none' ? undefined : value })}
            accessibilityLabel={t('characterForm.recovery')}
          />
        </View>
      )}
      {payable.length > 0 ? (
        <View style={styles.field}>
          <Text variant="label" color="textMuted">
            {t('characterForm.featureCost')}
          </Text>
          <ChipRow gutter={false}>
            <Chip label={t('characterForm.featureCostNone')} selected={!cost} onPress={() => onChange({ cost: undefined })} />
            {payable.map((r) => (
              <Chip
                key={r.id}
                label={r.name}
                selected={cost?.resource === r.id}
                onPress={() => onChange({ cost: { resource: r.id, amount: toCount(amount) ?? 1 } })}
              />
            ))}
          </ChipRow>
          {cost ? (
            <TextField
              label={t('characterForm.featureCostAmount')}
              value={amount}
              onChangeText={(value) => {
                setAmount(value.replace(/\D/g, ''));
                onChange({ cost: { ...cost, amount: toCount(value) ?? 1 } });
              }}
              keyboardType="number-pad"
              numeric
              maxLength={2}
              placeholder="1"
              style={styles.count}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md, marginTop: spacing.md },
  start: { flexDirection: 'row' },
  flex: { flex: 1 },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center' },
  step: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
  field: { gap: spacing.xs },
  count: { width: 96 },
});
