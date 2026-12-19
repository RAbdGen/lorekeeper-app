import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui';
import { useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

interface HpBarProps {
  current: number;
  max: number;
  temp: number;
}

/** Hit Points: the fill follows at once, a paler trail shows what was just lost. */
export function HpBar({ current, max, temp }: HpBarProps) {
  const { t } = useT();
  const ratio = max > 0 ? Math.min(1, current / max) : 0;
  const fill = useSharedValue(ratio);
  const trail = useSharedValue(ratio);

  useEffect(() => {
    const ease = { easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System };
    fill.value = withTiming(ratio, { ...ease, duration: 280 });
    trail.value = withDelay(380, withTiming(ratio, { ...ease, duration: 520 }), ReduceMotion.System);
  }, [fill, ratio, trail]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const trailStyle = useAnimatedStyle(() => ({ width: `${Math.max(fill.value, trail.value) * 100}%` }));
  const tone = current * 2 < max ? colors.danger : colors.accent;

  return (
    <View
      style={styles.root}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('sheet.hitPoints')}
      accessibilityValue={{ text: [`${current}/${max}`, temp > 0 ? t('sheet.tempHp', { value: temp }) : null].filter(Boolean).join(', ') }}
    >
      <View style={styles.numbers}>
        <Text variant="display">{current}</Text>
        <Text variant="headline" color="textMuted">
          {`/ ${max}`}
        </Text>
        {temp > 0 ? (
          <View style={styles.temp}>
            <Text variant="label" color="accent">
              {t('sheet.tempHp', { value: temp })}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.layer, { backgroundColor: colors.text, opacity: 0.45 }, trailStyle]} />
        <Animated.View style={[styles.layer, { backgroundColor: tone }, fillStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  numbers: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: spacing.sm },
  temp: {
    marginLeft: 'auto',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSubtle,
  },
  track: {
    height: 18,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  layer: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radii.pill },
});
