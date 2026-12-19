import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

/** The "Backup" section of the settings. */
export function BackupSettingsCard() {
  const { t } = useT();
  const router = useRouter();
  const guard = useNavigationGuard();
  return (
    <View style={styles.section}>
      <Text variant="headline" accessibilityRole="header">
        {t('backup.title')}
      </Text>
      <PressableScale
        onPress={() => guard(() => router.push('/backup'))}
        accessibilityRole="button"
        accessibilityLabel={t('backup.title')}
        accessibilityHint={t('backup.settingsHint')}
        pressedScale={0.985}
        style={styles.card}
      >
        <View style={styles.text}>
          <Text variant="bodyStrong">{t('backup.title')}</Text>
          <Text variant="small" color="textMuted">
            {t('backup.settingsHint')}
          </Text>
        </View>
        <Icon name="chevron-right" color={colors.textMuted} size={20} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: { flex: 1, gap: spacing.xxs },
});
