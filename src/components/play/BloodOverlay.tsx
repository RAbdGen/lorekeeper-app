import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { bloodPath } from '@/features/play';
import { bloodColors } from '@/theme';

interface BloodOverlayProps {
  /** 0 to 1, see `bloodIntensity`. */
  intensity: number;
  /** The blood beats like a heart (not when the system removes animations). */
  beating: boolean;
}

/**
 * Blood closing in from the edges of the screen. The drawing never changes: it comes in by shrinking from beyond
 * the edges and by opacity, so nothing is redrawn while it moves. It never takes a touch.
 */
export function BloodOverlay({ intensity, beating }: BloodOverlayProps) {
  // Measured: the window height leaves out the system bars, which the app draws under.
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const reducedMotion = useReducedMotion();
  const amount = useSharedValue(0);
  const beat = useSharedValue(0);
  const [deep, fresh] = useMemo(() => [bloodPath(width, height, 20, 11), bloodPath(width, height, 11, 29)], [width, height]);

  useEffect(() => {
    amount.value = withTiming(intensity, { duration: 700, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
  }, [amount, intensity]);

  useEffect(() => {
    if (beating && !reducedMotion) {
      const to = (value: number, duration: number) => withTiming(value, { duration, easing: Easing.inOut(Easing.quad) });
      // Two close beats, then a rest.
      beat.value = withRepeat(withSequence(to(1, 130), to(0.3, 150), to(0.8, 130), to(0, 700)), -1);
    } else {
      cancelAnimation(beat);
      beat.value = withTiming(0, { duration: 200, reduceMotion: ReduceMotion.System });
    }
    return () => cancelAnimation(beat);
  }, [beat, beating, reducedMotion]);

  const veil = useAnimatedStyle(() => ({ opacity: amount.value * (0.7 + 0.3 * beat.value) }));
  const band = useAnimatedStyle(() => ({
    opacity: Math.min(1, amount.value * 2.5) * 0.9,
    transform: [{ scale: 1 + 0.16 * (1 - amount.value) - 0.012 * beat.value }],
  }));

  const size = { width, height };
  return (
    <View
      pointerEvents="none"
      style={styles.fill}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.fill, veil]}>
        <Svg {...size}>
          <Defs>
            {(
              [
                ['top', 0, 0, 0, 1],
                ['bottom', 0, 1, 0, 0],
                ['left', 0, 0, 1, 0],
                ['right', 1, 0, 0, 0],
              ] as const
            ).map(([id, x1, y1, x2, y2]) => (
              <LinearGradient key={id} id={id} x1={x1} y1={y1} x2={x2} y2={y2}>
                <Stop offset={0} stopColor={bloodColors.fresh} stopOpacity={0.5} />
                <Stop offset={1} stopColor={bloodColors.fresh} stopOpacity={0} />
              </LinearGradient>
            ))}
          </Defs>
          <Rect width={width} height={height * 0.13} fill="url(#top)" />
          <Rect y={height * 0.87} width={width} height={height * 0.13} fill="url(#bottom)" />
          <Rect width={width * 0.18} height={height} fill="url(#left)" />
          <Rect x={width * 0.82} width={width * 0.18} height={height} fill="url(#right)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.fill, band]}>
        <Svg {...size} style={styles.overflow}>
          <Path d={deep} fill={bloodColors.deep} fillOpacity={0.85} fillRule="evenodd" />
          <Path d={fresh} fill={bloodColors.fresh} fillRule="evenodd" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill },
  overflow: { overflow: 'visible' },
});
