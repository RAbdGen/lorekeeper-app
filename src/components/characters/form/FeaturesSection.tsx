import { View } from 'react-native';

import { Chip } from '@/components/spells';
import { Button, ChipRow, Segmented, Text, TextField } from '@/components/ui';
import { FEATURE_SOURCES, type FeatureRecovery } from '@/db';
import { emptyFeatureDraft, parseInteger, type CharacterDraft } from '@/features/characters';
import { useLocale, useT } from '@/i18n';
import { classResources } from '@/rules/classResources';

import { Row, RemoveButton } from './parts';
import { styles } from './styles';
import type { SectionProps } from './types';

const RECOVERY_CHOICES = ['none', 'short_rest', 'long_rest'] as const;

export function FeaturesSection({ draft, update, errorText }: SectionProps) {
  const { t } = useT();
  const { locale } = useLocale();
  // What this character can spend: Metamagic costs Sorcery Points, for example.
  const payable = classResources(
    draft.edition,
    draft.classes.flatMap((c) => (c.classId ? [{ classId: c.classId, level: parseInteger(c.level) || 1 }] : [])),
  ).filter((r) => r.kind !== 'slots');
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
          {payable.length > 0 || f.cost ? (
            <View style={styles.field}>
              <Text variant="label" color="textMuted">
                {t('characterForm.featureCost')}
              </Text>
              <ChipRow gutter={false}>
                <Chip label={t('characterForm.featureCostNone')} selected={f.cost === null} onPress={() => patch(f.key, { cost: null })} />
                {payable.map((r) => (
                  <Chip
                    key={r.id}
                    label={r.name[locale]}
                    selected={f.cost?.resource === r.id}
                    onPress={() => patch(f.key, { cost: { resource: r.id, amount: f.cost?.amount ?? '1' } })}
                  />
                ))}
              </ChipRow>
              {f.cost ? (
                <TextField
                  label={t('characterForm.featureCostAmount')}
                  value={f.cost.amount}
                  onChangeText={(amount) => patch(f.key, { cost: { resource: f.cost!.resource, amount } })}
                  keyboardType="number-pad"
                  numeric
                  maxLength={2}
                  error={errorText(`features.${i}.cost`)}
                  style={styles.usesField}
                />
              ) : null}
            </View>
          ) : null}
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
