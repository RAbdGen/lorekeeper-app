import { View } from 'react-native';

import { Chip } from '@/components/spells';
import { Button, ChipRow, Segmented, Text, TextField } from '@/components/ui';
import { FEATURE_SOURCES, type FeatureRecovery } from '@/db';
import { emptyFeatureDraft, type CharacterDraft } from '@/features/characters';
import { useT } from '@/i18n';

import { Row, RemoveButton } from './parts';
import { styles } from './styles';
import type { SectionProps } from './types';

const RECOVERY_CHOICES = ['none', 'short_rest', 'long_rest'] as const;

export function FeaturesSection({ draft, update, errorText }: SectionProps) {
  const { t } = useT();
  const patch = (key: string, change: Partial<CharacterDraft['features'][number]>) =>
    update((d) => ({ ...d, features: d.features.map((f) => (f.key === key ? { ...f, ...change } : f)) }));
  return (
    <>
      {draft.features.map((f, i) => (
        <View key={f.key} style={styles.itemCard}>
          <View style={styles.itemHead}>
            <TextField
              label={t('characterForm.featureName')}
              value={f.name}
              onChangeText={(name) => patch(f.key, { name })}
              autoCapitalize="words"
              error={errorText(`features.${i}.name`)}
              style={styles.flex}
            />
            <RemoveButton
              label={t('characterForm.removeFeature')}
              onPress={() => update((d) => ({ ...d, features: d.features.filter((x) => x.key !== f.key) }))}
            />
          </View>
          <View style={styles.field}>
            <Text variant="label" color="textMuted">
              {t('characterForm.featureSource')}
            </Text>
            <ChipRow gutter={false}>
              {FEATURE_SOURCES.map((source) => (
                <Chip
                  key={source}
                  label={t(`featureSource.${source}`)}
                  selected={f.source === source}
                  onPress={() => patch(f.key, { source })}
                />
              ))}
            </ChipRow>
          </View>
          <Row>
            <TextField
              label={t('characterForm.maxUses')}
              value={f.maxUses}
              onChangeText={(maxUses) => patch(f.key, { maxUses })}
              keyboardType="number-pad"
              numeric
              maxLength={2}
              placeholder="—"
              error={errorText(`features.${i}.maxUses`)}
              style={styles.usesField}
            />
            {f.maxUses.trim() !== '' ? (
              <View style={[styles.field, styles.flex]}>
                <Text variant="label" color="textMuted">
                  {t('characterForm.recovery')}
                </Text>
                <Segmented<(typeof RECOVERY_CHOICES)[number]>
                  options={RECOVERY_CHOICES.map((value) => ({ value, label: t(`recovery.${value}`) }))}
                  value={f.recovery ?? 'none'}
                  onChange={(value) => patch(f.key, { recovery: value === 'none' ? null : (value as FeatureRecovery) })}
                  accessibilityLabel={t('characterForm.recovery')}
                />
              </View>
            ) : null}
          </Row>
          <TextField
            label={t('characterForm.featureDescription')}
            value={f.description}
            onChangeText={(description) => patch(f.key, { description })}
            multiline
          />
        </View>
      ))}
      <View style={styles.inlineStart}>
        <Button
          label={t('characterForm.addFeature')}
          icon="plus"
          compact
          onPress={() => update((d) => ({ ...d, features: [...d.features, emptyFeatureDraft()] }))}
        />
      </View>
    </>
  );
}
