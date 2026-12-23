import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components/ui';
import { colors } from '@/theme';

/** How long a die rolls. */
export const ROLL_MS = 850;
/** Each die starts a little after the one before it. */
export const STAGGER_MS = 60;
const FACE_MS = 70;

/** Outline, then the edges seen inside, on a 100-unit grid. `y`: centre of the number. */
const SHAPES: Record<number, { outline: string; edges: string; y: number }> = {
  4: { outline: 'M50 8L94 86H6Z', edges: '', y: 60 },
  6: { outline: 'M16 16H84V84H16Z', edges: '', y: 50 },
  8: { outline: 'M50 4L92 50L50 96L8 50Z', edges: 'M8 50L50 66L92 50', y: 42 },
  10: { outline: 'M50 4L94 58L50 96L6 58Z', edges: 'M50 4L74 60L50 74L26 60ZM74 60L94 58M26 60L6 58M50 74V96', y: 48 },
  12: { outline: 'M50 4L95 37L78 90H22L5 37Z', edges: 'M50 24L76 43L66 74H34L24 43ZM50 24V4M76 43L95 37M66 74L78 90M34 74L22 90M24 43L5 37', y: 52 },
  20: { outline: 'M50 4L91 27V73L50 96L9 73V27Z', edges: 'M50 24L76 68H24ZM50 24V4M50 24L91 27M50 24L9 27M76 68L91 27M76 68L91 73M76 68L50 96M24 68L9 27M24 68L9 73M24 68L50 96', y: 55 },
};
/** A d100 is drawn as a d10, any other die as a d20. */
const shapeOf = (sides: number) => SHAPES[sides] ?? (sides === 100 ? SHAPES[10] : SHAPES[20]);

interface DieProps {
  sides: number;
  value: number;
  size: number;
  /** Rank among the dice rolled together. */
  index: number;
  animated: boolean;
  tone: 'accent' | 'danger' | 'text';
  /** The die that advantage or disadvantage leaves out. */
  dropped: boolean;
}

/** One die that rolls in, its faces going by, and lands on `value`. Mount it again (`key`) for each roll. */
export function Die({ sides, value, size, index, animated, tone, dropped }: DieProps) {
  const delay = index * STAGGER_MS;
  const progress = useSharedValue(animated ? 0 : 1);
  const [face, setFace] = useState<number | null>(() => (animated ? 1 + Math.floor(Math.random() * sides) : null));

  useEffect(() => {
    if (!animated) return;
    progress.value = withDelay(delay, withTiming(1, { duration: ROLL_MS, easing: Easing.out(Easing.cubic) }));
    const rolling = setInterval(() => setFace(1 + Math.floor(Math.random() * sides)), FACE_MS);
    // The number settles just before the die stops.
    const landing = setTimeout(() => {
      clearInterval(rolling);
      setFace(null);
    }, delay + ROLL_MS * 0.8);
    return () => {
      clearInterval(rolling);
      clearTimeout(landing);
    };
    // Once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Alternate dice come from the left and from the right.
  const from = index % 2 === 0 ? -1 : 1;
  const roll = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.15], [0, 1], 'clamp'),
    transform: [
      { translateX: interpolate(progress.value, [0, 1], [from * 160, 0]) },
      { translateY: interpolate(progress.value, [0, 0.35, 0.6, 0.78, 0.9, 1], [-50, 10, -22, 5, -6, 0]) },
      { rotate: `${interpolate(progress.value, [0, 1], [from * 720, 0])}deg` },
      { scale: interpolate(progress.value, [0, 0.6, 0.85, 1], [0.6, 1.12, 0.96, 1]) },
    ],
  }));

  const landed = face === null;
  const color = landed ? tone : 'text';
  const stroke = landed && tone === 'danger' ? colors.danger : colors.accent;
  const { outline, edges, y } = shapeOf(sides);
  return (
    <Animated.View style={[{ width: size, height: size }, roll]}>
      <View style={landed && dropped ? styles.dropped : undefined}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Path d={outline} fill={landed && tone === 'accent' ? colors.accentSubtle : colors.surfaceRaised} stroke={stroke} strokeWidth={3} strokeLinejoin="round" />
          {edges ? <Path d={edges} fill="none" stroke={stroke} strokeOpacity={0.45} strokeWidth={1.5} /> : null}
        </Svg>
        <View style={[styles.face, { height: size * 0.5, top: size * (y / 100 - 0.25) }]}>
          <Text variant={size >= 80 ? 'title' : 'bodyStrong'} color={color}>
            {face ?? value}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dropped: { opacity: 0.35 },
  face: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
});
