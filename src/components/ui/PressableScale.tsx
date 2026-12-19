import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { splitFlexStyle } from './flexStyle';

interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  children: ReactNode;
  /**
   * Visual style (padding, background, row direction, size). Flex sizing (`flex`,
   * `flexGrow`, `flexShrink`, `flexBasis`), `alignSelf` and `maxWidth` are applied to the outer pressable, the real
   * child of the parent layout, see `splitFlexStyle`.
   */
  style?: StyleProp<ViewStyle>;
  /** Scale while pressed; 1 keeps only the dimming. */
  pressedScale?: number;
}

/**
 * Pressable that shrinks and dims slightly while held. The only press feedback of the
 * app, so rows, chips and buttons all feel the same. Honors the system
 * "remove animations" setting.
 */
export function PressableScale({ children, style, pressedScale = 0.97, onPressIn, onPressOut, ...props }: PressableScaleProps) {
  const pressed = useSharedValue(0);
  // The animated opacity replaces the one of `style` (a disabled button is dimmed): start from it.
  const opacity = StyleSheet.flatten(style)?.opacity;
  const rest = typeof opacity === 'number' ? opacity : 1;
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: rest * (1 - 0.18 * pressed.value),
    transform: [{ scale: 1 - (1 - pressedScale) * pressed.value }],
  }));

  const { outer, inner } = splitFlexStyle(style);
  // The inner view fills the outer one when the pressable is sized by flex (it may be taller than its content).
  const grows = Object.keys(outer).some((key) => key !== 'alignSelf');

  return (
    <Pressable
      {...props}
      style={outer}
      onPressIn={(event) => {
        pressed.value = withTiming(1, { duration: 90, reduceMotion: ReduceMotion.System });
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.value = withTiming(0, { duration: 160, reduceMotion: ReduceMotion.System });
        onPressOut?.(event);
      }}
    >
      <Animated.View style={[inner, grows && styles.fill, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ fill: { flexGrow: 1 } });
