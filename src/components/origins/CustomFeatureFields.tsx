import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, PressableScale, Text, TextField, Icon } from '@/components/ui';
import { MAX_CHARACTER_LEVEL } from '@/rules';
import type { CustomFeature, Locale } from '@/db';
import { useLocale, useT } from '@/i18n';
import { colors, hitTarget, radii, spacing } from '@/theme';

// Never the id of a feature removed before: a pin of the old one would point to the new one.
const newFeature = (): CustomFeature => ({
  id: `f${Date.now().toString(36)}`,
  level: 1,
  name: { fr: '', en: '' },
  description: { fr: '', en: '' },
});

interface CustomFeatureFieldsProps {
  features: CustomFeature[];
  /** Features without a name, once a save was tried. */
  showErrors: boolean;
  onChange: (change: (features: CustomFeature[]) => CustomFeature[]) => void;
}

/** The features of one of the user's options: level, name and text, each in a card. Sorted by level when saved. */
export function CustomFeatureFields({ features, showErrors, onChange }: CustomFeatureFieldsProps) {
  const { t } = useT();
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
  onChange: (patch: Partial<CustomFeature>) => void;
  onRemove: () => void;
}

function FeatureCard({ feature, showErrors, onChange, onRemove }: FeatureCardProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const [both, setBoth] = useState(false);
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
});
