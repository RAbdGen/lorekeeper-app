import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/ui';
import { colors, spacing } from '@/theme';

const SIZE = 280;
const RAYS = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);
/** Two crossed triangles inside the circle. */
const STAR = [0, Math.PI].map((turn) => {
  const points = [0, 1, 2].map((i) => {
    const angle = turn - Math.PI / 2 + (i * 2 * Math.PI) / 3;
    return `${(50 + 33 * Math.cos(angle)).toFixed(2)} ${(50 + 33 * Math.sin(angle)).toFixed(2)}`;
  });
  return `M${points.join('L')}Z`;
});

/** A spell circle that opens in the colour of the school, then fades. Mount it with a new `key` for each cast. */
export function CastBurst({ name, color, onDone }: { name: string; color: string; onDone: () => void }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, { duration: 1300, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished) scheduleOnRN(onDone);
    });
    // Once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const circle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.25, 0.75, 1], [0, 1, 1, 0]),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.35, 1.1]) }, { rotate: `${progress.value * 70}deg` }],
  }));
  const wave = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.3, 1], [0, 0.6, 0]),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.3, 2.6]) }],
  }));
  const label = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0, 0.2, 0.8, 1], [0, 1, 1, 0]) }));

  return (
    <View pointerEvents="none" style={styles.root} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.fill, label]}>
        <View style={styles.veil} />
      </Animated.View>
      <Animated.View style={[styles.layer, wave]}>
        <Svg width={SIZE} height={SIZE} viewBox="0 0 100 100">
          <Circle cx={50} cy={50} r={46} fill={color} fillOpacity={0.18} stroke={color} strokeWidth={1.2} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.layer, circle]}>
        <Svg width={SIZE} height={SIZE} viewBox="0 0 100 100" fill="none" stroke={color} strokeWidth={0.8}>
          <Circle cx={50} cy={50} r={46} strokeWidth={1.4} />
          <Circle cx={50} cy={50} r={40} />
          <Circle cx={50} cy={50} r={33} strokeOpacity={0.6} />
          {STAR.map((d) => (
            <Path key={d} d={d} />
          ))}
          {RAYS.map((a) => (
            <Line key={a} x1={50 + 40 * Math.cos(a)} y1={50 + 40 * Math.sin(a)} x2={50 + 46 * Math.cos(a)} y2={50 + 46 * Math.sin(a)} />
          ))}
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.label, label]}>
        <Text variant="title" style={styles.name}>
          {name}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  fill: { ...StyleSheet.absoluteFill },
  // The background colour, not the dark overlay: the name stays readable in the light presets.
  veil: { flex: 1, backgroundColor: colors.background, opacity: 0.8 },
  layer: { position: 'absolute' },
  label: { marginTop: SIZE + spacing.xxl, paddingHorizontal: spacing.xl },
  name: { textAlign: 'center' },
});
