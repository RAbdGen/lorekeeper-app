import { View } from 'react-native';

import { Button, TextField } from '@/components/ui';
import { emptyAttackDraft, type CharacterDraft } from '@/features/characters';
import { useT } from '@/i18n';

import { Row, RemoveButton } from './parts';
import { styles } from './styles';
import type { SectionProps } from './types';

export function AttacksSection({ draft, update, errorText }: SectionProps) {
  const { t } = useT();
  const patch = (key: string, change: Partial<CharacterDraft['attacks'][number]>) =>
    update((d) => ({ ...d, attacks: d.attacks.map((a) => (a.key === key ? { ...a, ...change } : a)) }));
  return (
    <>
      {draft.attacks.map((a, i) => (
        <View key={a.key} style={styles.itemCard}>
          <View style={styles.itemHead}>
            <TextField
              label={t('characterForm.attackName')}
              value={a.name}
              onChangeText={(name) => patch(a.key, { name })}
              autoCapitalize="words"
              error={errorText(`attacks.${i}.name`)}
              style={styles.flex}
            />
            <RemoveButton
              label={t('characterForm.removeAttack')}
              onPress={() => update((d) => ({ ...d, attacks: d.attacks.filter((x) => x.key !== a.key) }))}
            />
          </View>
          <Row>
            <TextField
              label={t('characterForm.attackBonus')}
              value={a.attackBonus}
              onChangeText={(attackBonus) => patch(a.key, { attackBonus })}
              keyboardType="numbers-and-punctuation"
              numeric
              maxLength={3}
              placeholder="—"
              error={errorText(`attacks.${i}.attackBonus`)}
              style={styles.usesField}
            />
            <TextField
              label={t('characterForm.attackDamage')}
              value={a.damage}
              onChangeText={(damage) => patch(a.key, { damage })}
              autoCapitalize="none"
              placeholder="1d8+3"
              style={styles.flex}
            />
          </Row>
          <TextField
            label={t('characterForm.attackDamageType')}
            value={a.damageType}
            onChangeText={(damageType) => patch(a.key, { damageType })}
          />
          <TextField
            label={t('characterForm.attackNotes')}
            value={a.notes}
            onChangeText={(notes) => patch(a.key, { notes })}
          />
        </View>
      ))}
      <View style={styles.inlineStart}>
        <Button
          label={t('characterForm.addAttack')}
          icon="plus"
          compact
          onPress={() => update((d) => ({ ...d, attacks: [...d.attacks, emptyAttackDraft()] }))}
        />
      </View>
    </>
  );
}
