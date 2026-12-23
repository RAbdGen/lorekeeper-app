import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { openOriginDetail } from '@/components/origins';
import { Icon, PressableScale, Text } from '@/components/ui';
import type { Character } from '@/db';
import {
  resolveBackground,
  resolveSpecies,
  resolveSubclass,
  type OriginListKind,
  type OriginLookup,
  type ResolvedLabel,
} from '@/features/origins';
import { useClassName } from '@/hooks/useClassName';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useLocale, useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

interface Pill {
  key: string;
  kind: OriginListKind;
  /** What the field is ("Species"), for screen readers. */
  field: string;
  label: string;
  resolved: ResolvedLabel;
  option?: string | null;
  level?: number;
}

/**
 * Species, background and subclasses of the sheet header, named from the catalog in the current
 * language. A value linked to the catalog (or to a custom option) opens its detail, read-only; the free
 * text of an imported sheet is shown as is.
 */
export function SheetOrigins({ character, lookup }: { character: Character; lookup: OriginLookup }) {
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const router = useRouter();
  const guard = useNavigationGuard();
  const species = resolveSpecies(lookup, character, locale);
  const background = resolveBackground(lookup, character, locale);

  const pills: Pill[] = [];
  if (species.source !== 'none') {
    pills.push({
      key: 'species',
      kind: 'species',
      field: character.edition === '2014' ? t('origins.field.race') : t('origins.field.species'),
      label: species.label,
      resolved: species,
      option: species.optionRef,
    });
  }
  if (background.source !== 'none') {
    pills.push({ key: 'background', kind: 'background', field: t('origins.field.background'), label: background.label, resolved: background });
  }
  for (const c of character.classes) {
    const subclass = resolveSubclass(lookup, c, locale);
    if (subclass.source === 'none') continue;
    pills.push({
      key: `subclass-${c.classId}`,
      kind: 'subclass',
      field: t('origins.field.subclass'),
      label: `${classLabel(c.classId)} · ${subclass.label}`,
      resolved: subclass,
      level: c.level,
    });
  }
  if (pills.length === 0) return null;

  return (
    <View style={styles.row}>
      {pills.map((pill) => {
        const ref = pill.resolved.ref;
        if (!ref) {
          return (
            <View key={pill.key} style={[styles.pill, styles.plain]} accessible accessibilityLabel={t('origins.field.openLabel', { field: pill.field, value: pill.label })}>
              <Text variant="small" color="textMuted" style={styles.label}>
                {pill.label}
              </Text>
            </View>
          );
        }
        return (
          <PressableScale
            key={pill.key}
            onPress={() => guard(() => openOriginDetail(router, pill.kind, { ref, option: pill.option, level: pill.level }))}
            accessibilityRole="link"
            accessibilityLabel={t('origins.field.openLabel', { field: pill.field, value: pill.label })}
            hitSlop={{ top: 8, bottom: 8 }}
            pressedScale={0.96}
            style={styles.pill}
          >
            <Text variant="smallStrong" color="text" style={styles.label}>
              {pill.label}
            </Text>
            <Icon name="chevron-right" color={colors.textMuted} size={14} />
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    // A long label wraps inside its pill instead of pushing it out of the screen.
    flexShrink: 1,
    maxWidth: '100%',
    minHeight: 32,
    paddingVertical: spacing.xxs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: { flexShrink: 1 },
  plain: { backgroundColor: 'transparent' },
});
