import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, Button, Icon, PressableScale, Text } from '@/components/ui';
import type { OriginEdition } from '@/db';
import type { ResolvedLabel } from '@/features/origins';
import { useT } from '@/i18n';
import { colors, hitTarget, radii, spacing } from '@/theme';
import { OriginBadges, useOriginBadges, withBadges } from './parts';

interface OriginFieldProps {
  label: string;
  value: ResolvedLabel;
  placeholder: string;
  characterEdition: OriginEdition;
  onPress: () => void;
  onClear: () => void;
  /** What the sheet said before any choice; offered back, never lost. */
  original: string | null;
  onRestore: () => void;
  disabled?: boolean;
  /** Shown instead of the placeholder when `disabled` ("Choose the class first"). */
  disabledHint?: string;
}

/**
 * Form field that opens a picker. Shows the catalog label in the current language, the custom option's
 * name, or the free text of an imported sheet (marked as such, until it is replaced by a choice), and a
 * button to clear the choice. When the sheet said something else, that text stays visible under the
 * field, and clearing the choice offers to go back to it.
 */
export function OriginField({
  label,
  value,
  placeholder,
  characterEdition,
  onPress,
  onClear,
  original,
  onRestore,
  disabled = false,
  disabledHint,
}: OriginFieldProps) {
  const { t } = useT();
  const badgesOf = useOriginBadges();
  const [clearing, setClearing] = useState(false);
  const empty = value.source === 'none';
  // Nothing to offer while the field still says what the sheet said.
  const replaced = original !== null && !(value.source === 'text' && value.label === original.trim()) ? original : null;
  const hint =
    value.source === 'text' ? t('origins.field.freeText') : value.source === 'custom' ? t('origins.field.customHint') : null;
  // The tier of a catalog entry: what the badges say about where it comes from.
  const tier = value.source === 'srd' || value.source === 'index' || value.source === 'custom' ? value.source : null;
  const spoken = tier ? withBadges(value.label, badgesOf({ tier, edition: value.edition, characterEdition })) : value.label;
  return (
    <View style={styles.field}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      <View style={styles.row}>
        <PressableScale
          onPress={onPress}
          disabled={disabled}
          pressedScale={0.99}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          accessibilityLabel={t('origins.field.openLabel', { field: label, value: empty ? placeholder : spoken })}
          accessibilityHint={hint ?? undefined}
          style={[styles.box, disabled && styles.disabled]}
        >
          <View style={styles.value}>
            <Text variant="body" color={empty ? 'textFaint' : 'text'} numberOfLines={2}>
              {empty ? (disabled && disabledHint ? disabledHint : placeholder) : value.label}
            </Text>
            {hint || value.source === 'index' || (value.source === 'srd' && value.edition !== characterEdition) ? (
              <View style={styles.meta}>
                {value.source === 'srd' || value.source === 'index' ? (
                  <OriginBadges tier={value.source} edition={value.edition} characterEdition={characterEdition} />
                ) : null}
                {hint ? (
                  <Text variant="caption" color="textFaint" style={styles.hint}>
                    {hint}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
          <Icon name="chevron-right" color={colors.textMuted} size={18} />
        </PressableScale>
        {!empty ? (
          <PressableScale
            onPress={() => (replaced !== null ? setClearing(true) : onClear())}
            accessibilityRole="button"
            accessibilityLabel={t('origins.field.clearLabel', { field: label })}
            hitSlop={4}
            style={styles.clear}
          >
            <Icon name="close" color={colors.textMuted} size={18} />
          </PressableScale>
        ) : null}
      </View>
      {replaced !== null ? (
        <View style={styles.original}>
          <Text variant="caption" color="textFaint" style={styles.hint}>
            {t('origins.field.original', { text: replaced })}
          </Text>
          <PressableScale
            onPress={onRestore}
            accessibilityRole="button"
            accessibilityLabel={t('origins.field.restoreLabel', { field: label, text: replaced })}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          >
            <Text variant="label" color="accent">
              {t('origins.field.restore')}
            </Text>
          </PressableScale>
        </View>
      ) : null}
      {replaced !== null ? (
        <BottomSheet
          visible={clearing}
          title={t('origins.field.clearTitle', { field: label })}
          closeLabel={t('origins.field.cancel')}
          onClose={() => setClearing(false)}
        >
          <View style={styles.sheet}>
            <Button
              label={t('origins.field.clearRestore', { text: replaced })}
              variant="primary"
              block
              onPress={() => {
                setClearing(false);
                onRestore();
              }}
            />
            <Button
              label={t('origins.field.clearEmpty')}
              block
              onPress={() => {
                setClearing(false);
                onClear();
              }}
            />
            <Button label={t('origins.field.cancel')} variant="ghost" block onPress={() => setClearing(false)} />
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  box: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: hitTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  disabled: { opacity: 0.6 },
  value: { flex: 1, gap: spacing.xxs },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
  hint: { flexShrink: 1 },
  original: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm, rowGap: spacing.xxs },
  sheet: { gap: spacing.sm, paddingTop: spacing.sm },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
});
