import { useEffect } from 'react';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { colors } from '@/theme';

const SIZE = 168;
const CENTER = SIZE / 2;

/** Eight tick marks between two radii, around the centre. */
function ticks(inner: number, outer: number) {
  return Array.from({ length: 8 }, (_, i) => {
    const angle = (i * Math.PI) / 4;
    return {
      key: i,
      x1: CENTER + Math.cos(angle) * inner,
      y1: CENTER + Math.sin(angle) * inner,
      x2: CENTER + Math.cos(angle) * outer,
      y2: CENTER + Math.sin(angle) * outer,
    };
  });
}

/**
 * Decorative arcane circle: the outer ring turns very slowly, the inner star
 * stays still. Pure decoration (hidden from screen readers). When the system
 * asks for reduced motion, the ring simply does not turn.
 */
export function ArcaneEmblem() {
  const rotation = useSharedValue(0);

  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 90_000, easing: Easing.linear, reduceMotion: ReduceMotion.System }),
      -1,
      false,
      undefined,
      ReduceMotion.System,
    );
  }, [rotation]);

  const ringStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  return (
    <Animated.View
      style={{ width: SIZE, height: SIZE }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[{ position: 'absolute', width: SIZE, height: SIZE }, ringStyle]}>
        <Svg width={SIZE} height={SIZE}>
          <Circle cx={CENTER} cy={CENTER} r={80} stroke={colors.accent} strokeOpacity={0.55} strokeWidth={1} fill="none" />
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={68}
            stroke={colors.accent}
            strokeOpacity={0.35}
            strokeWidth={1}
            strokeDasharray="2 7"
            fill="none"
          />
          {ticks(70, 80).map(({ key, ...line }) => (
            <Line key={key} {...line} stroke={colors.accent} strokeOpacity={0.6} strokeWidth={1} />
          ))}
        </Svg>
      </Animated.View>
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <Circle cx={CENTER} cy={CENTER} r={52} stroke={colors.borderStrong} strokeWidth={1} fill={colors.surface} />
        <Path
          d={`M${CENTER} ${CENTER - 32} L${CENTER + 8} ${CENTER - 8} L${CENTER + 32} ${CENTER} L${CENTER + 8} ${CENTER + 8} L${CENTER} ${CENTER + 32} L${CENTER - 8} ${CENTER + 8} L${CENTER - 32} ${CENTER} L${CENTER - 8} ${CENTER - 8} Z`}
          stroke={colors.accent}
          strokeWidth={1.4}
          strokeLinejoin="round"
          fill={colors.accentSubtle}
        />
      </Svg>
    </Animated.View>
  );
}
